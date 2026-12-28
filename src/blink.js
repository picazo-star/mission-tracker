// Status Blink Trade testnet — rutinitas harian app.blink.trade
// (Solana testnet: faucet Deposit, Enable Trading, lalu Spot, Perp,
// UP/DOWN, Coin Race, Vault jumlah kecil; tanpa poin/quest/referral/
// snapshot per 27 Des 2026). Equity/volume hanya terbaca lewat sesi
// browser (login kode email Privy), jadi modul ini read-only tanpa
// jaringan: ia memparse catatan run harian di ~/workspace/blink/README.md
// (bagian "## ... — D Mon YYYY" yang ditulis cron blink-daily-auto)
// dan melaporkan equity, volume, serta fitur yang dicoba apa adanya —
// bukan mengarang angka live, dan tidak pernah login/deposit/trade.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const BLINK_README = join(homedir(), "workspace", "blink", "README.md");
// Run harian ~09:39 WIB; catatan terakhir >= 2 hari lalu = run terlewat.
export const BLINK_STALE_DAYS = 2;
export const BLINK_FEATURES = ["Spot", "Perp", "UP/DOWN", "Coin Race", "Vault"];

const MONTHS = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", Mei: "05", Jun: "06",
  Jul: "07", Agu: "08", Sep: "09", Okt: "10", Nov: "11", Des: "12",
};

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

// Angka uang format Indonesia: "$1.971,63" -> 1971.63. Varian Inggris
// "$1,971.63" juga diterima (pemisah desimal = yang terakhir muncul).
function parseMoney(text) {
  if (text == null) return null;
  let t = String(text).replace(/[$\s]/g, "").replace(/[.,]+$/, "");
  const lastComma = t.lastIndexOf(",");
  const lastDot = t.lastIndexOf(".");
  if (lastComma > lastDot) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// Parse catatan run harian Blink dari isi README: tiap bagian
// "## ... — 27 Des 2026 ..." sampai heading berikutnya adalah satu
// run; equity/volume diambil dari barisnya, fitur dari penyebutan
// "- Spot:"/"- Perp:"/dst. Bagian tanpa tanggal (Recon, Aturan,
// Rutinitas) bukan run dan dilewati.
export function parseBlinkRuns(readme) {
  if (typeof readme !== "string") return [];
  const runs = [];
  const sections = readme.split(/^## /m).slice(1);
  for (const section of sections) {
    const heading = section.split("\n", 1)[0];
    const d = heading.match(/(\d{1,2}) (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) (\d{4})/);
    if (!d) continue;
    const date = `${d[3]}-${MONTHS[d[2]]}-${d[1].padStart(2, "0")}`;
    const equity = parseMoney(section.match(/Equity[^$\n]*\$([\d.,]+)/i)?.[1]);
    const volume = parseMoney(section.match(/volume[^$\n]*\$([\d.,]+)/i)?.[1]);
    const features = BLINK_FEATURES.filter((f) =>
      new RegExp(`^- ${f.replace("/", "\\/")}:`, "m").test(section),
    );
    runs.push({
      date,
      equityUsd: equity,
      volumeUsd: volume,
      features,
      featuresComplete: features.length === BLINK_FEATURES.length,
      faucetClaimed: /Faucet/i.test(section),
      // Poin/quest baru hanya bila dicatat tanpa kata "tidak ada".
      pointsMentioned:
        /poin|quest|referral|snapshot/i.test(section) &&
        !/tidak ada/i.test(section),
    });
  }
  return runs.sort((a, b) => a.date.localeCompare(b.date));
}

export function summarizeBlinkRuns(runs) {
  if (!Array.isArray(runs) || !runs.length) return null;
  const sorted = [...runs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  return {
    runs: sorted,
    latest,
    previous,
    equityDeltaVsPrevious:
      previous && latest.equityUsd !== null && previous.equityUsd !== null
        ? latest.equityUsd - previous.equityUsd
        : null,
  };
}

export function blinkStatus(path = BLINK_README, now = new Date()) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    return {
      latest: null,
      readError:
        e.code === "ENOENT"
          ? "README catatan run Blink tidak ada"
          : (e.message ?? String(e)),
      ok: false,
    };
  }
  const summary = summarizeBlinkRuns(parseBlinkRuns(text));
  if (!summary)
    return { latest: null, readError: "belum ada catatan run Blink", ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.latest.date, today);
  const latest = {
    ...summary,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= BLINK_STALE_DAYS,
  };
  return { latest, readError: null, ok: !latest.stale };
}

const usd = (n) =>
  n === null
    ? "?"
    : `$${n.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function formatBlinkStatus(s) {
  const lines = [
    "Blink Trade testnet — rutinitas harian Spot/Perp/UP-DOWN/Coin Race/Vault (catatan run, tanpa jaringan)",
  ];
  if (!s.latest) {
    lines.push(`  catatan run: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const r = l.latest;
  lines.push(
    `  run terakhir: ${r.date}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `, total ${l.runs.length} hari tercatat` +
      `, fitur ${r.features.length}/${BLINK_FEATURES.length}${r.featuresComplete ? " (lengkap)" : ` (${r.features.join(", ") || "tidak tercatat"})`}`,
  );
  lines.push(
    `  equity ${usd(r.equityUsd)}` +
      `${r.volumeUsd !== null ? `, volume ${usd(r.volumeUsd)}` : ""}` +
      `${l.equityDeltaVsPrevious !== null ? `, selisih equity vs run sebelumnya ${l.equityDeltaVsPrevious >= 0 ? "+" : "−"}${usd(Math.abs(l.equityDeltaVsPrevious))}` : ""}` +
      ` — poin/quest/referral/snapshot: ${r.pointsMentioned ? "DISEBUT di catatan run terakhir, cek!" : "tidak ada (cek 27 Des 2026)"}`,
  );
  return lines.join("\n");
}
