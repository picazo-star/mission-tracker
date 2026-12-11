// Status MetaFishtank — misi drawfish harian: tugas + tank, FP, dan
// valid days menuju airdrop Season 2 (berakhir 16 Des 2026).
// Modul ini read-only dan TIDAK menyentuh jaringan: status dibaca dari
// file run harian cron metafishtank-daily-routine
// (~/workspace/goals/metafishtank-drawfish-harian-otomatis/hidden_files/run-YYYY-MM-DD.md),
// yang ditulis cron setelah login + tugas harian + klaim tank terverifikasi
// di situs. Baris FINAL adalah sumber kebenaran; baris start dipakai
// sebagai konteks awal hari itu.
// Format FINAL (stabil sejak 16 Nov):
//   - FINAL: validDay=true validDays=23 fpToday=50 taskFp=50 tankFp=300 settled=true | care=true patrol=false quiz=20/20 shareGuard=0/20 neighbor=true | balance=4430 seasonEarned=7430
// Patrol gagal terus-menerus di server (status 422) — dilaporkan apa adanya,
// bukan sebagai error modul; cron mencoba lagi besok.
// Akun: EOA testnet 0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b ("picazo.ai").
// Airdrop butuh 14 valid days — sudah terlampaui (24 pada 10 Des 2026).
// Status terakhir terverifikasi 10 Des 2026: validDay=true, validDays=24,
// FP hari ini 50 (tugas 50 + tank 200), saldo 4.680 FP, season 7.680 FP.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const METAFISHTANK_WALLET =
  "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";
export const METAFISHTANK_VALID_DAYS_TARGET = 14;
export const METAFISHTANK_SEASON_END = "2026-12-16";
export const METAFISHTANK_RUN_DIR = join(
  homedir(),
  "workspace",
  "goals",
  "metafishtank-drawfish-harian-otomatis",
  "hidden_files",
);

// Sisa hari Season 2 dari tanggal run (YYYY-MM-DD) sampai 16 Des 2026.
// Kembalikan Number (>= 0) atau null bila tanggal tidak bisa diparse.
export function seasonDaysLeft(runDate) {
  if (typeof runDate !== "string") return null;
  const run = new Date(`${runDate}T00:00:00Z`);
  const end = new Date(`${METAFISHTANK_SEASON_END}T00:00:00Z`);
  if (Number.isNaN(run.getTime()) || Number.isNaN(end.getTime())) return null;
  return Math.round((end.getTime() - run.getTime()) / 86400000);
}

// Parse "20/20" menjadi { done, total } atau null — tidak pernah throw.
export function parseScore(text) {
  if (typeof text !== "string") return null;
  const m = text.match(/^(\d+)\/(\d+)$/);
  if (!m) return null;
  return { done: Number(m[1]), total: Number(m[2]) };
}

// Parse isi satu file run harian MetaFishtank.
// Kembalikan objek status atau { error } — tidak pernah throw.
export function parseMetaFishtankRun(text) {
  if (typeof text !== "string" || !text.trim()) return { error: "run kosong" };
  const header = text.match(/^# MetaFishtank daily run (\d{4}-\d{2}-\d{2})/m);
  if (!header) return { error: "header run tidak ditemukan" };
  const finalLine = text.match(/^- FINAL: (.*)$/m);
  if (!finalLine) return { error: "baris FINAL tidak ditemukan" };
  const f = finalLine[1];

  const pick = (re) => {
    const m = f.match(re);
    return m ? m[1] : null;
  };
  const bool = (v) => (v === "true" ? true : v === "false" ? false : null);
  const num = (v) => {
    if (v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const validDay = bool(pick(/validDay=(true|false)/));
  const validDays = num(pick(/validDays=(\d+)/));
  const fpToday = num(pick(/fpToday=(\d+)/));
  const taskFp = num(pick(/taskFp=(\d+)/));
  const tankFp = num(pick(/tankFp=(\d+)/));
  const settled = bool(pick(/settled=(true|false)/));
  const care = bool(pick(/care=(true|false)/));
  const patrol = bool(pick(/patrol=(true|false)/));
  const quiz = parseScore(pick(/quiz=(\d+\/\d+)/));
  const shareGuard = parseScore(pick(/shareGuard=(\d+\/\d+)/));
  const neighbor = bool(pick(/neighbor=(true|false)/));
  const balance = num(pick(/balance=(\d+)/));
  const seasonEarned = num(pick(/seasonEarned=(\d+)/));

  if (validDay === null) return { error: "validDay tidak ditemukan di FINAL" };
  if (validDays === null) return { error: "validDays tidak ditemukan di FINAL" };
  if (balance === null) return { error: "balance tidak ditemukan di FINAL" };

  return {
    date: header[1],
    validDay,
    validDays,
    fpToday,
    taskFp,
    tankFp,
    settled,
    care,
    patrol,
    quiz,
    shareGuard,
    neighbor,
    balance,
    seasonEarned,
    daysLeft: seasonDaysLeft(header[1]),
  };
}

// Cari file run-YYYY-MM-DD.md terbaru di METAFISHTANK_RUN_DIR dan parse.
// Kembalikan { file, ...status } atau { error } — tidak pernah throw.
export function readLatestMetaFishtankRun(dir = METAFISHTANK_RUN_DIR) {
  let names;
  try {
    names = readdirSync(dir).filter((n) => /^run-\d{4}-\d{2}-\d{2}\.md$/.test(n));
  } catch (e) {
    return { error: e.code === "ENOENT" ? "direktori run tidak ada" : (e.message ?? String(e)) };
  }
  if (!names.length) return { error: "tidak ada file run harian" };
  names.sort();
  const file = names[names.length - 1];
  let text;
  try {
    text = readFileSync(join(dir, file), "utf8");
  } catch (e) {
    return { error: e.message ?? String(e) };
  }
  const parsed = parseMetaFishtankRun(text);
  if (parsed.error) return parsed;
  return { file, ...parsed };
}

export function metafishtankStatus(dir) {
  const latest = readLatestMetaFishtankRun(dir);
  if (latest.error) {
    return {
      wallet: METAFISHTANK_WALLET,
      validDaysTarget: METAFISHTANK_VALID_DAYS_TARGET,
      seasonEnd: METAFISHTANK_SEASON_END,
      latest: null,
      readError: latest.error,
      ok: false,
    };
  }
  return {
    wallet: METAFISHTANK_WALLET,
    validDaysTarget: METAFISHTANK_VALID_DAYS_TARGET,
    seasonEnd: METAFISHTANK_SEASON_END,
    latest,
    readError: null,
    // OK = hari ini valid dan FP sudah settled (masuk saldo).
    // Patrol yang gagal di server BUKAN kegagalan modul — cron mencoba
    // lagi besok, dan validDay tetap bisa tercapai tanpa patrol.
    ok: latest.validDay === true && latest.settled === true,
  };
}

export function formatMetaFishtankStatus(s) {
  const lines = ["MetaFishtank — drawfish harian (FP + valid days, Season 2 s.d. 16 Des 2026)"];
  lines.push(`  wallet: ${s.wallet.slice(0, 8)}…${s.wallet.slice(-4)}`);
  if (!s.latest) {
    lines.push(`  run harian: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  lines.push(
    `  run terakhir: ${l.date} (file ${l.file}) — hari ${l.validDay ? "VALID" : "TIDAK VALID"}` +
      `, valid days ${l.validDays}/${s.validDaysTarget} (syarat airdrop)` +
      `${l.daysLeft !== null ? `, Season 2 berakhir ${l.daysLeft} hari lagi` : ""}`,
  );
  lines.push(
    `  FP hari ini: ${l.fpToday ?? "?"} (tugas ${l.taskFp ?? "?"} + tank ${l.tankFp ?? "?"})` +
      ` — saldo ${l.balance.toLocaleString("id-ID")} FP / season ${l.seasonEarned?.toLocaleString("id-ID") ?? "?"} FP`,
  );
  const quizText = l.quiz ? `${l.quiz.done}/${l.quiz.total}` : "?";
  lines.push(
    `  tugas: care ${l.care === true ? "OK" : l.care === false ? "gagal" : "?"} / ` +
      `patrol ${l.patrol === true ? "OK" : l.patrol === false ? "gagal (server 422, coba lagi besok)" : "?"} / ` +
      `kuis ${quizText} / neighbor ${l.neighbor === true ? "OK" : l.neighbor === false ? "gagal" : "?"}`,
  );
  if (s.readError) lines.push(`  baca run: ${s.readError}`);
  return lines.join("\n");
}
