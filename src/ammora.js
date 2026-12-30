// Status Ammora Builder — Picazo Launchpad di GIWA Sepolia (chain 91342).
// Rutinitas harian meluncurkan 1 token di bawah Config #229, membeli
// sedikit di curve-nya, lalu mengklaim fee creator+partner, dan
// mencatatnya per tanggal WIB di ~/workspace/ammora/state.json.
// Tidak ada quest/poin/snapshot resmi (cek 28 Des 2026) dan peringkat
// leaderboard hanya terbaca lewat situs Ammora, jadi modul ini
// read-only tanpa jaringan/private key: ia membaca state runner dan
// melaporkan launch harian + fee terklaim apa adanya. Modul tidak
// meluncurkan token, tidak membeli, dan tidak mengklaim fee.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const AMMORA_STATE = join(homedir(), "workspace", "ammora", "state.json");
// Run harian otomatis; launch terakhir >= 2 hari lalu = run terlewat.
export const AMMORA_STALE_DAYS = 2;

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

function weiToEth(wei) {
  try {
    return Number(BigInt(wei)) / 1e18;
  } catch {
    return null;
  }
}

// Ringkas satu hari launch: token, kelengkapan tiga langkah harian
// (launch + buy + klaim fee), fee terklaim, dan sisa claimable sesudah
// klaim. Hari dianggap lengkap hanya bila ketiga tx ada dan claimable
// sesudah klaim persis 0 — fee yang tertinggal tidak disembunyikan.
export function summarizeAmmoraDay(day) {
  const claimableAfterWei = day?.verified?.claimableAfterWei ?? null;
  return {
    date: day?.date ?? null,
    name: day?.name ?? null,
    symbol: day?.symbol ?? day?.verified?.symbol ?? null,
    launched: Boolean(day?.launchTx),
    bought: Boolean(day?.buyTx),
    feeClaimed: Boolean(day?.claimTx),
    complete:
      Boolean(day?.launchTx && day?.buyTx && day?.claimTx) &&
      claimableAfterWei === "0",
    claimedWethWei: day?.claimedWethWei ?? null,
    claimedEth: weiToEth(day?.claimedWethWei),
    claimableAfterWei,
    feeBps: day?.verified?.currentFeeBps ?? null,
    curveStatus: day?.verified?.curveStatus ?? null,
    balanceAfter: day?.verified?.balanceAfter ?? null,
  };
}

export function parseAmmoraState(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const daily = Array.isArray(data?.daily) ? data.daily : [];
  const days = daily
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d?.date ?? ""))
    .map(summarizeAmmoraDay)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!days.length) return null;
  const seen = new Set();
  let duplicateDates = 0;
  for (const d of days) {
    if (seen.has(d.date)) duplicateDates += 1;
    seen.add(d.date);
  }
  let totalClaimedWei = 0n;
  for (const d of days) {
    try {
      totalClaimedWei += BigInt(d.claimedWethWei ?? 0);
    } catch {
      // claimedWethWei rusak diabaikan dari total, hari itu tetap tampil.
    }
  }
  // Token uji awal (MUSENG) di luar array daily ikut dihitung total.
  const initialSymbol = data?.verified?.symbol ?? null;
  return {
    configId: data?.configId ?? null,
    initialSymbol,
    days,
    latest: days[days.length - 1],
    duplicateDates,
    totalTokens: days.length + (initialSymbol ? 1 : 0),
    totalClaimedWei: totalClaimedWei.toString(),
    totalClaimedEth: Number(totalClaimedWei) / 1e18,
  };
}

export function ammoraStatus(path = AMMORA_STATE, now = new Date()) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    return {
      latest: null,
      readError:
        e.code === "ENOENT"
          ? "state runner Ammora tidak ada"
          : (e.message ?? String(e)),
      ok: false,
    };
  }
  const parsed = parseAmmoraState(text);
  if (!parsed)
    return { latest: null, readError: "state runner Ammora tidak valid/kosong", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(parsed.latest.date, today);
  const latest = {
    ...parsed,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= AMMORA_STALE_DAYS,
  };
  return { latest, readError: null, ok: !latest.stale && latest.latest.complete };
}

export function formatAmmoraStatus(s) {
  const lines = [
    "Ammora Builder — Picazo Launchpad GIWA Sepolia (state runner, tanpa jaringan)",
  ];
  if (!s.latest) {
    lines.push(`  state runner: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const r = l.latest;
  const steps = [
    r.launched ? "launch" : "launch BELUM",
    r.bought ? "buy" : "buy BELUM",
    r.feeClaimed ? "klaim fee" : "klaim fee BELUM",
  ].join(" + ");
  lines.push(
    `  Config #${l.configId ?? "?"} (fee ${r.feeBps !== null ? `${r.feeBps / 100}%` : "?"}), ` +
      `total ${l.totalTokens} token tercatat` +
      `${l.initialSymbol ? ` (termasuk ${l.initialSymbol} awal)` : ""}` +
      `${l.duplicateDates ? `, ${l.duplicateDates} tanggal duplikat di state` : ""}`,
  );
  lines.push(
    `  run terakhir: ${r.date}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `, ${r.name ?? "?"} (${r.symbol ?? "?"}) ${steps}` +
      `${r.complete ? " (lengkap)" : " (belum lengkap)"}`,
  );
  lines.push(
    `  fee terklaim run terakhir ${r.claimedEth !== null ? r.claimedEth.toFixed(9) : "?"} WETH` +
      `, total harian ${l.totalClaimedEth.toFixed(9)} WETH` +
      `${r.claimableAfterWei !== null && r.claimableAfterWei !== "0" ? `, claimable tersisa ${r.claimableAfterWei} wei — fee belum tuntas diklaim` : ""}` +
      `${r.balanceAfter !== null ? `, saldo GIWA ${Number(r.balanceAfter).toFixed(6)} ETH` : ""}` +
      ` — tanpa quest/poin/snapshot resmi; leaderboard belum terdaftar`,
  );
  return lines.join("\n");
}
