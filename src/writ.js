// Status Writ.fi testnet — opsi BTC di GIWA Sepolia (chain 91342).
// Rutinitas harian menulis maks 6 posisi/hari (0,001 BTC, strike OTM)
// dan mencatatnya idempoten per tanggal WIB di ~/workspace/writ/state.json.
// Poin WP/rank hanya terbaca lewat sesi SIWE terautentikasi, jadi modul
// ini read-only tanpa jaringan/private key: ia membaca state runner dan
// melaporkan posisi hari terakhir apa adanya. Quest sosial X 02–11
// (800 WP) adalah langkah Edy sendiri; modul tidak posting ke X dan
// tidak menulis opsi.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const WRIT_STATE = join(homedir(), "workspace", "writ", "state.json");
export const WRIT_DAILY_TARGET = 6;
// Run harian otomatis; posisi terakhir >= 2 hari lalu = run terlewat.
export const WRIT_STALE_DAYS = 2;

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

// Ringkas satu hari posisi: jumlah, put/call, strike unik, total premi
// (premium uint128 skala 1e6 test USDC), dan expiry terdekat.
// Posisi pertama 28 Des 2026 tidak punya field isPut (put pertama);
// ketiadaan isPut diperlakukan sebagai put, sesuai catatan run itu.
export function summarizeWritDay(date, day) {
  const positions = Array.isArray(day?.positions) ? day.positions : [];
  const puts = positions.filter((p) => p.isPut !== false).length;
  const calls = positions.length - puts;
  const strikes = [...new Set(positions.map((p) => p.strike).filter(Number.isFinite))].sort(
    (a, b) => a - b,
  );
  const premiumUsdc =
    positions.reduce((sum, p) => sum + (Number(p.premium) || 0), 0) / 1e6;
  const expiries = positions.map((p) => p.expiry).filter(Number.isFinite);
  return {
    date,
    count: positions.length,
    target: WRIT_DAILY_TARGET,
    complete: positions.length >= WRIT_DAILY_TARGET,
    puts,
    calls,
    strikes,
    premiumUsdc,
    nearestExpiry: expiries.length ? Math.min(...expiries) : null,
  };
}

export function parseWritState(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const days = data?.days;
  if (!days || typeof days !== "object") return null;
  const summaries = Object.keys(days)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
    .map((d) => summarizeWritDay(d, days[d]));
  if (!summaries.length) return null;
  return {
    days: summaries,
    latest: summaries[summaries.length - 1],
    totalPositions: summaries.reduce((sum, d) => sum + d.count, 0),
  };
}

export function writStatus(path = WRIT_STATE, now = new Date()) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    return {
      latest: null,
      readError:
        e.code === "ENOENT"
          ? "state runner Writ.fi tidak ada"
          : (e.message ?? String(e)),
      ok: false,
    };
  }
  const parsed = parseWritState(text);
  if (!parsed)
    return { latest: null, readError: "state runner Writ.fi tidak valid/kosong", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(parsed.latest.date, today);
  const latest = {
    ...parsed,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= WRIT_STALE_DAYS,
  };
  return { latest, readError: null, ok: !latest.stale && latest.latest.complete };
}

export function formatWritStatus(s) {
  const lines = [
    "Writ.fi testnet — opsi BTC GIWA Sepolia (state runner, tanpa jaringan)",
  ];
  if (!s.latest) {
    lines.push(`  state runner: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const r = l.latest;
  lines.push(
    `  run terakhir: ${r.date}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `, posisi ${r.count}/${r.target}${r.complete ? " (lengkap)" : " (belum lengkap)"}` +
      ` (${r.puts} put + ${r.calls} call), total ${l.totalPositions} posisi/${l.days.length} hari tercatat`,
  );
  lines.push(
    `  strike ${r.strikes.length ? r.strikes.map((k) => k.toLocaleString("id-ID")).join(", ") : "?"}` +
      `, total premi ${r.premiumUsdc.toLocaleString("id-ID", { minimumFractionDigits: 6, maximumFractionDigits: 6 })} test USDC` +
      `${r.nearestExpiry ? `, expiry terdekat ${new Date(r.nearestExpiry * 1000).toISOString().slice(0, 10)}` : ""}` +
      ` — quest sosial X 02–11 (800 WP) langkah Edy; poin WP live butuh sesi SIWE`,
  );
  return lines.join("\n");
}
