// Status Seasons — streak check-in Holiday + saldo $SEAS dari catatan
// run harian di file memori (tanpa jaringan; check-in/klaim live hanya
// lewat sesi browser dan klaim butuh tanda tangan wallet Solana Edy,
// jadi modul ini tidak pernah mengklaim apa pun). Holiday check-in
// berjalan sampai 2 Jan 2027 dengan double rewards 25 Des 2026–
// 2 Jan 2027. Klaim $SEAS tercatat on hold (wallet under review tim
// Seasons, 24 Des 2026) — dilaporkan apa adanya, bukan dianggap
// bisa diklaim otomatis. Check-in yang gagal Turnstile dan menunggu
// check-in manual Edy juga ditandai, bukan disembunyikan. Baris
// turunan [event|...]/[fact|...] dilewati supaya satu run tidak
// terhitung dua kali — kecuali baris [event] check-in manual Edy
// yang secara eksplisit menimpa (supersedes) baris gagal di tanggal
// yang sama; untuk tanggal yang sama, baris terakhir yang menang.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const SEASONS_MEMORY_DIR = join(homedir(), "memory");
// Check-in harian; catatan terakhir >= 2 hari lalu = cron terlewat.
export const SEASONS_STALE_DAYS = 2;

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

// Parse satu baris catatan run Seasons, mis.:
// "- Seasons check-in 23 Des 2026 BERHASIL: streak 7 hari, reward
//   hari ini +12 $SEAS, total terkumpul 18 $SEAS (tidak diklaim;
//   claims on hold), tidak ada pengumuman snapshot/akhir musim."
// "- Seasons check-in 24 Des 2026 BELUM tercatat: ... gagal
//   Cloudflare Turnstile ...; streak tetap 7 hari, Christmas Eve
//   bonus +2 $SEAS belum diterima, total 18 $SEAS ready to claim
//   (tidak diklaim). ... Edy perlu check-in manual ..."
// Bonus "belum diterima" BUKAN reward hari ini. Null untuk baris
// bukan run Seasons.
export function parseSeasonsRunLine(date, line) {
  if (typeof line !== "string") return null;
  const text = line.trim();
  // Check-in manual Edy yang menimpa run gagal di tanggal yang sama,
  // mis.: "- [event|high] On 24 Dec 2026 evening Edy manually
  // completed the Seasons check-in ... total earned 20 $SEAS with
  // 19 $SEAS claimable but on hold because his wallet is under
  // review by the Seasons team ..."
  if (/^- \[event\|[^\]]*\].*manually completed the Seasons check-in/.test(text)) {
    const totalM = text.match(/total earned (\d+(?:[.,]\d+)?) \$SEAS/);
    const claimM = text.match(/(\d+(?:[.,]\d+)?) \$SEAS claimable/);
    if (!totalM && !claimM) return null;
    return {
      date,
      streak: null,
      todayReward: null,
      pendingBonus: null,
      totalSeas: totalM ? Number(totalM[1].replace(",", ".")) : null,
      claimableSeas: claimM ? Number(claimM[1].replace(",", ".")) : null,
      checkInOk: true,
      checkInFailed: false,
      manualNeeded: false,
      manualDone: true,
      onHold: /on hold/.test(text),
      underReview: /under review/.test(text),
      snapshotAnnounced: false,
    };
  }
  if (!text.startsWith("- Seasons")) return null;

  const streak = text.match(/streak (?:tetap )?(\d+) hari/);
  const pendingBonus = text.match(/bonus \+(\d+(?:[.,]\d+)?) \$SEAS belum diterima/);
  const todayReward =
    text.match(/\+(\d+(?:[.,]\d+)?) \$SEAS hari ini/) ??
    text.match(/reward hari ini \+(\d+(?:[.,]\d+)?) \$SEAS/);
  const total =
    text.match(/total (?:terkumpul )?(\d+(?:[.,]\d+)?) \$SEAS/) ??
    text.match(/total earned (\d+(?:[.,]\d+)?) \$SEAS/);
  const claimable =
    text.match(/(\d+(?:[.,]\d+)?) \$SEAS (?:ready to claim|claimable)/) ??
    text.match(/klaim dialog (\d+(?:[.,]\d+)?) \$SEAS waiting/) ??
    text.match(/\((\d+(?:[.,]\d+)?) waiting/);
  const num = (m) => (m ? Number(m[1].replace(",", ".")) : null);
  const run = {
    date,
    streak: streak ? Number(streak[1]) : null,
    todayReward: num(todayReward),
    pendingBonus: num(pendingBonus),
    totalSeas: num(total),
    claimableSeas: num(claimable),
    checkInOk: /check-in[^.]*\b(?:BERHASIL|berhasil)\b/.test(text) &&
      !/BELUM tercatat/.test(text),
    checkInFailed: /BELUM tercatat|gagal[^.]*Turnstile/.test(text),
    manualNeeded: /perlu check-in manual|check-in manual di browser/.test(text),
    manualDone: false,
    onHold: /on hold/.test(text),
    underReview: /under review|wallet[^.]*review/.test(text),
    snapshotAnnounced:
      /snapshot diumumkan/i.test(text) &&
      !/tidak ada pengumuman snapshot/i.test(text),
  };
  if (run.streak === null && run.totalSeas === null) return null;
  return run;
}

// Gabungkan run terurut tanggal: run terakhir + selisih total $SEAS
// dari run sebelumnya (null bila total salah satu run tidak tercatat).
export function summarizeSeasonsRuns(runs) {
  if (!Array.isArray(runs) || !runs.length) return null;
  // Tanggal yang sama: baris terakhir menang (check-in manual
  // menimpa baris gagal Turnstile di hari yang sama).
  const byDate = new Map();
  for (const r of runs) byDate.set(r.date, r);
  const sorted = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const latest = { ...sorted[sorted.length - 1] };
  sorted[sorted.length - 1] = latest;
  const prevForStreak = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  if (latest.streak === null && prevForStreak?.streak !== null)
    latest.streak = prevForStreak?.streak ?? null;
  const prev = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  return {
    runs: sorted,
    latest,
    totalDelta:
      prev && latest.totalSeas !== null && prev.totalSeas !== null
        ? latest.totalSeas - prev.totalSeas
        : null,
  };
}

export function seasonsStatus(dir = SEASONS_MEMORY_DIR, now = new Date()) {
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
      const run = parseSeasonsRunLine(f.slice(0, 10), line);
      if (run) runs.push(run);
    }
  }
  const summary = summarizeSeasonsRuns(runs);
  if (!summary)
    return { latest: null, readError: "belum ada catatan run Seasons", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.latest.date, today);
  const latest = {
    ...summary,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= SEASONS_STALE_DAYS,
  };
  return {
    latest,
    readError: null,
    ok: !latest.stale && !latest.latest.checkInFailed,
  };
}

export function formatSeasonsStatus(s) {
  const lines = ["Seasons — streak check-in Holiday + $SEAS (klaim butuh tanda tangan Edy)"];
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
    `  check-in: ${r.checkInFailed ? "BELUM tercatat (gagal Turnstile)" : r.checkInOk ? "berhasil" : "tidak tercatat"}` +
      `${r.manualNeeded ? " — Edy perlu check-in manual" : ""}${r.manualDone ? " (manual oleh Edy)" : ""}` +
      `, streak ${r.streak !== null ? `${r.streak} hari` : "?"}` +
      `${r.todayReward !== null ? `, reward hari ini +${r.todayReward} $SEAS` : ""}` +
      `${r.pendingBonus !== null ? `, bonus +${r.pendingBonus} $SEAS belum diterima` : ""}`,
  );
  lines.push(
    `  total ${r.totalSeas !== null ? `${r.totalSeas} $SEAS` : "?"}` +
      `${l.totalDelta !== null ? ` (${l.totalDelta >= 0 ? "+" : ""}${l.totalDelta} dari run sebelumnya)` : ""}` +
      `${r.claimableSeas !== null ? `, claimable/waiting ${r.claimableSeas} $SEAS` : ""}` +
      `${r.onHold ? " — klaim ON HOLD" : ""}` +
      `${r.underReview ? " (wallet under review tim Seasons)" : ""}`,
  );
  lines.push(
    r.snapshotAnnounced
      ? "  SNAPSHOT DIUMUMKAN — hentikan check-in harian, laporkan ke Edy"
      : "  snapshot: belum diumumkan; Holiday check-in s.d. 2 Jan 2027, double rewards 25 Des 2026–2 Jan 2027",
  );
  return lines.join("\n");
}
