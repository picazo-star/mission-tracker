// Status Crytex — bonus gratis + staking CTX, rutinitas otomatis 6 jam
// (cron crytex-6h-auto: klaim profit stake, spin Mystery Box gratis,
// stake ulang hanya bila CTX bebas >= 1.000, withdraw hanya bila USD bebas
// >= 10 via BEP20; tanpa deposit/fee). Saldo hanya terbaca lewat sesi
// browser terautentikasi, jadi modul ini read-only tanpa jaringan: ia
// memparse baris run 6 jam dari file memori harian dan melaporkan saldo
// terakhir apa adanya — bonus/CTX internal, belum bisa ditarik menurut
// docs resmi Crytex, jadi tidak pernah dilaporkan sebagai uang tunai.
// Baris turunan [event|...]/[fact|...] dilewati supaya satu run tidak
// terhitung dua kali.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const CRYTEX_MEMORY_DIR = join(homedir(), "memory");
// Run tiap 6 jam; catatan run terakhir >= 2 hari lalu = cron terlewat.
export const CRYTEX_STALE_DAYS = 2;
// Ambang rutinitas: stake ulang minimum 1.000 CTX, withdraw minimum 10 USD.
export const CRYTEX_RESTAKE_MIN_CTX = 1000;
export const CRYTEX_WITHDRAW_MIN_USD = 10;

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

// Angka format Indonesia: "4.463" -> 4463, "15,19" -> 15.19, "2,28" -> 2.28.
function parseIdDecimal(text) {
  if (text == null) return null;
  const n = Number(String(text).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Parse satu baris run 6 jam Crytex dari file memori harian, mis.:
// "- Crytex run 6 jam 21 Des ~16:27–16:29 WIB (cron crytex-6h-auto): klaim
//   stake 15,19 CTX berhasil, 2 spin gratis Mystery Box menang 7,00 CTX +
//   $0,08. ... Saldo akhir: USD bebas $2,28, CTX bebas 22,95, staking
//   4.463 CTX, total claimed 15,19 CTX. ..."
// Mengembalikan null untuk baris yang bukan catatan run.
export function parseCrytexRunLine(date, line) {
  if (typeof line !== "string") return null;
  const text = line.trim();
  if (!text.startsWith("- Crytex run")) return null;

  const num = (re) => parseIdDecimal(text.match(re)?.[1]);
  const run = {
    date,
    claimedCtx: num(/klaim stake ([\d.]+(?:,\d+)?) CTX/),
    boxCtx: num(/menang ([\d.]+(?:,\d+)?) CTX/),
    boxUsd: num(/menang [\d.,]+ CTX \+ \$([\d.]+(?:,\d+)?)/),
    freeUsd: num(/USD bebas \$([\d.]+(?:,\d+)?)/),
    freeCtx: num(/CTX bebas ([\d.]+(?:,\d+)?)/),
    stakedCtx: num(/staking ([\d.]+(?:,\d+)?) CTX/),
    totalClaimedCtx: num(/total claimed ([\d.]+(?:,\d+)?) CTX/),
  };
  if (run.stakedCtx === null && run.freeUsd === null) return null;
  return run;
}

// Gabungkan daftar run (terurut tanggal, beberapa run per hari dipertahankan):
// run terakhir + total klaim/box dari run-run yang tercatat.
export function summarizeCrytexRuns(runs) {
  if (!Array.isArray(runs) || !runs.length) return null;
  const sorted = [...runs].sort((a, b) => a.date.localeCompare(b.date));
  const sum = (key) =>
    sorted.reduce((acc, r) => acc + (typeof r[key] === "number" ? r[key] : 0), 0);
  return {
    runs: sorted,
    latest: sorted[sorted.length - 1],
    recordedClaimedCtx: sum("claimedCtx"),
    recordedBoxCtx: sum("boxCtx"),
    recordedBoxUsd: sum("boxUsd"),
  };
}

export function crytexStatus(dir = CRYTEX_MEMORY_DIR, now = new Date()) {
  let files;
  try {
    files = readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f));
  } catch (e) {
    return {
      latest: null,
      readError:
        e.code === "ENOENT" ? "direktori memori harian tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  const runs = [];
  for (const f of files.sort()) {
    let text;
    try {
      text = readFileSync(join(dir, f), "utf8");
    } catch {
      continue; // File yang tidak terbaca dilewati; hari lain tetap dilaporkan.
    }
    for (const line of text.split("\n")) {
      const run = parseCrytexRunLine(f.slice(0, 10), line);
      if (run) runs.push(run);
    }
  }
  const summary = summarizeCrytexRuns(runs);
  if (!summary)
    return { latest: null, readError: "belum ada catatan run Crytex", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.latest.date, today);
  const latest = {
    ...summary,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= CRYTEX_STALE_DAYS,
    restakeReady:
      summary.latest.freeCtx !== null &&
      summary.latest.freeCtx >= CRYTEX_RESTAKE_MIN_CTX,
    withdrawReady:
      summary.latest.freeUsd !== null &&
      summary.latest.freeUsd >= CRYTEX_WITHDRAW_MIN_USD,
  };
  return { latest, readError: null, ok: !latest.stale };
}

function fmt(n, digits = 2) {
  return n === null
    ? "?"
    : n.toLocaleString("id-ID", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
}

export function formatCrytexStatus(s) {
  const lines = ["Crytex — bonus gratis + staking CTX (rutinitas 6 jam, tanpa deposit)"];
  if (!s.latest) {
    lines.push(`  catatan run: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const r = l.latest;
  lines.push(
    `  run terakhir: ${r.date}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, cron 6 jam terlewat?" : ""})`}` +
      `, total ${l.runs.length} run tercatat`,
  );
  lines.push(
    `  saldo terakhir: USD bebas $${fmt(r.freeUsd)}, CTX bebas ${fmt(r.freeCtx)}, ` +
      `staking ${fmt(r.stakedCtx, 0)} CTX` +
      `${r.totalClaimedCtx !== null ? `, total claimed ${fmt(r.totalClaimedCtx)} CTX` : ""}`,
  );
  if (r.claimedCtx !== null || r.boxCtx !== null)
    lines.push(
      `  run terakhir: klaim stake ${fmt(r.claimedCtx)} CTX, Mystery Box ` +
        `${fmt(r.boxCtx)} CTX${r.boxUsd !== null ? ` + $${fmt(r.boxUsd)}` : ""}`,
    );
  lines.push(
    `  ambang: stake ulang ${l.restakeReady ? "SIAP (>= 1.000 CTX bebas)" : "belum (butuh >= 1.000 CTX bebas)"}, ` +
      `withdraw ${l.withdrawReady ? "SIAP (>= $10 bebas)" : "belum (butuh >= $10 bebas)"}` +
      ` — bonus/CTX internal, belum bisa ditarik menurut docs resmi`,
  );
  return lines.join("\n");
}
