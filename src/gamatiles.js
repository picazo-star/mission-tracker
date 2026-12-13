// Status Gamatiles — launchpad testnet GIWA Sepolia: Heat points dari
// launch tile harian + make-a-call + first trade, kiln diperkirakan tutup
// ~23–24 Des 2026. Sejak 12 Des 2026 run hariannya fully automatic
// (cron gamatiles-daily-auto ~08:55 WIB: launch tile baru + make-a-call +
// first trade, hasil dilaporkan ke Edy).
// Modul ini read-only dan TIDAK menyentuh jaringan: status dibaca dari
// file catatan tile cron harian
// (~/workspace/goals/gamatiles-testnet-mission-heat-leaderboard/hidden_files/tiles.md),
// yang ditambahi satu baris bertanggal tiap launch terverifikasi on-chain.
// Heat TIDAK terbaca lewat API publik (profil API tanpa field Heat) —
// modul melaporkan itu apa adanya, bukan sebagai error. Fire tile dan
// task X adalah langkah in-app Edy sendiri.
// Status terakhir terverifikasi 13 Des 2026: SEMERU (SMRU) launch +
// call id 30740 + first trade selesai, saldo ETH GIWA Sepolia 3,2195.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const GAMATILES_TILES_FILE = join(
  homedir(),
  "workspace",
  "goals",
  "gamatiles-testnet-mission-heat-leaderboard",
  "hidden_files",
  "tiles.md",
);
// Perkiraan tutup kiln (belum ada tanggal pasti dari tim): 23 Des 2026.
export const GAMATILES_KILN_CLOSE = "2026-12-23";
// Run harian ~08:55 WIB; launch terakhir >= 2 hari lalu = run terlewat.
export const GAMATILES_STALE_DAYS = 2;

const MONTHS_ID = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, Mei: 4, Jun: 5,
  Jul: 6, Agu: 7, Sep: 8, Okt: 9, Nov: 10, Des: 11,
};

// Tanggal hari ini (WIB) sebagai YYYY-MM-DD.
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

// Angka desimal Indonesia: koma = pemisah desimal ("3,2195" = 3.2195).
export function parseIdDecimal(text) {
  if (typeof text !== "string") return null;
  const n = Number(text.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Parse satu baris launch bertanggal:
// "- 13 Des 2026: SEMERU (SMRU) 0x… — launch tx 0x…, call id 30740 …,
//  first trade beli 0,001 ETH tx 0x…. Saldo ETH GIWA Sepolia akhir 3,2195."
// Kembalikan objek launch atau null bila baris bukan launch bertanggal.
export function parseLaunchLine(line) {
  if (typeof line !== "string") return null;
  const m = line.match(/^- (\d{1,2}) (\w{3}) (\d{4}): (.+)$/);
  if (!m || !(m[2] in MONTHS_ID)) return null;
  const date = `${m[3]}-${String(MONTHS_ID[m[2]] + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const rest = m[4];
  const head = rest.match(/^(.+?) \(([A-Z0-9]+)\) (0x[0-9a-fA-F]{40})/);
  const call = rest.match(/call id (\d+)/);
  const balance = rest.match(/Saldo ETH GIWA Sepolia akhir ([\d.,]+)/);
  return {
    date,
    name: head ? head[1].trim() : null,
    ticker: head ? head[2] : null,
    address: head ? head[3] : null,
    callId: call ? Number(call[1]) : null,
    firstTrade: /first trade/i.test(rest),
    ethBalance: balance ? parseIdDecimal(balance[1]) : null,
  };
}

// Parse isi tiles.md menjadi status terstruktur. `now` bisa disuntikkan
// untuk pengujian. Tidak pernah throw.
export function parseGamatilesTiles(text, now = new Date()) {
  if (typeof text !== "string" || !text.trim())
    return { error: "file tiles kosong" };
  const lines = text.split("\n");
  const launches = lines.map(parseLaunchLine).filter(Boolean);
  if (!launches.length)
    return { error: "tidak ada baris launch bertanggal di file tiles" };
  launches.sort((a, b) => a.date.localeCompare(b.date));
  const latest = launches[launches.length - 1];

  // Baris daftar tile lama (bullet tanpa tanggal, nama dipisah koma).
  const legacyLine = lines.find(
    (l) => l.startsWith("- ") && !parseLaunchLine(l) && l.includes(","),
  );
  const legacyCount = legacyLine
    ? legacyLine.slice(2).split(",").filter((s) => s.trim()).length
    : 0;

  const today = todayWib(now);
  const daysSinceLatest = daysBetween(latest.date, today);
  const kilnDaysLeft = daysBetween(today, GAMATILES_KILN_CLOSE);

  return {
    launches,
    latest,
    legacyCount,
    totalTiles: legacyCount + launches.length,
    today,
    daysSinceLatest,
    launchedToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= GAMATILES_STALE_DAYS,
    kilnClose: GAMATILES_KILN_CLOSE,
    kilnDaysLeft,
    kilnClosed: kilnDaysLeft !== null && kilnDaysLeft < 0,
    heatReadable: false, // API publik tidak mengekspos Heat
  };
}

export function gamatilesStatus(file = GAMATILES_TILES_FILE, now = new Date()) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (e) {
    return {
      latest: null,
      readError: e.code === "ENOENT" ? "file tiles tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  const parsed = parseGamatilesTiles(text, now);
  if (parsed.error) return { latest: null, readError: parsed.error, ok: false };
  return {
    latest: parsed,
    readError: null,
    // OK = launch terakhir masih segar (run harian jalan). Kiln tutup
    // bukan kegagalan modul — dilaporkan lewat daftar perhatian summary.
    ok: !parsed.stale,
  };
}

export function formatGamatilesStatus(s) {
  const lines = ["Gamatiles — launch tile harian GIWA Sepolia (Heat)"];
  if (!s.latest) {
    lines.push(`  file tiles: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const t = l.latest;
  lines.push(
    `  tile terakhir: ${t.name ?? "?"}${t.ticker ? ` (${t.ticker})` : ""} — launch ${t.date}` +
      `${l.launchedToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `${t.callId !== null ? `, call id ${t.callId}` : ""}` +
      `${t.firstTrade ? ", first trade selesai" : ", first trade belum tercatat"}`,
  );
  lines.push(
    `  total tile tercatat: ${l.totalTiles} (${l.legacyCount} lama + ${l.launches.length} launch harian)` +
      `${t.ethBalance !== null ? ` — saldo ETH GIWA Sepolia ${t.ethBalance}` : ""}` +
      ` — Heat tidak terbaca API publik`,
  );
  lines.push(
    l.kilnClosed
      ? `  kiln diperkirakan sudah tutup (${l.kilnClose}) — cek pengumuman hasil`
      : `  kiln diperkirakan tutup ${l.kilnClose} (${l.kilnDaysLeft} hari lagi)`,
  );
  return lines.join("\n");
}
