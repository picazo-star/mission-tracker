// Status RaveNet testnet — misi harian multi-testnet (swap/vault/
// bridge/self-tx di Base, Ethereum, dan Arbitrum Sepolia) untuk PTS
// (maks ~520 PTS/hari), dibaca dari state-YYYY-MM-DD.json runner
// harian di ~/workspace/ravenet/ (tanpa jaringan, tanpa private
// key, tanpa cookie sesi; modul ini tidak pernah mengirim tx,
// record, scan, verify, atau claim). Tx on-chain dikerjakan runner
// otomatis, tetapi record+scan+verify+claim PTS butuh sesi resmi
// Edy di wallet app (sign-in Turnstile + wallet extension-only,
// tanpa WalletConnect) — tx yang belum tercatat di `recorded`
// ditandai apa adanya sebagai menunggu langkah Edy itu, bukan
// dianggap sudah jadi poin.

import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const RAVENET_DIR = join(homedir(), "workspace", "ravenet");
// Aksi on-chain harian runner saat ini: 3 swap + 2 vault + 1 bridge
// + 1 self-tx = 7 tx.
export const RAVENET_DAILY_TX_TARGET = 7;
// State harian; state terakhir >= 2 hari lalu = cron terlewat.
export const RAVENET_STALE_DAYS = 2;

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

const isHash = (v) => typeof v === "string" && /^0x[0-9a-fA-F]{64}$/.test(v);

// Ringkas satu state harian runner: jumlah tx per jenis aksi,
// jaringan yang tersentuh, dan berapa tx yang sudah tercatat
// (recorded) ke backend RaveNet vs masih menunggu verify/claim
// Edy. Null bila state tidak berbentuk state runner RaveNet.
export function summarizeRavenetState(state) {
  if (!state || typeof state !== "object") return null;
  if (typeof state.day !== "string" || !state.txs || typeof state.txs !== "object")
    return null;
  const entries = Object.entries(state.txs).filter(([, v]) => isHash(v));
  const byAction = {};
  const networks = new Set();
  for (const [key] of entries) {
    const [action, rest] = key.split(/:(.*)/s).filter(Boolean);
    byAction[action] = (byAction[action] ?? 0) + 1;
    if (rest) for (const net of rest.split("->")) networks.add(net);
  }
  const recorded =
    state.recorded && typeof state.recorded === "object"
      ? Object.keys(state.recorded).length
      : 0;
  const tasksDone =
    state.tasks && typeof state.tasks === "object"
      ? Object.keys(state.tasks).length
      : 0;
  return {
    day: state.day,
    txCount: entries.length,
    target: RAVENET_DAILY_TX_TARGET,
    complete: entries.length >= RAVENET_DAILY_TX_TARGET,
    byAction,
    networks: [...networks].sort(),
    recorded,
    unrecorded: Math.max(0, entries.length - recorded),
    tasksDone,
  };
}

// Baca state harian terbaru (nama file state-YYYY-MM-DD.json
// terbesar) dari direktori runner.
export function ravenetStatus(dir = RAVENET_DIR, now = new Date()) {
  let files;
  try {
    files = readdirSync(dir)
      .filter((f) => /^state-\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort();
  } catch (e) {
    return {
      latest: null,
      readError:
        e.code === "ENOENT"
          ? "direktori runner RaveNet tidak ada"
          : (e.message ?? String(e)),
      ok: false,
    };
  }
  if (!files.length)
    return { latest: null, readError: "belum ada state harian RaveNet", ok: false };
  const file = files[files.length - 1];
  let state;
  try {
    state = JSON.parse(readFileSync(join(dir, file), "utf8"));
  } catch (e) {
    return { latest: null, readError: `${file}: ${e.message ?? String(e)}`, ok: false };
  }
  const summary = summarizeRavenetState(state);
  if (!summary)
    return { latest: null, readError: `${file} bukan state runner RaveNet`, ok: false };
  const today = todayWib(now);
  const daysSinceLatest = daysBetween(summary.day, today);
  const latest = {
    ...summary,
    file,
    today,
    daysSinceLatest,
    ranToday: daysSinceLatest === 0,
    stale: daysSinceLatest === null || daysSinceLatest >= RAVENET_STALE_DAYS,
  };
  return {
    latest,
    readError: null,
    // Tx belum tercatat bukan kegagalan runner (itu langkah sesi
    // Edy); yang membuat tidak OK hanya state basi.
    ok: !latest.stale,
  };
}

export function formatRavenetStatus(s) {
  const lines = [
    "RaveNet testnet — tx harian multi-testnet untuk PTS (state runner, tanpa jaringan)",
  ];
  if (!s.latest) {
    lines.push(`  state runner: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  const actions = Object.entries(l.byAction)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([a, n]) => `${a} ${n}`)
    .join(", ");
  lines.push(
    `  run terakhir: ${l.day}` +
      `${l.ranToday ? " (hari ini)" : ` (${l.daysSinceLatest} hari lalu${l.stale ? " — BASI, run harian terlewat?" : ""})`}` +
      `, tx on-chain ${l.txCount}/${l.target}${l.complete ? " (lengkap)" : " (belum lengkap)"}` +
      `${actions ? ` — ${actions}` : ""}`,
  );
  lines.push(
    `  jaringan: ${l.networks.length ? l.networks.join(", ") : "?"}` +
      `, task tercatat ${l.tasksDone}` +
      `, tx tercatat ke backend ${l.recorded}/${l.txCount}` +
      `${l.unrecorded ? ` — ${l.unrecorded} tx BELUM tercatat, menunggu record+verify+claim Edy di wallet app (sesi resmi)` : " — semua tx sudah tercatat"}`,
  );
  return lines.join("\n");
}
