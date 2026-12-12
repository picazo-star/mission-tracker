// Status DecaLabs — misi rewards (app.decalabs.ai/rewards): poin, level,
// streak mingguan, dan task yang masih terbuka beserta tenggatnya.
// Modul ini read-only dan TIDAK menyentuh jaringan: status dibaca dari
// file state cron pengecekan DecaLabs
// (~/workspace/goals/decalabs-rewards-tasks/hidden_files/decalabs-seen-tasks.json),
// yang diperbarui tiap cek (~2 jam) setelah halaman rewards dibaca dan
// di-reload untuk memastikan tidak ada phantom. Task X/medsos adalah
// langkah Edy sendiri (agen tidak posting ke X); task berbayar di-skip
// sesuai aturan free-only — keduanya dilaporkan apa adanya, bukan error.
// Akun: workspace "Airdrop Testnet" (Google atestnet0@gmail.com).
// Status terakhir terverifikasi 12 Des 2026: Level 3 Regular, 105 poin
// (195 ke Level 4), streak 3 minggu berisiko (0 poin minggu ini),
// badges 2/10; task terbuka: quote "what is everyone suddenly using?"
// +15 (tutup 13 Des 02:10 WIB), Bring a friend +30, 2 paid test SKIP.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const DECALABS_STATE_FILE = join(
  homedir(),
  "workspace",
  "goals",
  "decalabs-rewards-tasks",
  "hidden_files",
  "decalabs-seen-tasks.json",
);
// Cek DecaLabs jalan ~2 jam sekali; data lebih tua dari ini dianggap basi.
export const DECALABS_STALE_HOURS = 6;
// Task terbuka dengan sisa waktu di bawah ini ditandai mendesak.
export const DECALABS_URGENT_HOURS = 24;

// Klasifikasikan status task dari teks bebas di file state.
// Urutan penting: "EXPIRED" dan "in-app" harus menang atas kata lain.
export function classifyTask(status) {
  if (typeof status !== "string" || !status.trim()) return "unknown";
  const s = status.toLowerCase();
  if (s.startsWith("expired")) return "expired";
  if (s.startsWith("in-app")) return "in-app";
  if (s.startsWith("open")) return "open";
  if (/^(done|closed|approved)/.test(s)) return "done";
  return "unknown";
}

// Ambil tenggat ISO di awal teks deadline ("2026-12-12T19:10:36Z (...)").
// Teks seperti "sebelumnya tercatat ..." bukan tenggat aktif -> null.
export function parseDeadline(deadline) {
  if (typeof deadline !== "string") return null;
  const m = deadline.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)/);
  if (!m) return null;
  const d = new Date(m[1]);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Parse isi decalabs-seen-tasks.json menjadi status terstruktur.
// `now` bisa disuntikkan untuk pengujian. Tidak pernah throw.
export function parseDecalabsState(text, now = new Date()) {
  let j;
  try {
    j = JSON.parse(text);
  } catch {
    return { error: "file state bukan JSON valid" };
  }
  if (!j || typeof j !== "object" || !Array.isArray(j.tasks))
    return { error: "file state tidak punya daftar tasks" };
  const acc = j.account ?? {};
  const points = typeof acc.points === "number" ? acc.points : null;
  if (points === null) return { error: "poin akun tidak ditemukan di file state" };

  const lastCheck = j.last_check ? new Date(j.last_check) : null;
  const lastCheckValid = lastCheck && !Number.isNaN(lastCheck.getTime());
  const ageHours = lastCheckValid
    ? (now.getTime() - lastCheck.getTime()) / 3600000
    : null;

  const tasks = j.tasks.map((t) => {
    const kind = classifyTask(t.status);
    const deadline = kind === "open" ? parseDeadline(t.deadline) : null;
    const hoursLeft = deadline
      ? (deadline.getTime() - now.getTime()) / 3600000
      : null;
    return {
      name: typeof t.name === "string" ? t.name : "(tanpa nama)",
      points: typeof t.points === "number" ? t.points : null,
      kind,
      paid: /skip \(berbayar\)/i.test(t.status ?? ""),
      deadline: deadline ? deadline.toISOString() : null,
      hoursLeft,
      urgent: hoursLeft !== null && hoursLeft >= 0 && hoursLeft <= DECALABS_URGENT_HOURS,
      overdue: hoursLeft !== null && hoursLeft < 0,
    };
  });
  const byKind = (k) => tasks.filter((t) => t.kind === k);
  const open = byKind("open").sort(
    (a, b) => (a.hoursLeft ?? Infinity) - (b.hoursLeft ?? Infinity),
  );

  const streakText = typeof acc.streak === "string" ? acc.streak : "";
  const streakWeeks = Number(streakText.match(/(\d+)\s*weeks?/i)?.[1] ?? NaN);

  return {
    points,
    level: typeof acc.level === "string" ? acc.level : null,
    pointsToNextLevel:
      typeof acc.points_to_level_4 === "number" ? acc.points_to_level_4 : null,
    badges: typeof acc.badges === "string" ? acc.badges : null,
    streakWeeks: Number.isFinite(streakWeeks) ? streakWeeks : null,
    streakAtRisk: /0 poin minggu ini|berisiko/i.test(streakText),
    lastCheck: lastCheckValid ? lastCheck.toISOString() : null,
    ageHours,
    stale: ageHours === null || ageHours > DECALABS_STALE_HOURS,
    open,
    openFree: open.filter((t) => !t.paid),
    urgent: open.filter((t) => t.urgent),
    counts: {
      total: tasks.length,
      open: open.length,
      done: byKind("done").length,
      expired: byKind("expired").length,
      inApp: byKind("in-app").length,
    },
  };
}

export function decalabsStatus(file = DECALABS_STATE_FILE, now = new Date()) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (e) {
    return {
      latest: null,
      readError: e.code === "ENOENT" ? "file state tidak ada" : (e.message ?? String(e)),
      ok: false,
    };
  }
  const parsed = parseDecalabsState(text, now);
  if (parsed.error) return { latest: null, readError: parsed.error, ok: false };
  return {
    latest: parsed,
    readError: null,
    // OK = data terbaca dan masih segar. Task mendesak / streak berisiko
    // bukan kegagalan modul — itu dilaporkan lewat daftar perhatian summary.
    ok: !parsed.stale,
  };
}

function fmtHours(h) {
  if (h === null) return "tanpa tenggat";
  if (h < 0) return `lewat ${Math.abs(h).toFixed(1)} jam`;
  if (h < 1) return `sisa ${Math.round(h * 60)} menit`;
  if (h < 48) return `sisa ${h.toFixed(1)} jam`;
  return `sisa ${(h / 24).toFixed(1)} hari`;
}

export function formatDecalabsStatus(s) {
  const lines = ["DecaLabs — rewards (poin/level/streak + task terbuka)"];
  if (!s.latest) {
    lines.push(`  file state: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  lines.push(
    `  ${l.level ?? "level ?"} — ${l.points} poin` +
      `${l.pointsToNextLevel !== null ? ` (${l.pointsToNextLevel} ke level berikutnya)` : ""}` +
      `${l.badges ? `, badges ${l.badges}` : ""}` +
      `${l.streakWeeks !== null ? `, streak ${l.streakWeeks} minggu${l.streakAtRisk ? " BERISIKO (0 poin minggu ini)" : ""}` : ""}`,
  );
  lines.push(
    `  cek terakhir: ${l.lastCheck ?? "?"}${l.ageHours !== null ? ` (${l.ageHours.toFixed(1)} jam lalu${l.stale ? " — BASI" : ""})` : ""}` +
      ` — task: ${l.counts.open} terbuka / ${l.counts.done} selesai / ${l.counts.expired} expired / ${l.counts.inApp} in-app`,
  );
  for (const t of l.open) {
    lines.push(
      `  - [${t.paid ? "SKIP berbayar" : t.urgent ? "MENDESAK" : "terbuka"}] ${t.name}` +
        `${t.points !== null ? ` +${t.points}` : ""} (${fmtHours(t.hoursLeft)})`,
    );
  }
  return lines.join("\n");
}
