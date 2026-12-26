// Status VPERP testnet — perp DEX di VCore L1 (chain 20261028),
// rutinitas harian 10 trade mengikuti arah market (margin 50 tUSDC,
// leverage 20x, TP +8% margin / SL -5% / maks 12 menit per trade),
// dibaca dari state.json runner harian (tanpa jaringan, tanpa
// private key; modul ini tidak pernah membuka/menutup posisi).
// Equity/PnL/rank adalah bacaan state terakhir — rank kompetisi
// testnet-s1 dari snapshot per jam, bisa tertinggal dari trade
// terakhir. Trade yang masih terbuka (stillOpen) ditandai apa
// adanya: runner yang mati meninggalkan posisi orphan tanpa
// monitoring TP/SL lokal, jadi itu keadaan yang harus terlihat,
// bukan disembunyikan. Reward referral baru aktif setelah volume
// kumulatif 10.000 USDC.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const VPERP_STATE_PATH = join(homedir(), "workspace", "vperp", "state.json");
export const VPERP_DAILY_TARGET = 10;
export const VPERP_REFERRAL_VOLUME_USDC = 10000;
// Trade harian; state terakhir >= 2 hari lalu = cron terlewat.
export const VPERP_STALE_DAYS = 2;

function todayWib(now) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function daysBetween(fromYmd, toYmd) {
  const a = Date.parse(`${fromYmd}T00:00:00Z`);
  const b = Date.parse(`${toYmd}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// Ringkas state runner: progres trade hari itu, PnL hari itu
// (jumlah pnl trade tercatat), equity terakhir yang diketahui
// (equityAfter trade terakhir, atau finalEquity bila hari selesai),
// menang/kalah, posisi orphan, dan rank/volume kompetisi.
// Null bila state tidak berbentuk state runner VPERP.
export function summarizeVperpState(state) {
  if (!state || typeof state !== "object") return null;
  if (typeof state.date !== "string" || !Array.isArray(state.trades)) return null;
  const trades = state.trades.filter((t) => t && typeof t === "object");
  const closed = trades.filter((t) => t.stillOpen !== true);
  const open = trades.filter((t) => t.stillOpen === true);
  const pnlValues = closed.map((t) => num(t.pnl)).filter((v) => v !== null);
  const last = trades.length ? trades[trades.length - 1] : null;
  const comp = state.competition && typeof state.competition === "object"
    ? state.competition
    : null;
  const volumeUsd = comp ? num(comp.volume_usd) : null;
  return {
    date: state.date,
    tradesDone: closed.length,
    tradesOpen: open.length,
    target: VPERP_DAILY_TARGET,
    done: state.done === true || closed.length >= VPERP_DAILY_TARGET,
    dayPnl: pnlValues.length
      ? pnlValues.reduce((a, b) => a + b, 0)
      : null,
    wins: pnlValues.filter((v) => v > 0).length,
    losses: pnlValues.filter((v) => v < 0).length,
    bestPnl: pnlValues.length ? Math.max(...pnlValues) : null,
    worstPnl: pnlValues.length ? Math.min(...pnlValues) : null,
    equity: num(last?.equityAfter) ?? num(state.finalEquity),
    rank: num(state.rank) ?? (comp ? num(comp.rank) : null),
    volumeUsd,
    referralActive:
      volumeUsd === null ? null : volumeUsd >= VPERP_REFERRAL_VOLUME_USDC,
    snapshotBatch: comp && typeof comp.published_batch_id === "string"
      ? comp.published_batch_id
      : null,
  };
}

export function vperpStatus(path = VPERP_STATE_PATH, now = new Date()) {
  let state;
  try {
    state = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    return {
      latest: null,
      readError:
        e.code === "ENOENT" ? "state.json runner VPERP tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  const summary = summarizeVperpState(state);
  if (!summary)
    return { latest: null, readError: "state.json bukan state runner VPERP", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.date, today);
  const latest = {
    ...summary,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= VPERP_STALE_DAYS,
  };
  return {
    latest,
    readError: null,
    // Orphan terbuka atau state basi = tidak OK; hari yang sedang
    // berjalan (belum 10/10) tetap OK selama state hari ini.
    ok: !latest.stale && latest.tradesOpen === 0,
  };
}

const fmtSigned = (v, digits = 2) =>
  v === null ? "?" : `${v >= 0 ? "+" : ""}${v.toFixed(digits)}`;

export function formatVperpStatus(s) {
  const lines = ["VPERP testnet — 10 trade/hari mengikuti arah market (state runner, tanpa jaringan)"];
  if (!s.latest) {
    lines.push(`  state runner: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  lines.push(
    `  run terakhir: ${l.date}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `, trade ${l.tradesDone}/${l.target}${l.done ? " (selesai)" : " (berjalan)"}` +
      `${l.tradesOpen ? ` — ${l.tradesOpen} POSISI MASIH TERBUKA (orphan tanpa monitoring TP/SL?)` : ""}`,
  );
  lines.push(
    `  PnL hari itu ${fmtSigned(l.dayPnl)} tUSDC` +
      ` (menang ${l.wins}, kalah ${l.losses}` +
      `${l.bestPnl !== null ? `, terbaik ${fmtSigned(l.bestPnl)}` : ""}` +
      `${l.worstPnl !== null ? `, terburuk ${fmtSigned(l.worstPnl)}` : ""})` +
      `, equity ${l.equity !== null ? `${l.equity.toFixed(2)} tUSDC` : "?"}`,
  );
  lines.push(
    `  rank kompetisi ${l.rank !== null ? `#${l.rank.toLocaleString("id-ID")}` : "?"}` +
      `${l.snapshotBatch ? ` (snapshot ${l.snapshotBatch}, bisa tertinggal dari trade terakhir)` : ""}` +
      `, volume kumulatif ${l.volumeUsd !== null ? `${l.volumeUsd.toLocaleString("id-ID", { maximumFractionDigits: 2 })} USDC` : "?"}` +
      `${l.referralActive === null ? "" : l.referralActive ? " — reward referral AKTIF (>= 10.000 USDC)" : " — reward referral belum aktif (< 10.000 USDC)"}`,
  );
  return lines.join("\n");
}
