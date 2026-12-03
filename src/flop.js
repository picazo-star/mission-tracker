// Status FLOP Network testnet: tinggi blok + kesehatan faucet.
// RPC HTTPS publik dan endpoint faucet resmi. Tidak ada private key di sini.

const RPC_URL = "https://testnet.flop.network/";
const FAUCET_URL = "https://faucet.flop.network";
// Batas waktu tiap request: tanpa ini, fetch yang menggantung menahan
// perintah `flop` dan `summary` selamanya (Node tidak punya timeout bawaan).
const RPC_TIMEOUT_MS = 15000;
const FAUCET_TIMEOUT_MS = 15000;

async function rpc(method, params = []) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`RPC ${data.error.message}`);
  return data.result;
}

async function faucet(path) {
  const res = await fetch(`${FAUCET_URL}${path}`, {
    signal: AbortSignal.timeout(FAUCET_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Faucet ${path} HTTP ${res.status}`);
  return res.json();
}

// Samakan pesan timeout dengan modul lain ("timeout", bukan pesan DOMException).
function errText(e) {
  return e.name === "TimeoutError" ? "timeout" : e.message;
}

export async function flopStatus() {
  const out = { chain: "flop_testnet", ok: false };
  try {
    const head = await rpc("chain_getHeader");
    out.block = parseInt(head.number, 16);
    // chain_getFinalizedHead mengembalikan HASH blok, bukan nomor.
    const finalizedHash = await rpc("chain_getFinalizedHead");
    out.finalizedHash = finalizedHash;
    try {
      const fHead = await rpc("chain_getHeader", [finalizedHash]);
      out.finalized = parseInt(fHead.number, 16);
    } catch {
      out.finalized = null;
    }
  } catch (e) {
    out.chainError = errText(e);
  }
  try {
    const health = await faucet("/health");
    out.faucetReady = health?.ready === true;
    out.faucetLive = health?.live === true;
    // funding pindah ke dependencies.funding.ok (skema /health berubah 25 Nov)
    out.fundingOk = health?.dependencies?.funding?.ok === true;
    const raw = health?.freeBalanceRaw;
    out.faucetBalance =
      raw !== undefined && raw !== null
        ? Number(BigInt(raw) / BigInt(10) ** BigInt(health?.decimals ?? 18))
        : null;
  } catch (e) {
    out.faucetError = errText(e);
  }
  out.ok = Number.isInteger(out.block) && out.faucetReady !== undefined;
  return out;
}

export function formatFlopStatus(s) {
  const lines = ["FLOP testnet"];
  lines.push(`  blok: ${s.block ?? "?"} (final: ${s.finalized ?? s.finalizedHash?.slice(0, 10) ?? "?"})`);
  if (s.chainError) lines.push(`  chain error: ${s.chainError}`);
  lines.push(`  faucet ready: ${s.faucetReady ? "YA" : "BELUM"}${s.faucetLive ? " (LIVE)" : ""}`);
  lines.push(`  faucet funding ok: ${s.fundingOk ? "YA" : "TIDAK"}`);
  if (s.faucetBalance !== null && s.faucetBalance !== undefined)
    lines.push(`  saldo faucet: ${s.faucetBalance} FLOP`);
  if (s.faucetError) lines.push(`  faucet error: ${s.faucetError}`);
  return lines.join("\n");
}
