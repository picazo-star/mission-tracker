// Status Verio — misi poin harian sampai snapshot (diperintahkan Edy
// 1 Jan 2027, wallet EOA, hanya fee jaringan Base yang boleh dibayar;
// deposit/stake/beli credits dilarang, legacy Staking Story tidak
// disentuh). Quest harian: check-in on-chain Base, Find the edited file
// (spotChange), Question of the day (hunt); mingguan (Senin): quiz,
// like 3 dataset, check file genuine, publish dataset wanted + stamp.
// Modul ini read-only tanpa jaringan dan tanpa sesi: ia membaca
// state.json runner harian (~/workspace/verio/state.json) dan melaporkan
// total poin, rincian poin quest vs counted (selisih total terhadap
// jumlah poin progress — mis. poin chain), quest harian hari ini
// (kunci tanggal UTC, reset tengah malam UTC), streak check-in,
// kemajuan fiveFinds (edited file 5 hari), dan publish dataset/model
// terakhir. State >= 2 hari tidak diperbarui ditandai BASI. Modul tidak
// login, tidak menandatangani, dan tidak mengirim transaksi.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const VERIO_STATE_PATH = join(homedir(), "workspace", "verio", "state.json");
// Runner harian ~09:39 WIB; state tidak diperbarui >= 2 hari = terlewat.
export const VERIO_STALE_DAYS = 2;
// Quest harian yang dipantau kelengkapannya (kunci di progress runner).
export const VERIO_DAILY_QUESTS = ["checkIn", "spotChange", "hunt"];

function ymdInZone(now, timeZone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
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

function isYmd(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

// Jumlah poin semua entri progress ({quest: {periode: {steps, points}}}).
export function sumProgressPoints(progress) {
  if (!progress || typeof progress !== "object") return null;
  let sum = 0;
  for (const periods of Object.values(progress)) {
    if (!periods || typeof periods !== "object") continue;
    for (const entry of Object.values(periods)) {
      if (entry && Number.isFinite(entry.points)) sum += entry.points;
    }
  }
  return sum;
}

// Streak check-in: hari berturut-turut berakhir di tanggal check-in
// terakhir yang tercatat (kunci tanggal UTC di progress.checkIn).
export function checkInStreak(progress) {
  const dates = Object.keys(progress?.checkIn ?? {})
    .filter(isYmd)
    .sort();
  if (!dates.length) return { streak: 0, lastDate: null };
  let streak = 1;
  for (let i = dates.length - 1; i > 0; i--) {
    if (daysBetween(dates[i - 1], dates[i]) === 1) streak++;
    else break;
  }
  return { streak, lastDate: dates[dates.length - 1] };
}

export function parseVerioState(state, now = new Date()) {
  const lastRun = state?.lastRun;
  if (!lastRun || !Number.isFinite(lastRun.total) || !lastRun.at) return null;
  const runAt = new Date(lastRun.at);
  if (Number.isNaN(runAt.getTime())) return null;
  const progress = lastRun.progress ?? {};
  const questPoints = sumProgressPoints(progress);
  // Kunci quest harian memakai tanggal UTC (reset tengah malam UTC).
  const todayUtc = ymdInZone(now, "UTC");
  const dailyToday = Object.fromEntries(
    VERIO_DAILY_QUESTS.map((q) => [q, Boolean(progress[q]?.[todayUtc])]),
  );
  const { streak, lastDate } = checkInStreak(progress);
  const runDateWib = ymdInZone(runAt, "Asia/Jakarta");
  const todayWib = ymdInZone(now, "Asia/Jakarta");
  const daysSinceRun = daysBetween(runDateWib, todayWib);
  return {
    total: lastRun.total,
    questPoints,
    // Poin di luar progress quest (mis. poin chain) — selisih apa adanya.
    countedPoints: questPoints === null ? null : lastRun.total - questPoints,
    runAt: lastRun.at,
    runDateWib,
    todayUtc,
    dailyToday,
    dailyComplete: Object.values(dailyToday).every(Boolean),
    checkInStreak: streak,
    lastCheckInDate: lastDate,
    fiveFindsSteps: progress.fiveFinds?.once?.steps ?? null,
    publish: state.publish
      ? {
          dataset: state.publish.dataset ?? null,
          model: state.publish.model ?? null,
          proveTxs: state.publish.proveTxs ?? null,
          gasTotalEth: state.publish.gasTotalEth ?? null,
        }
      : null,
    daysSinceRun,
    stale: daysSinceRun === null || daysSinceRun >= VERIO_STALE_DAYS,
  };
}

export function verioStatus(path = VERIO_STATE_PATH, now = new Date()) {
  let raw;
  try {
    raw = readFileSync(path, "utf8");
  } catch (e) {
    return {
      latest: null,
      readError: e.code === "ENOENT" ? "state runner Verio tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    return { latest: null, readError: "state runner Verio bukan JSON valid", ok: false };
  }
  const latest = parseVerioState(state, now);
  if (!latest)
    return { latest: null, readError: "state runner Verio tidak memuat lastRun/total", ok: false };
  return { latest, readError: null, ok: !latest.stale };
}

export function formatVerioStatus(s) {
  const lines = [
    "Verio — misi poin harian sampai snapshot (state runner, tanpa jaringan; hanya gas Base)",
  ];
  if (!s.latest) {
    lines.push(`  state runner: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  lines.push(
    `  total ${l.total.toLocaleString("id-ID")} poin` +
      (l.questPoints !== null
        ? ` (quest ${l.questPoints.toLocaleString("id-ID")} + counted ${l.countedPoints.toLocaleString("id-ID")})`
        : "") +
      `, run terakhir ${l.runDateWib} (${l.daysSinceRun} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`,
  );
  const daily = VERIO_DAILY_QUESTS.map(
    (q) => `${q} ${l.dailyToday[q] ? "✓" : "belum"}`,
  ).join(", ");
  lines.push(
    `  quest harian ${l.todayUtc} (UTC): ${daily}${l.dailyComplete ? " — lengkap" : ""}` +
      `; streak check-in ${l.checkInStreak}/5 hari` +
      (l.fiveFindsSteps !== null ? `, fiveFinds ${l.fiveFindsSteps}/5` : ""),
  );
  if (l.publish?.dataset || l.publish?.model)
    lines.push(
      `  publish: dataset ${l.publish.dataset ?? "-"}, model ${l.publish.model ?? "-"}` +
        (l.publish.proveTxs !== null
          ? ` (${l.publish.proveTxs} tx prove, gas total ${l.publish.gasTotalEth} ETH)`
          : ""),
    );
  return lines.join("\n");
}
