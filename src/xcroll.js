// Status Xcroll — poin/misi/check-in dari catatan run harian di file
// memori (tanpa jaringan; poin live hanya terbaca lewat sesi browser
// halaman quest, sesi API httpOnly tidak bisa dipakai dari luar).
// Rutinitas harian otomatis sampai snapshot (Edy 23 Des 2026):
// check-in web + misi sosial klik-link, onchain daily check-in +60P
// dan vote poll +40P hanya gas BNB (value 0, maks 0,0003 BNB/hari).
// Terblokir yang dilaporkan apa adanya: reply X harian + Telegram
// adalah langkah Edy, misi app hanya di app mobile, dan dialog
// wallet ekstensi bisa menghentikan leg onchain. Tanggal akhir season
// belum pasti (halaman: 4 Jan 2027; API: season 2 berakhir 17 Jan
// 2027) — modul tidak menebak salah satunya. Baris turunan
// [event|...]/[fact|...] dilewati supaya satu run tidak terhitung
// dua kali.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const XCROLL_MEMORY_DIR = join(homedir(), "memory");
// Run harian; catatan terakhir >= 2 hari lalu = cron terlewat.
export const XCROLL_STALE_DAYS = 2;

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

// Parse satu baris catatan run Xcroll, mis.:
// "- Xcroll harian 24 Des 2026 (cron 08:49 WIB): ... poin 460P -> 480P
//   (+20), misi 3/13 -> 5/13. Selesai run ini: check-in web Day 2/14
//   (+10P), ... Terblokir: Reply today's post +20P (...), Telegram
//   daily message +10P (...), app 0/4 (...), onchain daily check-in
//   +60P & vote poll +40P (...): dialog "No wallet found ...". ..."
// Poin/misi yang dipakai adalah nilai SESUDAH panah (akhir run).
// Null untuk baris bukan run harian.
export function parseXcrollRunLine(date, line) {
  if (typeof line !== "string") return null;
  const text = line.trim();
  if (!text.startsWith("- Xcroll harian")) return null;

  const points = text.match(/poin (\d+)P\s*->\s*(\d+)P/) ??
    text.match(/poin (\d+)P/);
  const missions = text.match(/misi (\d+)\/(\d+)\s*->\s*(\d+)\/(\d+)/) ??
    text.match(/misi (\d+)\/(\d+)/);
  const checkIn = text.match(/check-in web Day (\d+)\/(\d+)/);
  const run = {
    date,
    points: points ? Number(points[points.length - 1]) : null,
    missionsDone: missions
      ? Number(missions.length === 5 ? missions[3] : missions[1])
      : null,
    missionsTotal: missions
      ? Number(missions.length === 5 ? missions[4] : missions[2])
      : null,
    checkInDay: checkIn ? Number(checkIn[1]) : null,
    checkInTotal: checkIn ? Number(checkIn[2]) : null,
    replyBlocked: /Reply today's post[^.]*perlu reply Edy/.test(text),
    telegramBlocked: /Telegram daily message.{0,200}langkah Edy/.test(text),
    appBlocked: /app \d+\/\d+ \([^)]*hanya app\)/.test(text),
    onchainBlocked: /No wallet found/.test(text),
    snapshotAnnounced: /snapshot diumumkan/i.test(text),
  };
  if (run.points === null && run.missionsDone === null) return null;
  return run;
}

// Gabungkan run terurut tanggal: run terakhir + selisih poin dari run
// sebelumnya (null bila poin salah satu run tidak tercatat).
export function summarizeXcrollRuns(runs) {
  if (!Array.isArray(runs) || !runs.length) return null;
  const sorted = [...runs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const prev = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  return {
    runs: sorted,
    latest,
    pointsDelta:
      prev && latest.points !== null && prev.points !== null
        ? latest.points - prev.points
        : null,
  };
}

export function xcrollStatus(dir = XCROLL_MEMORY_DIR, now = new Date()) {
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
      continue;
    }
    for (const line of text.split("\n")) {
      const run = parseXcrollRunLine(f.slice(0, 10), line);
      if (run) runs.push(run);
    }
  }
  const summary = summarizeXcrollRuns(runs);
  if (!summary)
    return { latest: null, readError: "belum ada catatan run Xcroll", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.latest.date, today);
  const latest = {
    ...summary,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= XCROLL_STALE_DAYS,
  };
  return { latest, readError: null, ok: !latest.stale };
}

export function formatXcrollStatus(s) {
  const lines = ["Xcroll — poin/misi/check-in (run harian otomatis sampai snapshot)"];
  if (!s.latest) {
    lines.push(`  catatan run: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const r = l.latest;
  lines.push(
    `  run terakhir: ${r.date}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `, total ${l.runs.length} run tercatat`,
  );
  lines.push(
    `  poin ${r.points !== null ? `${r.points}P` : "?"}` +
      `${l.pointsDelta !== null ? ` (${l.pointsDelta >= 0 ? "+" : ""}${l.pointsDelta} dari run sebelumnya)` : ""}` +
      `, misi ${r.missionsDone ?? "?"}/${r.missionsTotal ?? "?"}` +
      `, check-in web ${r.checkInDay !== null ? `Day ${r.checkInDay}/${r.checkInTotal}` : "tidak tercatat"}`,
  );
  const blocked = [];
  if (r.replyBlocked) blocked.push("reply X harian (langkah Edy)");
  if (r.telegramBlocked) blocked.push("Telegram daily message (langkah Edy)");
  if (r.appBlocked) blocked.push("misi app (hanya app mobile)");
  if (r.onchainBlocked)
    blocked.push("onchain check-in +60P & vote poll +40P (dialog wallet ekstensi)");
  lines.push(
    blocked.length
      ? `  terblokir run terakhir: ${blocked.join("; ")}`
      : "  terblokir run terakhir: tidak ada yang tercatat",
  );
  lines.push(
    r.snapshotAnnounced
      ? "  SNAPSHOT DIUMUMKAN — hentikan rutinitas harian, laporkan ke Edy"
      : "  snapshot: belum diumumkan; akhir season belum pasti (halaman 4 Jan 2027 vs API 17 Jan 2027)",
  );
  return lines.join("\n");
}
