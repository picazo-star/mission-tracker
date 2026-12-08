// Status Lithium — lending testnet di LitVM (chain 4441), 10 tx/hari.
// Saldo wallet dibaca on-chain via RPC publik LitVM (read-only, tanpa
// private key): zkLTC native (eth_getBalance), nonce EOA
// (eth_getTransactionCount), dan saldo lithUSDC/lithUSDT via balanceOf
// ERC-20 (selector standar 0x70a08231, 6 desimal).
// Posisi market (supply/borrow/collateral per market) TIDAK dibaca via
// eth_call di modul ini: selector Comet borrowBalanceOf /
// collateralBalanceOf belum terverifikasi di VM ini, jadi posisi diambil
// dari baris "RUN HARIAN" di ~/workspace/lithium/daily-log.md — baris itu
// ditulis skrip harian (lithium_daily_10.mjs) setelah verifikasi on-chain
// langsung, dan dilabeli sebagai "dari log" di output. Target harian:
// 10 tx, posisi akhir bersih (supply 0, borrow 0, collateral 0,1 zkLTC
// per market). Faucet: 100 lithUSDC + 100 lithUSDT per 24 jam.
// Saldo terakhir terverifikasi on-chain 8 Des 2026 07:15 WIB: USDC
// 299,999983 / USDT 299,999988 / zkLTC 0,29514316544, nonce EOA 1082.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const RPC_URL = "https://rpc.testnet.liteforge.zeeve.net/";
const CHAIN_ID = 4441;
const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";
const DAILY_LOG_PATH = join(homedir(), "workspace", "lithium", "daily-log.md");
const RPC_TIMEOUT_MS = 15000;
const BALANCE_OF_SELECTOR = "0x70a08231"; // balanceOf(address) — standar ERC-20
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export const LITHIUM_MARKETS = [
  {
    key: "USDC",
    market: "0x9AAF693E76547ab9423D680890F5c8432C4c9619",
    token: "0xc4361F046d767615ea70b8C65f7740CEB775Bbed",
    symbol: "lithUSDC",
  },
  {
    key: "USDT",
    market: "0x5AbB1216c61b36518a37Cd6dCC4733bf9aFe3895",
    token: "0xb341d9bce2C1Cee5ed2cD8B26d0F9EB420272A39",
    symbol: "lithUSDT",
  },
];
export const LITHIUM_FAUCET = "0x013d501c17C87cfaa3Ac10578AA6dE6a432674Ca";
export const LITHIUM_DAILY_TARGET = 10;
export const LITHIUM_COLLATERAL_TARGET = "0.1"; // zkLTC per market

// Format raw unit 6 desimal (BigInt) ala ethers.formatUnits: "299.999983".
// Tidak pernah throw untuk input BigInt.
export function formatUnits6(raw) {
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const whole = abs / 1000000n;
  const frac = (abs % 1000000n).toString().padStart(6, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}${frac ? `.${frac}` : ".0"}`;
}

// Angka log harian memakai koma sebagai pemisah desimal Indonesia
// ("299,999983" = 299.999983, "0,1" = 0.1). Kembalikan Number atau null.
function parseIdNumber(text) {
  if (typeof text !== "string") return null;
  const n = Number(text.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Parse satu baris "RUN HARIAN" dari daily-log.md, mis.:
// 2026-12-08T00:14:31Z | RUN HARIAN 07:15 WIB OK — 25 tx live (...).
// Posisi akhir: USDC supply 0 / borrow 0 / coll 0,1 zkLTC; USDT supply 0 /
// borrow 0 / coll 0,1 zkLTC. Saldo terverifikasi on-chain: USDC 299,999983
// / USDT 299,999988 / zkLTC wallet 0,29514316544 (...). Nonce EOA 1082 ...
// Kembalikan objek run atau { error } — tidak pernah throw.
export function parseDailyRunLine(line) {
  if (typeof line !== "string" || !line.includes("RUN HARIAN")) {
    return { error: "bukan baris RUN HARIAN" };
  }
  const dateMatch = line.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)/);
  const txMatch = line.match(/(\d+)\s+tx live/);
  const posMatch = line.match(
    /USDC supply (\S+) \/ borrow (\S+) \/ coll (\S+) zkLTC; USDT supply (\S+) \/ borrow (\S+) \/ coll (\S+) zkLTC/,
  );
  const balMatch = line.match(
    /Saldo terverifikasi on-chain: USDC (\S+) \/ USDT (\S+) \/ zkLTC wallet (\S+)/,
  );
  const nonceMatch = line.match(/Nonce EOA (\d+)/);
  if (!posMatch) return { error: "posisi akhir tidak ditemukan" };
  const [usdcSupply, usdcBorrow, usdcColl, usdtSupply, usdtBorrow, usdtColl] =
    posMatch.slice(1).map(parseIdNumber);
  if ([usdcSupply, usdcBorrow, usdcColl, usdtSupply, usdtBorrow, usdtColl].some((n) => n === null)) {
    return { error: "angka posisi tidak bisa diparse" };
  }
  return {
    date: dateMatch ? dateMatch[1] : null,
    txCount: txMatch ? Number(txMatch[1]) : null,
    usdc: { supply: usdcSupply, borrow: usdcBorrow, collateral: usdcColl },
    usdt: { supply: usdtSupply, borrow: usdtBorrow, collateral: usdtColl },
    balances: balMatch
      ? {
          usdc: parseIdNumber(balMatch[1]),
          usdt: parseIdNumber(balMatch[2]),
          zkLtc: parseIdNumber(balMatch[3]),
        }
      : null,
    nonce: nonceMatch ? Number(nonceMatch[1]) : null,
  };
}

// Ambil baris RUN HARIAN terakhir dari isi daily-log.md.
export function parseDailyLog(text) {
  if (typeof text !== "string" || !text.trim()) return { error: "log kosong" };
  const lines = text.split("\n").filter((l) => l.includes("RUN HARIAN"));
  if (!lines.length) return { error: "tidak ada baris RUN HARIAN" };
  return parseDailyRunLine(lines[lines.length - 1]);
}

// Posisi bersih = supply 0, borrow 0, collateral 0,1 zkLTC di kedua market.
export function isPositionClean(run) {
  if (!run || run.error) return false;
  return (
    run.usdc.supply === 0 &&
    run.usdc.borrow === 0 &&
    run.usdc.collateral === 0.1 &&
    run.usdt.supply === 0 &&
    run.usdt.borrow === 0 &&
    run.usdt.collateral === 0.1
  );
}

// JSON-RPC call; kembalikan { result } atau { error } — tidak pernah throw.
async function rpcJson(method, params) {
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
    });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    const json = await res.json();
    if (json.error) return { error: json.error.message ?? JSON.stringify(json.error) };
    return { result: json.result };
  } catch (e) {
    return { error: e.name === "TimeoutError" ? "timeout" : (e.message ?? String(e)) };
  }
}

function hexToBigInt(hex) {
  if (typeof hex !== "string" || !hex.startsWith("0x")) return null;
  try {
    return BigInt(hex);
  } catch {
    return null;
  }
}

async function tokenBalance(token) {
  const data =
    BALANCE_OF_SELECTOR + EOA.slice(2).toLowerCase().padStart(64, "0");
  const { result, error } = await rpcJson("eth_call", [
    { to: token, data },
    "latest",
  ]);
  if (error) return { error };
  const raw = hexToBigInt(result);
  if (raw === null) return { error: "hasil eth_call bukan hex" };
  return { raw, formatted: formatUnits6(raw) };
}

export async function lithiumStatus() {
  const [zkLtcRes, nonceRes, ...tokenRes] = await Promise.all([
    rpcJson("eth_getBalance", [EOA, "latest"]),
    rpcJson("eth_getTransactionCount", [EOA, "latest"]),
    ...LITHIUM_MARKETS.map((m) => tokenBalance(m.token)),
  ]);
  let lastRun = null;
  let logError = null;
  try {
    lastRun = parseDailyLog(readFileSync(DAILY_LOG_PATH, "utf8"));
    if (lastRun.error) {
      logError = lastRun.error;
      lastRun = null;
    }
  } catch (e) {
    logError = e.code === "ENOENT" ? "daily-log.md tidak ada" : (e.message ?? String(e));
  }
  const zkLtcRaw = hexToBigInt(zkLtcRes.result);
  const nonce = hexToBigInt(nonceRes.result);
  const wallet = {
    zkLtc: zkLtcRaw === null ? null : (Number(zkLtcRaw) / 1e18).toString(),
    nonce: nonce === null ? null : Number(nonce),
  };
  let readsOk = zkLtcRaw !== null && nonce !== null;
  for (let i = 0; i < LITHIUM_MARKETS.length; i++) {
    const t = tokenRes[i];
    wallet[LITHIUM_MARKETS[i].key.toLowerCase()] =
      t.raw !== undefined ? t.formatted : null;
    if (t.error) readsOk = false;
  }
  return {
    rpc: RPC_URL,
    chainId: CHAIN_ID,
    eoa: EOA,
    faucet: LITHIUM_FAUCET,
    dailyTarget: LITHIUM_DAILY_TARGET,
    wallet,
    lastRun,
    logError,
    positionsClean: lastRun ? isPositionClean(lastRun) : null,
    rpcError:
      zkLtcRes.error ?? nonceRes.error ?? tokenRes.find((t) => t.error)?.error ?? null,
    ok: readsOk,
  };
}

export function formatLithiumStatus(s) {
  const lines = ["Lithium — lending testnet LitVM (10 tx/hari, faucet 100+100/hari)"];
  lines.push(`  saldo wallet: lithUSDC ${s.wallet.usdc ?? "?"} / lithUSDT ${s.wallet.usdt ?? "?"}`);
  lines.push(
    `  zkLTC wallet: ${s.wallet.zkLtc ?? "?"} (0,2 terkunci sbg collateral 0,1/market)` +
      ` / nonce EOA: ${s.wallet.nonce ?? "?"}`,
  );
  if (s.lastRun) {
    lines.push(
      `  run harian terakhir: ${s.lastRun.date ?? "?"} — ${s.lastRun.txCount ?? "?"} tx` +
        ` (target ${s.dailyTarget}/hari)`,
    );
    lines.push(
      `  posisi akhir (dari log): USDC supply ${s.lastRun.usdc.supply} / borrow ${s.lastRun.usdc.borrow}` +
        ` / coll ${s.lastRun.usdc.collateral} zkLTC; USDT supply ${s.lastRun.usdt.supply}` +
        ` / borrow ${s.lastRun.usdt.borrow} / coll ${s.lastRun.usdt.collateral} zkLTC` +
        ` — ${s.positionsClean ? "BERSIH" : "TIDAK BERSIH"}`,
    );
  } else {
    lines.push(`  run harian: tidak terbaca dari log (${s.logError ?? "?"})`);
  }
  if (s.rpcError) lines.push(`  RPC error: ${s.rpcError}`);
  return lines.join("\n");
}
