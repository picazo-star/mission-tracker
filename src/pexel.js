// Status PEXEL (PEX) — token watch-only di BSC.
// Harga, likuiditas, volume 24j, dan transaksi 24j diambil dari DexScreener
// (API publik token-pairs, tanpa key). Read-only: tidak ada transaksi,
// tidak ada private key, tidak ada jual/beli — sesuai perintah Edy,
// PEXEL hanya dipantau, tidak pernah dibeli/dijual.
// Perhatian: harga token ini TIDAK bisa dipercaya bila likuiditas sangat
// kecil (baseline ~$5 total, 28 Nov 2026) — modul selalu menampilkan
// likuiditas bersama harga, dan memakai pair dengan likuiditas tertinggi
// secara konsisten supaya pergantian pair tidak terbaca sebagai lonjakan
// harga (artefak 30 Nov 2026: pair 0x1a3e... hilang dari hasil DexScreener,
// harga tercatat -96% padahal pair Uniswap/USDT tidak bergerak).

const TOKEN = "0x3Ba46dBAea8f58cb3bd35B252c3977bC250090c7"; // PEXEL (PEX), BSC
const API_URL = `https://api.dexscreener.com/token-pairs/v1/bsc/${TOKEN}`;
// Batas waktu request DexScreener: tanpa ini, API yang menggantung menahan
// perintah `pexel` dan `summary` (modul lain sudah punya timeout sendiri).
const API_TIMEOUT_MS = 15000;

// Ambang alert dari standing order PEXEL watch (28 Nov 2026):
// likuiditas $1.000, pergerakan harga 50%, volume 24j $1.000.
export const ALERT_LIQUIDITY_USD = 1000;
export const ALERT_PRICE_MOVE_PCT = 50;
export const ALERT_VOLUME_24H_USD = 1000;

// DexScreener mengembalikan angka sebagai string di beberapa field
// (priceUsd, priceNative) dan sebagai number di field lain — terima keduanya.
function num(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export async function pexelStatus() {
  const out = { token: TOKEN, chain: "bsc", ok: false, pairs: 0 };
  try {
    const res = await fetch(API_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`DexScreener HTTP ${res.status}`);
    const pairs = await res.json();
    if (!Array.isArray(pairs) || pairs.length === 0) {
      out.apiError = "tidak ada pair untuk token ini";
      return out;
    }
    out.pairs = pairs.length;
    // Pair utama = likuiditas tertinggi, dipakai konsisten untuk harga.
    const sorted = [...pairs].sort(
      (a, b) => (num(b?.liquidity?.usd) ?? 0) - (num(a?.liquidity?.usd) ?? 0),
    );
    const main = sorted[0];
    out.mainPair = {
      pairAddress: main.pairAddress ?? null,
      dexId: main.dexId ?? null,
      quoteSymbol: main.quoteToken?.symbol ?? null,
      liquidityUsd: num(main.liquidity?.usd),
    };
    out.priceUsd = num(main.priceUsd);
    out.priceChange24hPct = num(main.priceChange?.h24);
    // Agregat semua pair: likuiditas + volume + transaksi 24j.
    let liquidityUsd = 0;
    let volume24hUsd = 0;
    let buys24h = 0;
    let sells24h = 0;
    for (const p of pairs) {
      liquidityUsd += num(p?.liquidity?.usd) ?? 0;
      volume24hUsd += num(p?.volume?.h24) ?? 0;
      buys24h += num(p?.txns?.h24?.buys) ?? 0;
      sells24h += num(p?.txns?.h24?.sells) ?? 0;
    }
    out.liquidityUsd = liquidityUsd;
    out.volume24hUsd = volume24hUsd;
    out.txns24h = { buys: buys24h, sells: sells24h, total: buys24h + sells24h };
    // Alert sesuai ambang standing order.
    out.alerts = [];
    if (liquidityUsd >= ALERT_LIQUIDITY_USD)
      out.alerts.push(`likuiditas $${liquidityUsd.toFixed(2)} ≥ $${ALERT_LIQUIDITY_USD}`);
    if (
      out.priceChange24hPct !== null &&
      Math.abs(out.priceChange24hPct) >= ALERT_PRICE_MOVE_PCT
    )
      out.alerts.push(
        `harga bergerak ${out.priceChange24hPct.toFixed(1)}% dalam 24j (ambang ±${ALERT_PRICE_MOVE_PCT}%)`,
      );
    if (volume24hUsd >= ALERT_VOLUME_24H_USD)
      out.alerts.push(`volume 24j $${volume24hUsd.toFixed(2)} ≥ $${ALERT_VOLUME_24H_USD}`);
    out.ok = out.priceUsd !== null;
  } catch (e) {
    out.apiError = e.name === "TimeoutError" ? "timeout" : e.message;
  }
  return out;
}

export function formatPexelStatus(s) {
  const lines = ["PEXEL (PEX) — watch-only, BSC"];
  if (s.apiError) lines.push(`  API error: ${s.apiError}`);
  if (s.priceUsd === null || s.priceUsd === undefined) {
    lines.push("  harga: ? (tidak tersedia)");
  } else {
    const chg =
      s.priceChange24hPct === null || s.priceChange24hPct === undefined
        ? "?"
        : `${s.priceChange24hPct >= 0 ? "+" : ""}${s.priceChange24hPct.toFixed(2)}%`;
    lines.push(`  harga: $${s.priceUsd} (${chg} 24j)`);
  }
  lines.push(
    `  likuiditas total: $${s.liquidityUsd !== undefined ? s.liquidityUsd.toFixed(2) : "?"} (${s.pairs ?? 0} pair)`,
  );
  if (s.mainPair) {
    lines.push(
      `  pair utama: ${s.mainPair.dexId ?? "?"} / ${s.mainPair.quoteSymbol ?? "?"}${s.mainPair.pairAddress ? ` (${s.mainPair.pairAddress.slice(0, 6)}…${s.mainPair.pairAddress.slice(-4)})` : ""} — likuiditas $${s.mainPair.liquidityUsd !== null && s.mainPair.liquidityUsd !== undefined ? s.mainPair.liquidityUsd.toFixed(2) : "?"}`,
    );
  }
  lines.push(
    `  volume 24j: $${s.volume24hUsd !== undefined ? s.volume24hUsd.toFixed(2) : "?"}`,
  );
  if (s.txns24h)
    lines.push(
      `  transaksi 24j: ${s.txns24h.total} (${s.txns24h.buys} beli / ${s.txns24h.sells} jual)`,
    );
  if (s.alerts && s.alerts.length) {
    lines.push("  ALERT:");
    for (const a of s.alerts) lines.push(`    - ${a}`);
  } else if (s.ok) {
    lines.push("  alert: tidak ada — di bawah semua ambang");
  }
  if (s.liquidityUsd !== undefined && s.liquidityUsd < 100)
    lines.push("  catatan: likuiditas sangat kecil — harga tampil tidak bisa dipercaya");
  return lines.join("\n");
}
