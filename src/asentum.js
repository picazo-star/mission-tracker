// Status Asentum testnet — XP/rank/streak/saldo ASE dari catatan run
// harian di file memori (tanpa jaringan; XP live hanya terbaca lewat
// sesi browser dashboard, saldo lewat SDK wallet native). Rutinitas:
// check-in + dig ASE Vegas harian (0,5 ASE/dig), faucet Telegram
// 5 ASE/jam adalah klik Edy, Wormhole City Practice butuh >= 5 ASE.
// Stake ASE mainnet berbayar dilewati (free-only). Baris turunan
// [event|...]/[fact|...] dilewati supaya satu run tidak terhitung dua kali.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const ASENTUM_MEMORY_DIR = join(homedir(), "memory");
// Run harian; catatan terakhir >= 2 hari lalu = cron terlewat.
export const ASENTUM_STALE_DAYS = 2;
// Wormhole City Practice membuka pada saldo >= 5 ASE.
export const ASENTUM_WORMHOLE_MIN_ASE = 5;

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

// Angka format Indonesia: "4,5" -> 4.5, "120.742" -> 120742.
function parseIdDecimal(text) {
  if (text == null) return null;
  const n = Number(String(text).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Parse satu baris catatan run Asentum, mis.:
// "- Asentum 07:30 WIB: ... check-in DONE, dig ASE Vegas 0,5 ASE sukses
//   (...), XP 51→62, rank #119.859, streak 2d, saldo 4,0 ASE. ..."
// Saldo yang dipakai adalah penyebutan "saldo ... ASE" TERAKHIR di baris
// (saldo awal run juga sering disebut). Null untuk baris bukan run.
export function parseAsentumRunLine(date, line) {
  if (typeof line !== "string") return null;
  const text = line.trim();
  if (!text.startsWith("- Asentum")) return null;

  const saldos = [...text.matchAll(/saldo (?:awal |tetap )?([\d.]+(?:,\d+)?) ASE/g)];
  const xpAfter = text.match(/XP (?:\d+→)?(\d+)/)?.[1] ?? text.match(/(\d+) XP/)?.[1];
  const run = {
    date,
    balanceAse: saldos.length ? parseIdDecimal(saldos[saldos.length - 1][1]) : null,
    xp: xpAfter != null ? Number(xpAfter) : null,
    rank: parseIdDecimal(text.match(/rank #([\d.]+)/)?.[1]),
    streakDays: text.match(/streak (\d+)d/) ? Number(text.match(/streak (\d+)d/)[1]) : null,
    checkInDone: /check-in DONE/.test(text),
    digDone: /dig ASE Vegas[^.]*sukses|quest Dig DONE/.test(text),
    faucetRejected: /faucet dashboard ditolak/.test(text),
  };
  if (run.balanceAse === null && run.xp === null) return null;
  return run;
}

// Gabungkan run terurut tanggal: run terakhir + selisih XP dari run
// sebelumnya (null bila XP salah satu run tidak tercatat).
export function summarizeAsentumRuns(runs) {
  if (!Array.isArray(runs) || !runs.length) return null;
  const sorted = [...runs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const prev = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  return {
    runs: sorted,
    latest,
    xpDelta:
      prev && latest.xp !== null && prev.xp !== null ? latest.xp - prev.xp : null,
  };
}

export function asentumStatus(dir = ASENTUM_MEMORY_DIR, now = new Date()) {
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
      const run = parseAsentumRunLine(f.slice(0, 10), line);
      if (run) runs.push(run);
    }
  }
  const summary = summarizeAsentumRuns(runs);
  if (!summary)
    return { latest: null, readError: "belum ada catatan run Asentum", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.latest.date, today);
  const latest = {
    ...summary,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= ASENTUM_STALE_DAYS,
    wormholeReady:
      summary.latest.balanceAse !== null &&
      summary.latest.balanceAse >= ASENTUM_WORMHOLE_MIN_ASE,
  };
  return { latest, readError: null, ok: !latest.stale };
}

function fmt(n, digits = 1) {
  return n === null
    ? "?"
    : n.toLocaleString("id-ID", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
}

export function formatAsentumStatus(s) {
  const lines = ["Asentum testnet — XP/rank/streak + saldo ASE (run harian, free-only)"];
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
    `  XP ${r.xp ?? "?"}${l.xpDelta !== null ? ` (${l.xpDelta >= 0 ? "+" : ""}${l.xpDelta} dari run sebelumnya)` : ""}` +
      `, rank ${r.rank !== null ? `#${fmt(r.rank, 0)}` : "?"}` +
      `, streak ${r.streakDays !== null ? `${r.streakDays}d` : "?"}` +
      `, saldo ${fmt(r.balanceAse)} ASE`,
  );
  lines.push(
    `  quest run terakhir: check-in ${r.checkInDone ? "DONE" : "tidak tercatat"}, ` +
      `dig ASE Vegas ${r.digDone ? "DONE" : "tidak tercatat"}` +
      `${r.faucetRejected ? ", faucet dashboard DITOLAK (X strength belum ter-skor)" : ""}`,
  );
  lines.push(
    `  Wormhole City Practice: ${l.wormholeReady ? "SIAP (saldo >= 5 ASE)" : "belum (butuh >= 5 ASE; faucet Telegram 5 ASE/jam adalah klik Edy)"}`,
  );
  return lines.join("\n");
}
