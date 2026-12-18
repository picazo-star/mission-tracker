// Status nilly — launchpad testnet Base Sepolia: trade harian 0,0001 ETH
// (beli token baru tiap hari, +20 poin/hari trade; tanpa launch/graduation/
// takeover/claim otomatis). Run harian otomatis ~09:48 WIB menulis dua file
// di ~/workspace/nilly/: daily-state.json (lastDate, dayCount, daftar market
// yang sudah dibeli) dan daily-log.md (satu baris "DAILY OK" per trade
// terverifikasi on-chain + estimasi poin + progres graduation koin Edy).
// Modul ini read-only dan TIDAK menyentuh jaringan: poin resmi hanya terbaca
// lewat profil browser (verifikasi mingguan hari Minggu, indexing-nya lag
// ~20 poin dari estimasi log) — modul melaporkan estimasi log apa adanya
// beserta verifikasi profil terakhir yang tercatat di log, bukan mengarang
// angka live. Status terakhir terverifikasi 17 Des 2026: hari ke-30, beli
// MOON 0,0001 ETH, estimasi ~1.400 poin (profil terverifikasi 1.300 poin,
// rank 2.266/42.043 per 13 Des 2026).

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const NILLY_DIR = join(homedir(), "workspace", "nilly");
// Run harian ~09:48 WIB; trade terakhir >= 2 hari lalu = run terlewat
// (hari ini belum trade sebelum jam run bukan kegagalan).
export const NILLY_STALE_DAYS = 2;
// Poin per hari trade menurut skema quest nilly (Trade on different days).
export const NILLY_POINTS_PER_TRADE_DAY = 20;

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

// Angka ribuan Indonesia: titik = pemisah ribuan ("1.400" = 1400).
export function parseIdThousands(text) {
  if (typeof text !== "string") return null;
  const n = Number(text.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Parse daily-state.json. Kembalikan { error } bila bentuknya tidak dikenal.
// boughtMarkets divalidasi sebagai alamat 0x+40 hex dan dideduplikasi —
// market yang sama terbeli dua kali menandakan state rusak.
export function parseNillyState(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: "daily-state.json bukan JSON valid" };
  }
  if (!data || typeof data !== "object") return { error: "daily-state.json kosong" };
  const lastDate =
    typeof data.lastDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.lastDate)
      ? data.lastDate
      : null;
  if (!lastDate) return { error: "daily-state.json tanpa lastDate valid" };
  const markets = Array.isArray(data.boughtMarkets) ? data.boughtMarkets : [];
  const valid = markets.filter(
    (m) => typeof m === "string" && /^0x[0-9a-fA-F]{40}$/.test(m),
  );
  const unique = new Set(valid.map((m) => m.toLowerCase()));
  return {
    lastDate,
    dayCount: Number.isFinite(data.dayCount) ? data.dayCount : null,
    boughtCount: valid.length,
    boughtUnique: unique.size,
    duplicateMarkets: valid.length - unique.size,
    invalidMarkets: markets.length - valid.length,
  };
}

// Parse satu baris "DAILY OK" dari daily-log.md:
// "- 2026-12-17T02:48:35.365Z DAILY OK 2026-12-17 hari ke-30: beli MOON
//  0,0001 ETH tx 0x… blok 72769224; koin Edy: BORO 0%/0t, …, PCZ 100%/10t"
// Kembalikan objek trade atau null bila baris bukan DAILY OK.
export function parseDailyOkLine(line) {
  if (typeof line !== "string") return null;
  const m = line.match(
    /DAILY OK (\d{4}-\d{2}-\d{2}) hari ke-(\d+): beli (\S+) ([\d,]+) ETH tx (0x[0-9a-fA-F]{64}) blok (\d+)/,
  );
  if (!m) return null;
  const coins = [];
  const coinPart = line.match(/koin Edy: (.+)$/);
  if (coinPart) {
    for (const entry of coinPart[1].split(", ")) {
      const c = entry.trim().match(/^(\S+) (\d+)%\/(\d+)t$/);
      if (c)
        coins.push({
          symbol: c[1],
          graduationPct: Number(c[2]),
          trades: Number(c[3]),
        });
    }
  }
  return {
    date: m[1],
    dayNumber: Number(m[2]),
    token: m[3],
    amountEth: parseIdThousands(m[4]),
    tx: m[5],
    block: Number(m[6]),
    coins,
    graduatedCoins: coins.filter((c) => c.graduationPct >= 100).length,
  };
}

// Parse daily-log.md: trade DAILY OK terakhir + jumlah hari trade tercatat,
// estimasi poin terakhir, dan verifikasi profil terakhir yang tercatat.
// Tidak pernah throw.
export function parseNillyLog(text) {
  if (typeof text !== "string" || !text.trim())
    return { error: "daily-log.md kosong" };
  const trades = text.split("\n").map(parseDailyOkLine).filter(Boolean);
  if (!trades.length) return { error: "tidak ada baris DAILY OK di daily-log.md" };
  trades.sort((a, b) => a.date.localeCompare(b.date));
  const latest = trades[trades.length - 1];

  const estimates = [...text.matchAll(/Estimasi poin: ~([\d.]+)/g)];
  const estimatedPoints = estimates.length
    ? parseIdThousands(estimates[estimates.length - 1][1])
    : null;

  // Verifikasi profil mingguan, mis. "poin terverifikasi 1.300, rank
  // 2.266/42.043" atau "profil terverifikasi 1.200 pts 6 Des".
  const verified = [
    ...text.matchAll(
      /poin terverifikasi ([\d.]+)(?:, rank ([\d.]+)\/([\d.]+))?/g,
    ),
  ];
  const lastVerified = verified.length
    ? {
        points: parseIdThousands(verified[verified.length - 1][1]),
        rank: verified[verified.length - 1][2]
          ? parseIdThousands(verified[verified.length - 1][2])
          : null,
        rankTotal: verified[verified.length - 1][3]
          ? parseIdThousands(verified[verified.length - 1][3])
          : null,
      }
    : null;

  return {
    trades,
    latest,
    tradeDaysLogged: trades.length,
    estimatedPoints,
    lastVerified,
  };
}

export function nillyStatus(dir = NILLY_DIR, now = new Date()) {
  let stateText;
  try {
    stateText = readFileSync(join(dir, "daily-state.json"), "utf8");
  } catch (e) {
    return {
      latest: null,
      readError:
        e.code === "ENOENT" ? "daily-state.json tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  const state = parseNillyState(stateText);
  if (state.error) return { latest: null, readError: state.error, ok: false };

  // Log bersifat pelengkap: state terbaca tapi log hilang = status sebagian,
  // bukan kegagalan total (trade terakhir tetap diketahui dari state).
  let log = null;
  let logError = null;
  try {
    const parsed = parseNillyLog(readFileSync(join(dir, "daily-log.md"), "utf8"));
    if (parsed.error) logError = parsed.error;
    else log = parsed;
  } catch (e) {
    logError = e.code === "ENOENT" ? "daily-log.md tidak ada" : (e.message ?? String(e));
  }

  const today = todayWib(now);
  const daysSinceLast = daysBetween(state.lastDate, today);
  const latest = {
    state,
    log,
    logError,
    today,
    daysSinceLast,
    tradedToday: daysSinceLast === 0,
    stale: daysSinceLast === null || daysSinceLast >= NILLY_STALE_DAYS,
    // State dan log harus menunjuk trade terakhir yang sama; selisih
    // menandakan salah satu file tidak ter-update saat run terakhir.
    stateLogMismatch: log !== null && log.latest.date !== state.lastDate,
  };
  return {
    latest,
    readError: null,
    // OK = trade terakhir masih segar dan state/log konsisten. Belum trade
    // hari ini (run ~09:48 WIB belum jalan) bukan kegagalan.
    ok: !latest.stale && !latest.stateLogMismatch,
  };
}

export function formatNillyStatus(s) {
  const lines = ["nilly — trade harian Base Sepolia (0,0001 ETH/hari)"];
  if (!s.latest) {
    lines.push(`  state harian: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const st = l.state;
  const trade = l.log?.latest;
  lines.push(
    `  trade terakhir: ${st.lastDate}` +
      `${l.tradedToday ? " (hari ini)" : ` (${l.daysSinceLast} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `${trade ? ` — beli ${trade.token} ${trade.amountEth} ETH (hari ke-${trade.dayNumber}, blok ${trade.block})` : ""}` +
      `${st.dayCount !== null ? `, dayCount state ${st.dayCount}` : ""}`,
  );
  lines.push(
    `  market terbeli: ${st.boughtUnique} unik` +
      `${st.duplicateMarkets ? ` (${st.duplicateMarkets} duplikat di state!)` : ""}` +
      `${l.log ? ` — hari trade tercatat di log: ${l.log.tradeDaysLogged}` : ` — log tidak terbaca (${l.logError})`}` +
      `${l.stateLogMismatch ? ` — state/log TIDAK SINKRON (log terakhir ${trade.date})` : ""}`,
  );
  if (l.log?.estimatedPoints !== null && l.log?.estimatedPoints !== undefined) {
    const v = l.log.lastVerified;
    lines.push(
      `  estimasi poin: ~${l.log.estimatedPoints} (+${NILLY_POINTS_PER_TRADE_DAY}/hari trade, dari log)` +
        `${v ? ` — profil terverifikasi terakhir ${v.points} poin${v.rank !== null ? `, rank ${v.rank}/${v.rankTotal}` : ""} (indexing lag)` : ""}`,
    );
  }
  if (trade?.coins?.length) {
    const graduated = trade.coins
      .filter((c) => c.graduationPct >= 100)
      .map((c) => c.symbol)
      .join("/");
    lines.push(
      `  koin Edy: ${trade.graduatedCoins}/${trade.coins.length} graduated` +
        `${graduated ? ` (${graduated})` : ""}, sisanya 0%`,
    );
  }
  return lines.join("\n");
}
