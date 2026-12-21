// Status ZentraOne — quest harian otomatis (beta/simulasi Canton Network,
// XP jadi $ZNT di akhir season). Run harian ~07:05 WIB mengerjakan SEMUA
// quest Open (onchain + social klik-link-saja, tanpa aksi X) dan mencatat
// satu baris hasil ke ~/memory/YYYY-MM-DD.md. XP/rank hanya terbaca lewat
// sesi browser terautentikasi, jadi modul ini read-only tanpa jaringan: ia
// memparse baris run harian dari file memori harian dan melaporkan XP,
// peringkat, Quest Progress, dan XP yang didapat run terakhir apa adanya —
// bukan mengarang angka live. Baris turunan [event|...]/[fact|...] dilewati
// supaya satu run tidak terhitung dua kali.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const ZENTRAONE_MEMORY_DIR = join(homedir(), "memory");
// Run harian ~07:05 WIB; catatan run terakhir >= 2 hari lalu = run terlewat.
export const ZENTRAONE_STALE_DAYS = 2;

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

// Angka format Indonesia: "35.305" / "1.970" -> 35305 / 1970. Koma ribuan
// (varian Inggris "33,335") juga diterima.
function parseIdNumber(text) {
  if (text == null) return null;
  const n = Number(String(text).replace(/[.,]/g, ""));
  return Number.isFinite(n) ? n : null;
}

// Parse satu baris run harian ZentraOne dari file memori harian, mis.:
// "- ZentraOne 21 Des 07:06–07:22 WIB: 8/8 quest Open selesai (+1.970 XP) —
//   XP 33.335 → 35.305, peringkat #2398 → #1481, Quest Progress 23/23, ..."
// Varian lama: "... (+720 XP) — 26.945 XP, peringkat #2683 (dari 26.225 XP
// / #3068)" dan "... 28.395 → 30.365 XP, peringkat #2943 → #1955".
// Mengembalikan null untuk baris yang bukan catatan run (termasuk baris
// turunan [event|...]/[fact|...]/[preference|...]).
export function parseZentraOneRunLine(date, line) {
  if (typeof line !== "string") return null;
  const text = line.trim();
  if (!text.startsWith("- ZentraOne ")) return null;

  const gain = parseIdNumber(text.match(/\(\+([\d.,]+) XP\)/)?.[1]);

  // Total XP sesudah run: pola "XP A → B", "A → B XP", atau "menjadi B XP";
  // fallback: angka "N XP" terakhir yang bukan perolehan "(+N XP)".
  let xp = null;
  const arrowAfterXp = text.match(/XP ([\d.,]+) → ([\d.,]+)/);
  const arrowBeforeXp = text.match(/([\d.,]+) → ([\d.,]+) XP/);
  const became = text.match(/menjadi ([\d.,]+) XP/);
  if (arrowAfterXp) xp = parseIdNumber(arrowAfterXp[2]);
  else if (arrowBeforeXp) xp = parseIdNumber(arrowBeforeXp[2]);
  else if (became) xp = parseIdNumber(became[1]);
  else {
    const totals = [...text.matchAll(/(?<!\+)([\d.,]+) XP/g)];
    if (totals.length) xp = parseIdNumber(totals[totals.length - 1][1]);
  }
  if (xp === null) return null;

  // Peringkat sesudah run: "peringkat #A → #B" (ambil B), "peringkat #B",
  // atau varian Inggris "rank #B".
  let rank = null;
  const rankArrow = text.match(/peringkat #([\d.,]+) → #([\d.,]+)/);
  const rankPlain = text.match(/(?:peringkat|rank) #([\d.,]+)/);
  if (rankArrow) rank = parseIdNumber(rankArrow[2]);
  else if (rankPlain) rank = parseIdNumber(rankPlain[1]);

  const progress = text.match(/Quest Progress (\d+)\/(\d+)/);
  const openDone = text.match(/(\d+)\/(\d+) quest/);

  return {
    date,
    xp,
    xpGain: gain,
    rank,
    questDone: progress ? Number(progress[1]) : null,
    questTotal: progress ? Number(progress[2]) : null,
    openDone: openDone ? Number(openDone[1]) : null,
    openTotal: openDone ? Number(openDone[2]) : null,
  };
}

// Gabungkan daftar run (terurut tanggal): run terakhir + selisih XP terhadap
// run sebelumnya (cek silang terhadap xpGain yang tercatat).
export function summarizeZentraOneRuns(runs) {
  if (!Array.isArray(runs) || !runs.length) return null;
  const sorted = [...runs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  return {
    runs: sorted,
    latest,
    previous,
    xpDeltaVsPrevious: previous ? latest.xp - previous.xp : null,
  };
}

export function zentraoneStatus(dir = ZENTRAONE_MEMORY_DIR, now = new Date()) {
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
    // Satu run per hari: bila ada beberapa baris, yang terakhir yang berlaku
    // (mis. run pemulihan / quest susulan di hari yang sama).
    let dayRun = null;
    for (const line of text.split("\n")) {
      const run = parseZentraOneRunLine(f.slice(0, 10), line);
      if (run) dayRun = run;
    }
    if (dayRun) runs.push(dayRun);
  }
  const summary = summarizeZentraOneRuns(runs);
  if (!summary)
    return { latest: null, readError: "belum ada catatan run ZentraOne", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.latest.date, today);
  const latest = {
    ...summary,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= ZENTRAONE_STALE_DAYS,
    questComplete:
      summary.latest.questDone !== null &&
      summary.latest.questDone === summary.latest.questTotal,
  };
  return {
    latest,
    readError: null,
    // OK = catatan run segar. Quest Progress belum tuntas dilaporkan apa
    // adanya di format/alert, bukan menggagalkan modul.
    ok: !latest.stale,
  };
}

export function formatZentraOneStatus(s) {
  const lines = ["ZentraOne — quest harian otomatis (beta/simulasi, XP jadi $ZNT)"];
  if (!s.latest) {
    lines.push(`  catatan run: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const r = l.latest;
  lines.push(
    `  run terakhir: ${r.date}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `, total ${l.runs.length} hari tercatat`,
  );
  lines.push(
    `  XP: ${r.xp.toLocaleString("id-ID")}` +
      `${r.xpGain !== null ? ` (+${r.xpGain.toLocaleString("id-ID")} run terakhir)` : ""}` +
      `${r.rank !== null ? `, peringkat #${r.rank.toLocaleString("id-ID")}` : ""}` +
      `${r.questDone !== null ? `, Quest Progress ${r.questDone}/${r.questTotal}${l.questComplete ? " (tuntas)" : " (BELUM tuntas)"}` : ""}`,
  );
  if (r.openDone !== null)
    lines.push(`  quest Open run terakhir: ${r.openDone}/${r.openTotal} selesai`);
  if (l.previous)
    lines.push(
      `  run sebelumnya (${l.previous.date}): ${l.previous.xp.toLocaleString("id-ID")} XP` +
        `${l.previous.rank !== null ? `, peringkat #${l.previous.rank.toLocaleString("id-ID")}` : ""}` +
        ` — selisih XP ${l.xpDeltaVsPrevious >= 0 ? "+" : ""}${l.xpDeltaVsPrevious.toLocaleString("id-ID")}`,
    );
  return lines.join("\n");
}
