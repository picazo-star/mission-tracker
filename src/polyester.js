// Status Polyester — DEX spot testnet (paper funds, bukan uang sungguhan):
// rutinitas harian 10 trade BTC-USDT + 10 swap, tiap leg minimal 3.000 USDT
// (aturan Edy 12 Des 2026; skrip memakai 3.050 di leg pertama supaya leg
// balik setelah fee tetap >= 3.000). Klaim reward harian 1x/24 jam adalah
// langkah manual Edy di aplikasi, bukan lewat API — modul ini tidak bisa
// melihatnya dan melaporkannya apa adanya.
// Modul ini read-only dan TIDAK menyentuh jaringan / API key: status dibaca
// dari file hasil run harian cron polyester-daily-100-trades
// (~/workspace/polyester/trade-run-YYYY-MM-DD.json dan
// swap-run-YYYY-MM-DD.json). File run tertanggal paling baru yang dipakai;
// run yang bukan hari ini ditandai BASI, status selain "completed" dan
// notional leg di bawah minimum 3.000 USDT ditandai sebagai perhatian —
// keduanya pernah terjadi nyata (swap berhenti karena error, ukuran trade
// turun saat saldo testnet menipis), jadi dilaporkan, bukan disembunyikan.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const POLYESTER_DIR = join(homedir(), "workspace", "polyester");
// Target rutinitas harian sejak 8 Des 2026 (sebelumnya 100/hari).
export const POLYESTER_TARGET_TRADES = 10;
export const POLYESTER_TARGET_SWAPS = 10;
// Minimum notional per leg (Edy 12 Des 2026).
export const POLYESTER_MIN_NOTIONAL_USDT = 3000;
// Base scale BTC-USDT = 8 (qty_scaled / 10^8 = qty BTC).
export const POLYESTER_BTC_BASE_SCALE = 8;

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

// Nilai e18 (fee/spent/received) -> angka desimal. JSON.parse sudah
// kehilangan presisi di atas 2^53, cukup untuk tampilan 2-4 desimal.
export function e18ToNumber(v) {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n / 1e18 : null;
}

// Parse isi trade-run-YYYY-MM-DD.json. Tidak pernah throw.
export function parseTradeRun(data, date) {
  if (!data || typeof data !== "object") return { error: "data trade bukan objek" };
  const trips = Array.isArray(data.round_trips) ? data.round_trips : [];
  const notionals = trips
    .map((t) => {
      const qty = Number(t?.buy_qty_scaled) / 10 ** POLYESTER_BTC_BASE_SCALE;
      const price = Number(t?.buy_price);
      return Number.isFinite(qty) && Number.isFinite(price) && qty > 0
        ? qty * price
        : null;
    })
    .filter((n) => n !== null);
  return {
    date,
    status: typeof data.status === "string" ? data.status : null,
    roundTrips: trips.length,
    tradesDone:
      typeof data.trades_done_api === "number" ? data.trades_done_api : trips.length * 2,
    totalFeesUsdt: e18ToNumber(data.total_fees_e18),
    minNotionalUsdt: notionals.length ? Math.min(...notionals) : null,
    avgNotionalUsdt: notionals.length
      ? notionals.reduce((a, b) => a + b, 0) / notionals.length
      : null,
    belowMinNotional: notionals.some((n) => n < POLYESTER_MIN_NOTIONAL_USDT),
  };
}

// Parse isi swap-run-YYYY-MM-DD.json. Tidak pernah throw.
export function parseSwapRun(data, date) {
  if (!data || typeof data !== "object") return { error: "data swap bukan objek" };
  const swaps = Array.isArray(data.swaps) ? data.swaps : [];
  // Leg pertama tiap pasangan swap (n ganjil) berangkat dari USDT: spent-nya
  // adalah notional leg itu. Leg balik berdenominasi token lain, tidak
  // dibandingkan ke minimum USDT.
  const firstLegs = swaps.filter(
    (s) => typeof s?.direction === "string" && s.direction.startsWith("USDT->"),
  );
  const notionals = firstLegs
    .map((s) => e18ToNumber(s.spent_e18))
    .filter((n) => n !== null);
  return {
    date: typeof data.date === "string" ? data.date : date,
    status: typeof data.status === "string" ? data.status : null,
    swapsDone: swaps.length,
    error: typeof data.error === "string" ? data.error : null,
    minNotionalUsdt: notionals.length ? Math.min(...notionals) : null,
    belowMinNotional: notionals.some((n) => n < POLYESTER_MIN_NOTIONAL_USDT),
  };
}

function latestRunFile(dir, prefix) {
  let names;
  try {
    names = readdirSync(dir);
  } catch (e) {
    return { error: e.code === "ENOENT" ? "direktori polyester tidak ada" : (e.message ?? String(e)) };
  }
  const dated = names
    .map((name) => {
      const m = name.match(new RegExp(`^${prefix}-(\\d{4}-\\d{2}-\\d{2})\\.json$`));
      return m ? { name, date: m[1] } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!dated.length) return { error: `tidak ada file ${prefix}-*.json` };
  const latest = dated[dated.length - 1];
  try {
    return { date: latest.date, data: JSON.parse(readFileSync(join(dir, latest.name), "utf8")) };
  } catch (e) {
    return { date: latest.date, error: `file ${latest.name} tidak terbaca (${e.message ?? e})` };
  }
}

export function polyesterStatus(dir = POLYESTER_DIR, now = new Date()) {
  const today = todayWib(now);
  const tradeFile = latestRunFile(dir, "trade-run");
  const swapFile = latestRunFile(dir, "swap-run");
  const trade = tradeFile.error
    ? { date: tradeFile.date ?? null, readError: tradeFile.error }
    : parseTradeRun(tradeFile.data, tradeFile.date);
  const swap = swapFile.error
    ? { date: swapFile.date ?? null, readError: swapFile.error }
    : parseSwapRun(swapFile.data, swapFile.date);
  if (trade.error) trade.readError = trade.error;
  if (swap.error && !swap.status) swap.readError = swap.error;

  const latestDate = [trade.date, swap.date].filter(Boolean).sort().pop() ?? null;
  const daysSinceLatest = latestDate ? daysBetween(latestDate, today) : null;
  const stale = daysSinceLatest === null || daysSinceLatest >= 1;
  const tradeOk =
    !trade.readError &&
    trade.status === "completed" &&
    trade.tradesDone >= POLYESTER_TARGET_TRADES &&
    !trade.belowMinNotional;
  const swapOk =
    !swap.readError &&
    swap.status === "completed" &&
    swap.swapsDone >= POLYESTER_TARGET_SWAPS &&
    !swap.belowMinNotional;
  return {
    today,
    latestDate,
    daysSinceLatest,
    stale,
    trade,
    swap,
    tradeOk,
    swapOk,
    // OK = run hari ini ada dan trade + swap tuntas sesuai target/minimum.
    ok: !stale && tradeOk && swapOk,
  };
}

function fmtUsdt(n) {
  return n === null || n === undefined ? "?" : n.toFixed(2);
}

export function formatPolyesterStatus(s) {
  const lines = ["Polyester — trade + swap harian testnet (paper funds)"];
  const t = s.trade;
  if (t.readError) {
    lines.push(`  trade: tidak terbaca (${t.readError})`);
  } else {
    lines.push(
      `  trade ${t.date}: ${t.tradesDone}/${POLYESTER_TARGET_TRADES} trade (${t.roundTrips} round-trip), status ${t.status ?? "?"}` +
        `, fee total ${fmtUsdt(t.totalFeesUsdt)} USDT` +
        (t.avgNotionalUsdt !== null
          ? `, notional leg beli rata-rata ${fmtUsdt(t.avgNotionalUsdt)} USDT (min ${fmtUsdt(t.minNotionalUsdt)})`
          : "") +
        (t.belowMinNotional
          ? ` — DI BAWAH minimum ${POLYESTER_MIN_NOTIONAL_USDT} USDT/leg`
          : ""),
    );
  }
  const w = s.swap;
  if (w.readError) {
    lines.push(`  swap: tidak terbaca (${w.readError})`);
  } else {
    lines.push(
      `  swap ${w.date}: ${w.swapsDone}/${POLYESTER_TARGET_SWAPS} swap, status ${w.status ?? "?"}` +
        (w.minNotionalUsdt !== null
          ? `, notional leg USDT terkecil ${fmtUsdt(w.minNotionalUsdt)} USDT`
          : "") +
        (w.belowMinNotional
          ? ` — DI BAWAH minimum ${POLYESTER_MIN_NOTIONAL_USDT} USDT/leg`
          : "") +
        (w.error ? ` — error: ${w.error}` : ""),
    );
  }
  if (s.stale)
    lines.push(
      s.latestDate
        ? `  run terakhir ${s.latestDate} (${s.daysSinceLatest} hari lalu) — BASI, run harian hari ini belum tercatat`
        : "  belum ada run harian tercatat",
    );
  lines.push("  reward harian: klaim manual Edy di aplikasi (tidak terbaca modul)");
  return lines.join("\n");
}
