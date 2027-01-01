// Status Bullshot/Bullgem — misi testnet harian sampai snapshot (QUEST
// klik-Start + klaim XP, MINING maksimal, akun wallet EOA). Login situs
// terblokir sejak 23 Des 2026: pairing WalletConnect disetujui signer
// lokal tetapi situs tidak pernah mengakui sesi (guest "Not connected",
// dugaan IndexedDB origin gem.bullshot.io rusak), jadi quest/mining
// tidak jalan dan keadaan akun terakhir terverifikasi tetap 22 Des 2026
// (Level 3, 397/520 XP, 1.780 GEMS). Modul ini read-only tanpa jaringan:
// ia memparse baris catatan run harian cron di file memori harian dan
// melaporkan run terakhir, rentetan hari login terblokir, dan keadaan
// terverifikasi terakhir apa adanya — angka guest Level 1/0 XP TIDAK
// pernah dilaporkan sebagai keadaan akun. Baris turunan
// [event|...]/[fact|...] dilewati supaya satu run tidak terhitung dua
// kali. Modul tidak login, tidak deposit, dan tidak posting X.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const BULLSHOT_MEMORY_DIR = join(homedir(), "memory");
// Run harian ~08:49 WIB; catatan run terakhir >= 2 hari lalu = terlewat.
export const BULLSHOT_STALE_DAYS = 2;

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

// Angka ribuan format Indonesia ("1.780") maupun Inggris ("1,780").
function parseGrouped(text) {
  if (text == null) return null;
  const n = Number(String(text).replace(/[.,]/g, ""));
  return Number.isFinite(n) ? n : null;
}

// Parse satu baris catatan run harian Bullshot, mis.:
// "- Bullshot daily 31 Des 2026 (~08:49-08:57 WIB): login masih
//   terblokir. ... keadaan akun terakhir terverifikasi tetap 22 Des
//   Level 3, 397/520 XP, 1.780 GEMS. Retry run harian berikutnya."
// "- Bullshot/Bullgem 1 Jan 2027 08:49 WIB: 2x login WalletConnect
//   lokal ... situs tetap guest Not connected (Level 1, 0/100 XP,
//   GEMS 0.0); quest/mining/achievements tidak jalan, ..."
// Varian Inggris lama: "BLOCKED at login ... last verified account
// state remains 22 Dec Level 3, 397/520 XP, 1,780 GEMS".
// Mengembalikan null untuk baris bukan catatan run.
export function parseBullshotRunLine(date, line) {
  if (typeof line !== "string") return null;
  const text = line.trim();
  if (!text.startsWith("- Bullshot")) return null;

  const loginBlocked =
    /terblokir|BLOCKED at login|login masih|guest|Not connected/i.test(text) &&
    !/login berhasil|login sukses|sudah login/i.test(text);
  // Keadaan terverifikasi terakhir hanya diambil dari frasa eksplisitnya,
  // supaya angka guest (Level 1, 0/100 XP) tidak tercampur.
  const verified = text.match(
    /(?:terakhir terverifikasi tetap|last verified account state remains)[^0-9]*(\d{1,2}) (?:Des|Dec)[^0-9]*Level (\d+), ([\d.,]+)\/([\d.,]+) XP, ([\d.,]+) GEMS/i,
  );
  const pairings = text.match(/session_approved x(\d+)/i);
  return {
    date,
    loginBlocked,
    pairingsApproved: pairings ? Number(pairings[1]) : null,
    sessionRequestSeen:
      /0 session_request|tidak ada session_request|no session_request/i.test(text)
        ? false
        : /session_request/i.test(text)
          ? true
          : null,
    missionsDone: !/tidak ada quest|quest\/mining[^.]*tidak (?:jalan|done)|no quest\/mining|quest\/mining\/achievements tidak/i.test(text),
    verified: verified
      ? {
          dayOfMonth: Number(verified[1]),
          level: Number(verified[2]),
          xp: parseGrouped(verified[3]),
          xpTarget: parseGrouped(verified[4]),
          gems: parseGrouped(verified[5]),
        }
      : null,
    snapshotAnnounced:
      /snapshot[^.\n]*(diumumkan|announced)/i.test(text) &&
      !/belum|not|no snapshot/i.test(text),
  };
}

export function bullshotStatus(dir = BULLSHOT_MEMORY_DIR, now = new Date()) {
  let files;
  try {
    files = readdirSync(dir)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
      .sort();
  } catch (e) {
    return {
      latest: null,
      readError: e.code === "ENOENT" ? "direktori memori tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  const runs = [];
  for (const file of files) {
    const date = file.slice(0, 10);
    let text;
    try {
      text = readFileSync(join(dir, file), "utf8");
    } catch {
      continue;
    }
    for (const line of text.split("\n")) {
      const run = parseBullshotRunLine(date, line);
      if (run) runs.push(run);
    }
  }
  if (!runs.length)
    return { latest: null, readError: "catatan run harian Bullshot tidak ditemukan", ok: false };
  runs.sort((a, b) => a.date.localeCompare(b.date));
  const latestRun = runs[runs.length - 1];
  // Rentetan hari terblokir di ujung: hitung mundur selama run terblokir.
  let blockedStreak = 0;
  for (let i = runs.length - 1; i >= 0 && runs[i].loginBlocked; i--) blockedStreak++;
  // Keadaan terverifikasi terakhir dari run mana pun yang mencatatnya.
  const verified = [...runs].reverse().find((r) => r.verified)?.verified ?? null;
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(latestRun.date, today);
  const latest = {
    latest: latestRun,
    runs: runs.length,
    blockedStreak,
    verified,
    today,
    daysSinceLatest,
    stale: daysSinceLatest === null || daysSinceLatest >= BULLSHOT_STALE_DAYS,
  };
  return { latest, readError: null, ok: !latest.stale };
}

export function formatBullshotStatus(s) {
  const lines = [
    "Bullshot/Bullgem — misi testnet harian sampai snapshot (catatan run harian, tanpa jaringan)",
  ];
  if (!s.latest) {
    lines.push(`  catatan run: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const r = l.latest;
  lines.push(
    `  run terakhir: ${r.date} (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})` +
      `, login ${r.loginBlocked ? "TERBLOKIR (situs guest Not connected)" : "berhasil"}` +
      `${r.pairingsApproved !== null ? `, pairing WalletConnect disetujui x${r.pairingsApproved}` : ""}` +
      `${r.sessionRequestSeen === false ? ", 0 session_request" : ""}` +
      `, quest/mining ${r.missionsDone ? "jalan" : "tidak jalan"}`,
  );
  if (l.blockedStreak > 1)
    lines.push(
      `  login terblokir ${l.blockedStreak} run berturut-turut — dugaan IndexedDB origin gem.bullshot.io rusak; retry harian saja, tanpa workaround`,
    );
  if (l.verified)
    lines.push(
      `  keadaan akun terakhir terverifikasi (22 Des 2026): Level ${l.verified.level}, ${l.verified.xp}/${l.verified.xpTarget} XP, ${l.verified.gems.toLocaleString("id-ID")} GEMS — angka guest Level 1/0 XP bukan keadaan akun`,
    );
  if (r.snapshotAnnounced)
    lines.push("  SNAPSHOT DIUMUMKAN — hentikan rutinitas harian, laporkan ke Edy");
  return lines.join("\n");
}
