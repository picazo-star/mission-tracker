// Status vAPI Router — router AI OpenAI-compatible di router.vapinetwork.ai.
// Modul ini READ-ONLY: tidak mengirim chat request (tidak memakai saldo Router
// dan tidak memakai key). Yang dicek:
//   1. keterjangkauan endpoint Router (GET /v1/models tanpa key — respons HTTP
//      apa pun, termasuk 401, berarti endpoint hidup);
//   2. apakah sudah ada request Router hari ini, dari log harian
//      daily-YYYY-MM-DD.md (ditulis cron vapi-router-daily-request).
// Catatan 29 Nov 2026: quest "Use Router on 5 different days" SELESAI 5/5
// (24–28 Nov, +600 poin, terverifikasi dari screenshot dashboard Edy 28 Nov);
// quest "Try 3 different models" SELESAI (+300 poin). Streak 6/7 — check-in
// hari ke-7 jatuh 29 Nov 2026. Cron request harian DIMATIKAN 28 Nov setelah
// hari ke-5; Edy masih harus revoke Router key di dashboard vAPI.
// Model yang pernah dipakai: 0g/glm-5.3, venice/deepseek-v4-flash,
// venice/llama-3.2-3b. Key Router TIDAK PERNAH dibaca modul ini.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

const ROUTER_BASE = "https://router.vapinetwork.ai";
const MODELS_URL = `${ROUTER_BASE}/v1/models`;
const DASHBOARD_KEYS_URL = "https://api.vapinetwork.ai/router/keys";
const PROBE_TIMEOUT_MS = 15000;

// Quest yang sudah selesai — konstanta faktual (terverifikasi 28 Nov 2026).
const QUEST_FIVE_DAYS = {
  name: "Use Router on 5 different days",
  points: 600,
  done: true,
  days: ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"],
};
const QUEST_THREE_MODELS = {
  name: "Try 3 different models",
  points: 300,
  done: true,
  models: ["0g/glm-5.3", "venice/deepseek-v4-flash", "venice/llama-3.2-3b"],
};
const STREAK_DAYS = 6;
const STREAK_TARGET = 7;
const STREAK_DAY7_DATE = "2026-11-29";

// Direktori log harian request Router; bisa di-override via env.
function dailyLogDir() {
  return (
    process.env.VAPI_DAILY_LOG_DIR ||
    join(process.env.HOME || "", "workspace/goals/vapi-router-5-hari-berbeda/hidden_files")
  );
}

// Tanggal hari ini (WIB) sebagai YYYY-MM-DD.
function todayWib() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// Probe endpoint Router tanpa key; kembalikan { http } atau { error }.
async function probeRouter() {
  try {
    const res = await fetch(MODELS_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return { http: res.status };
  } catch (e) {
    return { error: e.name === "TimeoutError" ? "timeout" : e.message };
  }
}

// Baca log harian hari ini bila ada; kembalikan { found, model, http, ... }
// atau { found: false }. Tidak pernah throw.
async function readTodayLog(date) {
  try {
    const text = await readFile(join(dailyLogDir(), `daily-${date}.md`), "utf8");
    const model = text.match(/^-\s*Model:\s*(.+)$/m)?.[1]?.trim() ?? null;
    const http = text.match(/^-\s*HTTP status:\s*(\d+)/m)?.[1] ?? null;
    const responseId = text.match(/^-\s*Response id:\s*(\S+)/m)?.[1] ?? null;
    return { found: true, model, http: http ? Number(http) : null, responseId };
  } catch {
    return { found: false };
  }
}

export async function vapiStatus() {
  const date = todayWib();
  const out = {
    routerBase: ROUTER_BASE,
    dashboardKeysUrl: DASHBOARD_KEYS_URL,
    date,
    questFiveDays: QUEST_FIVE_DAYS,
    questThreeModels: QUEST_THREE_MODELS,
    streakDays: STREAK_DAYS,
    streakTarget: STREAK_TARGET,
    streakDay7Date: STREAK_DAY7_DATE,
    keyRevokePending: true,
    ok: false,
  };
  const probe = await probeRouter();
  if (typeof probe.http === "number") {
    // Respons HTTP apa pun (termasuk 401 tanpa key) = endpoint hidup.
    out.routerReachable = true;
    out.routerHttp = probe.http;
  } else {
    out.routerReachable = false;
    out.routerError = probe.error;
  }
  out.todayLog = await readTodayLog(date);
  out.requestToday = out.todayLog.found && out.todayLog.http === 200;
  out.ok = typeof out.routerHttp === "number";
  return out;
}

export function formatVapiStatus(s) {
  const lines = ["vAPI Router (router.vapinetwork.ai)"];
  lines.push(`  tanggal (WIB): ${s.date}`);
  if (s.routerReachable) {
    lines.push(`  endpoint Router: hidup (GET /v1/models -> HTTP ${s.routerHttp})`);
  } else {
    lines.push(`  endpoint Router: TIDAK TERJANGKAU (${s.routerError})`);
  }
  if (s.todayLog.found) {
    lines.push(
      `  request hari ini: ADA (${s.todayLog.model ?? "model?"}, HTTP ${s.todayLog.http ?? "?"}` +
        `${s.todayLog.responseId ? `, id ${s.todayLog.responseId}` : ""})`,
    );
  } else {
    lines.push("  request hari ini: BELUM ADA (tidak ada log harian hari ini)");
  }
  const q5 = s.questFiveDays;
  lines.push(
    `  quest "${q5.name}": ${q5.done ? `SELESAI ${q5.days.length}/5 hari` : "belum"} (+${q5.points} poin)`,
  );
  lines.push(`    hari: ${q5.days.join(", ")}`);
  const q3 = s.questThreeModels;
  lines.push(
    `  quest "${q3.name}": ${q3.done ? "SELESAI" : "belum"} (+${q3.points} poin)`,
  );
  lines.push(`    model: ${q3.models.join(", ")}`);
  lines.push(`  streak: ${s.streakDays}/${s.streakTarget} hari`);
  if (s.date === s.streakDay7Date) {
    lines.push("  check-in hari ke-7: JATUH HARI INI (29 Nov 2026)");
  }
  if (s.keyRevokePending) {
    lines.push(
      "  PERHATIAN: revoke Router key di dashboard vAPI masih menunggu aksi Edy",
    );
    lines.push(`    ${s.dashboardKeysUrl}`);
  }
  return lines.join("\n");
}
