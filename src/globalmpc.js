// Status GlobalMPC — mining/quest harian otomatis penuh sejak 14 Des 2026
// (signing lokal EOA testnet, relayer bayar gas opBNB; dig/settle/refine/
// check-in/Daily Word/klaim quest). Run harian ~08:49 WIB menulis
// ~/workspace/globalmpc/run-YYYY-MM-DD.md. Sejak 15 Des 2026 server menjawab
// HTTP 429 "Vercel Security Checkpoint" terhadap IP/VM ini — 429 adalah hard
// stop (tanpa retry/jalur alternatif, keputusan Edy 19 Des: "Biarkan dulu,
// tunggu checkpoint lepas", cek harian saja). Modul ini read-only dan TIDAK
// menyentuh jaringan: ia membaca run log, menghitung hari terblokir 429
// berturut-turut, dan melaporkan state terverifikasi terakhir apa adanya
// (14 Des 2026: quest 17/22, energy/Crew 131, mined 20/20, credit 0) —
// bukan mengarang angka live. $MPC belum terbit (cek 19 Des 2026).

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const GLOBALMPC_DIR = join(homedir(), "workspace", "globalmpc");
// Run harian ~08:49 WIB; run log terakhir >= 2 hari lalu = run terlewat.
export const GLOBALMPC_STALE_DAYS = 2;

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

// Parse satu run log. blocked429 = server menjawab 429 checkpoint pada run
// itu; verified = state terverifikasi API yang tercatat di log itu (quest
// done/total + energy/Crew), null bila log tidak memuatnya.
export function parseGlobalMpcRun(date, text) {
  if (typeof text !== "string" || !text.trim()) return null;
  const blocked429 = /HTTP 429|Vercel Security Checkpoint/.test(text);
  let verified = null;
  const q = text.match(/quest (?:done )?(\d+)\/(\d+)/);
  const e = text.match(/energy\/Crew (\d+)/);
  if (q && e) {
    verified = {
      questDone: Number(q[1]),
      questTotal: Number(q[2]),
      crew: Number(e[1]),
    };
  }
  return { date, blocked429, verified };
}

// Gabungkan daftar run (terurut tanggal): run terakhir, rentetan hari
// terblokir 429 berturut-turut di ujung, dan state terverifikasi terakhir
// beserta tanggalnya. Rentetan putus bila ada tanggal yang hilang.
export function summarizeGlobalMpcRuns(runs) {
  if (!Array.isArray(runs) || !runs.length) return null;
  const sorted = [...runs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  let blockedStreak = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (!sorted[i].blocked429) break;
    if (i < sorted.length - 1 && daysBetween(sorted[i].date, sorted[i + 1].date) !== 1)
      break;
    blockedStreak += 1;
  }
  let lastVerified = null;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].verified) {
      lastVerified = { date: sorted[i].date, ...sorted[i].verified };
      break;
    }
  }
  return { runs: sorted, latest, blockedStreak, lastVerified };
}

export function globalmpcStatus(dir = GLOBALMPC_DIR, now = new Date()) {
  let files;
  try {
    files = readdirSync(dir).filter((f) => /^run-\d{4}-\d{2}-\d{2}\.md$/.test(f));
  } catch (e) {
    return {
      latest: null,
      readError: e.code === "ENOENT" ? "direktori globalmpc tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  if (!files.length)
    return { latest: null, readError: "tidak ada run-YYYY-MM-DD.md", ok: false };
  const runs = [];
  for (const f of files.sort()) {
    try {
      const run = parseGlobalMpcRun(f.slice(4, 14), readFileSync(join(dir, f), "utf8"));
      if (run) runs.push(run);
    } catch {
      // File yang tidak terbaca dilewati; run lain tetap dilaporkan.
    }
  }
  const summary = summarizeGlobalMpcRuns(runs);
  if (!summary)
    return { latest: null, readError: "run log kosong/tidak dikenal", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.latest.date, today);
  const latest = {
    ...summary,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= GLOBALMPC_STALE_DAYS,
  };
  return {
    latest,
    readError: null,
    // OK = run log segar dan run terakhir tidak terblokir 429. Terblokir
    // dilaporkan apa adanya (bukan error modul), tapi bukan status sehat.
    ok: !latest.stale && !latest.latest.blocked429,
  };
}

export function formatGlobalMpcStatus(s) {
  const lines = ["GlobalMPC — mining/quest harian otomatis (relayer opBNB)"];
  if (!s.latest) {
    lines.push(`  run log: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  lines.push(
    `  run terakhir: ${l.latest.date}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `, total ${l.runs.length} run tercatat`,
  );
  if (l.latest.blocked429) {
    lines.push(
      `  TERBLOKIR: HTTP 429 Vercel Security Checkpoint ${l.blockedStreak} hari berturut-turut — cek harian saja, tanpa workaround (keputusan Edy 19 Des)`,
    );
  } else {
    lines.push("  run terakhir tidak terblokir 429");
  }
  if (l.lastVerified) {
    const v = l.lastVerified;
    lines.push(
      `  state terverifikasi terakhir (${v.date}): quest ${v.questDone}/${v.questTotal}, energy/Crew ${v.crew} — live tidak terbaca selama checkpoint`,
    );
  }
  return lines.join("\n");
}
