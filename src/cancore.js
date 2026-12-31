// Status Cancore Genesis — program poin mainnet (bukan testnet gratis):
// trading mainnet berbayar di-skip sesuai aturan free-only, jadi yang
// dipantau hanya poin Genesis Voice/referral dari pantau mingguan Senin
// yang dicatat di ~/workspace/cancore/README.md. Modul ini read-only
// tanpa jaringan/sesi: ia membaca catatan pantau terakhir dan melaporkan
// PTS, rank, rincian poin, dan drop mingguan berikutnya apa adanya.
// Modul tidak trade, tidak posting X, dan tidak membaca session.json.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const CANCORE_README = join(homedir(), "workspace", "cancore", "README.md");
// Pantau mingguan (Senin); cek terakhir > 9 hari lalu = pantau terlewat.
export const CANCORE_STALE_DAYS = 9;

const MONTHS = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", Mei: "05", Jun: "06",
  Jul: "07", Agu: "08", Sep: "09", Okt: "10", Nov: "11", Des: "12",
};

function idDateToYmd(day, mon, year) {
  const mm = MONTHS[mon];
  if (!mm) return null;
  return `${year}-${mm}-${String(day).padStart(2, "0")}`;
}

function todayWib(now) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

function daysBetween(fromYmd, toYmd) {
  const a = Date.parse(`${fromYmd}T00:00:00Z`);
  const b = Date.parse(`${toYmd}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

const num = (s) => (s == null ? null : Number(String(s).replace(/\./g, "")));

// Uraikan satu seksi "## Update <tgl>" catatan pantau. PTS/rank/rincian
// hanya diambil dari seksi itu supaya angka lama tidak tercampur.
export function parseCancoreSection(date, body) {
  const pts = body.match(/\*\*(\d[\d.]*)\s*PTS\*\*/);
  const rank = body.match(/rank #([\d.]+) dari ([\d.]+)(?:, top (\d+)%\)?)?/i);
  const breakdown = body.match(
    /Rincian(?: tetap)?: Retro (\d+), Weekly drops (\d+), Genesis Voice (\d+), Referrals (\d+)/,
  );
  const drop = body.match(
    /next (?:weekly )?drop[^0-9]*(\d{1,2}) (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) (\d{4})/i,
  );
  const task = body.match(
    /open until (\d{1,2}) (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) (\d{4})/i,
  );
  return {
    date,
    points: pts ? num(pts[1]) : null,
    rank: rank ? num(rank[1]) : null,
    totalRanked: rank ? num(rank[2]) : null,
    topPercent: rank?.[3] ? Number(rank[3]) : null,
    breakdown: breakdown
      ? {
          retro: Number(breakdown[1]),
          weeklyDrops: Number(breakdown[2]),
          genesisVoice: Number(breakdown[3]),
          referrals: Number(breakdown[4]),
        }
      : null,
    nextDrop: drop ? idDateToYmd(drop[1], drop[2], drop[3]) : null,
    taskDeadline: task ? idDateToYmd(task[1], task[2], task[3]) : null,
    taskUnsubmitted: /belum disubmit/i.test(body),
    snapshotAnnounced: /snapshot[^.\n]*(diumumkan|tanggal pasti)/i.test(body) &&
      !/belum ada tanggal|no exact date/i.test(body),
  };
}

export function parseCancoreReadme(text) {
  const sections = [];
  const parts = text.split(/^## /m).slice(1);
  for (const part of parts) {
    const m = part.match(/^Update (\d{1,2}) (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) (\d{4})[^\n]*\n([\s\S]*)$/);
    if (!m) continue;
    const date = idDateToYmd(m[1], m[2], m[3]);
    if (date) sections.push(parseCancoreSection(date, m[4]));
  }
  sections.sort((a, b) => a.date.localeCompare(b.date));
  if (!sections.length) return null;
  const latest = sections[sections.length - 1];
  const previous = sections.length > 1 ? sections[sections.length - 2] : null;
  return {
    sections,
    latest,
    pointsDelta:
      latest.points !== null && previous?.points != null
        ? latest.points - previous.points
        : null,
    // Rincian harus menjumlah ke total PTS; selisih ditandai, bukan disembunyikan.
    breakdownSum: latest.breakdown
      ? Object.values(latest.breakdown).reduce((a, b) => a + b, 0)
      : null,
  };
}

export function cancoreStatus(path = CANCORE_README, now = new Date()) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    return {
      latest: null,
      readError: e.code === "ENOENT" ? "catatan pantau Cancore tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  const parsed = parseCancoreReadme(text);
  if (!parsed)
    return { latest: null, readError: "catatan pantau Cancore tidak valid/kosong", ok: false };
  const today = todayWib(now);
  const daysSinceCheck = daysBetween(parsed.latest.date, today);
  const latest = {
    ...parsed,
    today,
    daysSinceCheck,
    stale: daysSinceCheck === null || daysSinceCheck > CANCORE_STALE_DAYS,
    daysToNextDrop: parsed.latest.nextDrop
      ? daysBetween(today, parsed.latest.nextDrop)
      : null,
    taskDeadlinePassed: parsed.latest.taskDeadline
      ? daysBetween(parsed.latest.taskDeadline, today) > 0
      : false,
  };
  return { latest, readError: null, ok: !latest.stale && latest.latest.points !== null };
}

export function formatCancoreStatus(s) {
  const lines = [
    "Cancore Genesis — poin mainnet, trading berbayar di-skip (catatan pantau mingguan, tanpa jaringan)",
  ];
  if (!s.latest) {
    lines.push(`  catatan pantau: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const r = l.latest;
  lines.push(
    `  cek terakhir: ${r.date} (${l.daysSinceCheck} hari lalu${l.stale ? " — BASI, pantau mingguan terlewat?" : ""})` +
      `, ${r.points ?? "?"} PTS` +
      `${l.pointsDelta !== null ? ` (${l.pointsDelta >= 0 ? "+" : ""}${l.pointsDelta} dari cek sebelumnya)` : ""}` +
      `${r.rank !== null ? `, rank #${r.rank.toLocaleString("id-ID")} dari ${r.totalRanked?.toLocaleString("id-ID") ?? "?"}${r.topPercent !== null ? ` (top ${r.topPercent}%)` : ""}` : ""}`,
  );
  if (r.breakdown) {
    const b = r.breakdown;
    lines.push(
      `  rincian: Retro ${b.retro}, Weekly drops ${b.weeklyDrops}, Genesis Voice ${b.genesisVoice}, Referrals ${b.referrals}` +
        `${l.breakdownSum !== r.points ? ` — JUMLAH RINCIAN ${l.breakdownSum} != TOTAL ${r.points}` : ""}`,
    );
  }
  lines.push(
    `  drop berikutnya: ${r.nextDrop ?? "tidak tercatat"}` +
      `${l.daysToNextDrop !== null ? (l.daysToNextDrop >= 0 ? ` (${l.daysToNextDrop} hari lagi)` : ` (${-l.daysToNextDrop} hari lalu — poin drop belum terverifikasi)`) : ""}` +
      `${r.taskDeadline ? `, task Genesis Voice tenggat ${r.taskDeadline}${l.taskDeadlinePassed ? " (sudah lewat" + (r.taskUnsubmitted ? ", belum disubmit saat dicek)" : ")") : ""}` : ""}` +
      ` — snapshot belum diumumkan resmi; task X adalah langkah Edy`,
  );
  return lines.join("\n");
}
