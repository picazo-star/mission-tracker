// Status Kenomic testnet (Arbitrum Sepolia, chain 421614) — platform launch
// token AI "Keni": design → simulasi → launch (+500 poin/token, cap
// 3 launch/hari) → trade. Rutinitas harian otomatis ~08:49 WIB: mint K2USD
// maks 50.000/hari, launch sampai cap, trade volume + first-trade token
// baru, simulasi re-run. Token Edy: Nasgor (NASGR) diluncurkan 19 Des 2026.
// Modul ini read-only via RPC publik: saldo ETH EOA (gas), saldo K2USD
// (modal trade/launch), dan saldo NASGR. Poin/rank hanya terbaca lewat API
// terautentikasi (cookie sesi) — modul TIDAK memakai cookie, jadi poin
// dilaporkan sebagai catatan terverifikasi terakhir bertanggal, bukan
// angka live. Tidak mengirim transaksi, tidak memakai private key.

// RPC publik Arbitrum Sepolia; dicoba berurutan sampai ada yang menjawab
// (RPC resmi sepolia-rollup.arbitrum.io menolak 403 dari VM, cek 19 Des).
export const KENOMIC_RPCS = [
  "https://arbitrum-sepolia.drpc.org",
  "https://arbitrum-sepolia-rpc.publicnode.com",
];
export const KENOMIC_CHAIN_ID = 421614;
// K2USD (Kenomic Test Dollar v2, 6 desimal) — mint harian maks 50.000.
export const KENOMIC_K2USD = "0xc77Cb4668F936f862551328AbF8d41e7A38100c9";
export const KENOMIC_K2USD_DECIMALS = 6;
export const KENOMIC_K2USD_DAILY_MINT_MAX = 50000;
// Nasgor (NASGR, 18 desimal) — token Edy, launch 19 Des 2026. Saldo EOA
// bisa 0 karena alokasi creator vesting/beneficiary, bukan berarti hilang.
export const KENOMIC_NASGR = "0xEfAd121f1Ce4E1eC8d5E9296B6e1D6983DB6B80f";
export const KENOMIC_NASGR_DECIMALS = 18;
export const KENOMIC_LAUNCH_CAP_PER_DAY = 3;
// Catatan poin terverifikasi terakhir (run harian 19 Des 2026 ~09:30 WIB,
// dari API campaign/me): kredit trade/launch/sim hari itu belum masuk saat
// run tutup (indexer batch) — angka live hanya di dashboard/API bercookie.
export const KENOMIC_LAST_POINTS = {
  points: 4678,
  rank: 11165,
  date: "2026-12-19",
};
// Ambang peringatan: ETH di bawah ini = gas Arb Sepolia menipis untuk
// rutinitas harian (mint + 3 launch + trade); K2USD di bawah ini = modal
// trade volume hari itu perlu mint dulu.
export const KENOMIC_LOW_ETH = 0.01;
export const KENOMIC_LOW_K2USD = 1000;

const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";
const SEL_BALANCE_OF = "0x70a08231"; // balanceOf(address)

function pad32(hexNoPrefix) {
  return hexNoPrefix.padStart(64, "0");
}

// Hasil eth_call uint256 (hex 32 byte) -> BigInt, null bila tidak valid.
export function decodeUint256(hex) {
  if (typeof hex !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hex)) return null;
  try {
    return BigInt(hex);
  } catch {
    return null;
  }
}

// Jumlah token mentah (BigInt) -> desimal tampilan sesuai decimals.
export function rawToDecimal(raw, decimals) {
  if (typeof raw !== "bigint" || !Number.isInteger(decimals) || decimals < 0)
    return null;
  return Number(raw) / 10 ** decimals;
}

async function rpcOnce(fetchFn, url, method, params) {
  const res = await fetchFn(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message ?? JSON.stringify(data.error));
  return data.result;
}

// Coba tiap RPC sampai satu menjawab; error terakhir dilempar bila semua
// gagal supaya pemanggil melaporkan penyebabnya apa adanya.
export async function rpcWithFallback(fetchFn, method, params, rpcs = KENOMIC_RPCS) {
  let lastError = null;
  for (const url of rpcs) {
    try {
      return await rpcOnce(fetchFn, url, method, params);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error("tidak ada RPC Kenomic");
}

export async function kenomicStatus(fetchFn = fetch) {
  try {
    const balanceArg = SEL_BALANCE_OF + pad32(EOA.slice(2).toLowerCase());
    const [chainHex, blockHex, ethHex, k2usdHex, nasgrHex] = await Promise.all([
      rpcWithFallback(fetchFn, "eth_chainId", []),
      rpcWithFallback(fetchFn, "eth_blockNumber", []),
      rpcWithFallback(fetchFn, "eth_getBalance", [EOA, "latest"]),
      rpcWithFallback(fetchFn, "eth_call", [{ to: KENOMIC_K2USD, data: balanceArg }, "latest"]),
      rpcWithFallback(fetchFn, "eth_call", [{ to: KENOMIC_NASGR, data: balanceArg }, "latest"]),
    ]);
    const chainId = typeof chainHex === "string" ? Number(BigInt(chainHex)) : null;
    const block = typeof blockHex === "string" ? Number(BigInt(blockHex)) : null;
    const ethBalance =
      typeof ethHex === "string" ? Number(BigInt(ethHex)) / 1e18 : null;
    const k2usdBalance = rawToDecimal(decodeUint256(k2usdHex), KENOMIC_K2USD_DECIMALS);
    const nasgrBalance = rawToDecimal(decodeUint256(nasgrHex), KENOMIC_NASGR_DECIMALS);
    return {
      chainId,
      chainOk: chainId === KENOMIC_CHAIN_ID,
      block,
      ethBalance,
      lowEth: ethBalance !== null && ethBalance < KENOMIC_LOW_ETH,
      k2usdBalance,
      lowK2usd: k2usdBalance !== null && k2usdBalance < KENOMIC_LOW_K2USD,
      nasgrBalance,
      lastPoints: KENOMIC_LAST_POINTS,
      rpcError: null,
      // OK = RPC menjawab di chain yang benar dan kedua saldo token terbaca.
      ok:
        chainId === KENOMIC_CHAIN_ID &&
        ethBalance !== null &&
        k2usdBalance !== null &&
        nasgrBalance !== null,
    };
  } catch (e) {
    return {
      chainId: null,
      chainOk: false,
      block: null,
      ethBalance: null,
      lowEth: false,
      k2usdBalance: null,
      lowK2usd: false,
      nasgrBalance: null,
      lastPoints: KENOMIC_LAST_POINTS,
      rpcError: e.message ?? String(e),
      ok: false,
    };
  }
}

function fmt(n, digits = 2) {
  return n === null || n === undefined
    ? "?"
    : n.toLocaleString("id-ID", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
}

export function formatKenomicStatus(s) {
  const lines = ["Kenomic — testnet Arbitrum Sepolia (launch/trade harian, cap 3 launch/hari)"];
  if (s.rpcError) {
    lines.push(`  RPC tidak terjangkau (${s.rpcError})`);
  } else {
    lines.push(
      `  chain ${s.chainId}${s.chainOk ? "" : ` — BUKAN ${KENOMIC_CHAIN_ID}!`}, blok ${s.block ?? "?"}`,
    );
    lines.push(
      `  saldo EOA: ${fmt(s.ethBalance, 5)} ETH${s.lowEth ? " — RENDAH, gas rutinitas harian menipis" : ""}` +
        `, ${fmt(s.k2usdBalance)} K2USD${s.lowK2usd ? ` — RENDAH, mint maks ${fmt(KENOMIC_K2USD_DAILY_MINT_MAX, 0)}/hari dulu` : ""}` +
        `, ${fmt(s.nasgrBalance)} NASGR${s.nasgrBalance === 0 ? " (alokasi creator vesting)" : ""}`,
    );
  }
  const p = s.lastPoints;
  lines.push(
    `  poin terakhir terverifikasi: ${fmt(p.points, 0)} (rank #${fmt(p.rank, 0)}, ${p.date}) — live hanya via API bercookie, tidak dibaca modul`,
  );
  return lines.join("\n");
}
