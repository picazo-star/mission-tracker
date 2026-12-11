// Status Loqua — airdrop mission: check-in harian +300 poin + 10 chat/hari
// di Global Chat sampai snapshot diumumkan.
// Modul ini read-only dan TIDAK menyentuh jaringan: status dibaca dari
// file run harian cron loqua-daily-auto
// (~/workspace/goals/loqua-airdrop-mission-daily-check-in-and-chat-until-snapshot/hidden_files/run-YYYY-MM-DD.md),
// yang ditulis cron setelah login Google/zkLogin + check-in + 10 chat
// terverifikasi di situs. Format baris run bervariasi antar hari, jadi
// parser menangani dua bentuk yang sudah muncul di lapangan:
//  - 8 Des: "Check-in: OK (+300)" + baris terpisah
//    "Cumulative Points: 2.700 | Total Check-ins: 9 Days | Total Invitations: 0"
//  - 9 Des: totals menempel di baris Check-in:
//    "Cumulative Points 2.700 → 3.000, Total Check-ins 9 → 10 Days."
// Chat TIDAK menambah poin terlihat (10 hari berturut-turut, per catatan
// run) — modul melaporkan itu apa adanya, bukan sebagai error.
// Akun: Google atestnet0@gmail.com ("Airdrop Testnet"), alamat Sui
// 0x7b61ce72f4d611fa4469a91589092eca8a4237a2df99164197ecfc4d4d834ba7.
// Status terakhir terverifikasi 9 Des 2026: 3.000 poin, 10 check-in,
// chat 10/10, belum ada pengumuman snapshot.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const LOQUA_SUI_ADDRESS =
  "0x7b61ce72f4d611fa4469a91589092eca8a4237a2df99164197ecfc4d4d834ba7";
export const LOQUA_CHECKIN_POINTS = 300;
export const LOQUA_DAILY_CHATS = 10;
export const LOQUA_RUN_DIR = join(
  homedir(),
  "workspace",
  "goals",
  "loqua-airdrop-mission-daily-check-in-and-chat-until-snapshot",
  "hidden_files",
);

// Angka Indonesia: titik = pemisah ribuan ("2.700" = 2700).
// Kembalikan Number atau null — tidak pernah throw.
export function parseIdPoints(text) {
  if (typeof text !== "string") return null;
  const n = Number(text.replace(/\./g, ""));
  return Number.isFinite(n) ? n : null;
}

// Ambil angka terakhir dari pola "X → Y" bila ada panah, kalau tidak X.
function lastOfArrow(match) {
  if (!match) return null;
  return parseIdPoints(match[2] ?? match[1]);
}

// Parse isi satu file run harian Loqua. Kembalikan objek status atau
// { error } — tidak pernah throw.
export function parseLoquaRun(text) {
  if (typeof text !== "string" || !text.trim()) return { error: "run kosong" };
  const header = text.match(/^# Loqua daily run — (\d{4}-\d{2}-\d{2}) \(hari ke-(\d+)\)/m);
  const points = lastOfArrow(
    text.match(/Cumulative Points:?\s*([\d.]+)(?:\s*→\s*([\d.]+))?/),
  );
  const checkIns = lastOfArrow(
    text.match(/Total Check-ins:?\s*(\d+)(?:\s*→\s*(\d+))?\s*Days?/),
  );
  const invitationsMatch = text.match(/Total Invitations:?\s*(\d+)/);
  const chatMatch = text.match(/Chat:\s*(\d+)\/(\d+)/);
  const checkInLine = text.match(/^- Check-in:.*$/m);
  const snapshotLine = text.match(/^- Snapshot:.*$/m);
  if (!header) return { error: "header run tidak ditemukan" };
  if (points === null) return { error: "Cumulative Points tidak ditemukan" };
  if (checkIns === null) return { error: "Total Check-ins tidak ditemukan" };
  return {
    date: header[1],
    day: Number(header[2]),
    points,
    checkIns,
    invitations: invitationsMatch ? Number(invitationsMatch[1]) : null,
    chatsSent: chatMatch ? Number(chatMatch[1]) : null,
    chatsTarget: chatMatch ? Number(chatMatch[2]) : LOQUA_DAILY_CHATS,
    checkInDone: checkInLine
      ? /Checked Today|OK \(\+300\)/.test(checkInLine[0])
      : null,
    snapshotAnnounced: snapshotLine
      ? !/belum ada pengumuman/.test(snapshotLine[0])
      : null,
  };
}

// Cari file run-YYYY-MM-DD.md terbaru di LOQUA_RUN_DIR dan parse.
// Kembalikan { file, ...status } atau { error } — tidak pernah throw.
export function readLatestLoquaRun(dir = LOQUA_RUN_DIR) {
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
  const parsed = parseLoquaRun(text);
  if (parsed.error) return parsed;
  return { file, ...parsed };
}

export function loquaStatus(dir) {
  const latest = readLatestLoquaRun(dir);
  if (latest.error) {
    return {
      suiAddress: LOQUA_SUI_ADDRESS,
      checkinPoints: LOQUA_CHECKIN_POINTS,
      dailyChats: LOQUA_DAILY_CHATS,
      latest: null,
      readError: latest.error,
      ok: false,
    };
  }
  return {
    suiAddress: LOQUA_SUI_ADDRESS,
    checkinPoints: LOQUA_CHECKIN_POINTS,
    dailyChats: LOQUA_DAILY_CHATS,
    latest,
    readError: null,
    // OK = run hari ini terbaca dan check-in + 10 chat tercatat.
    // Snapshot yang diumumkan BUKAN kegagalan — itu justru kabar yang
    // ditunggu (cron harian berhenti), jadi tidak menurunkan ok.
    ok:
      latest.checkInDone === true &&
      latest.chatsSent === latest.chatsTarget,
  };
}

export function formatLoquaStatus(s) {
  const lines = ["Loqua — check-in harian +300 poin + 10 chat/hari sampai snapshot"];
  lines.push(`  alamat Sui: ${s.suiAddress.slice(0, 8)}…${s.suiAddress.slice(-4)}`);
  if (!s.latest) {
    lines.push(`  run harian: tidak terbaca (${s.readError ?? "?"})`);
    return lines.join("\n");
  }
  const l = s.latest;
  lines.push(
    `  run terakhir: ${l.date} (hari ke-${l.day}, file ${l.file}) — ${l.points.toLocaleString("id-ID")} poin` +
      ` / ${l.checkIns} check-in / undangan ${l.invitations ?? "?"}`,
  );
  lines.push(
    `  check-in hari ini: ${l.checkInDone === true ? "SUDAH (+300)" : l.checkInDone === false ? "BELUM" : "?"}` +
      ` / chat: ${l.chatsSent ?? "?"}${l.chatsTarget ? `/${l.chatsTarget}` : ""}` +
      ` (chat tidak menambah poin terlihat)`,
  );
  lines.push(
    `  snapshot: ${l.snapshotAnnounced === true ? "DIUMUMKAN — hentikan klaim harian, laporkan ke Edy" : l.snapshotAnnounced === false ? "belum ada pengumuman" : "?"}`,
  );
  if (s.readError) lines.push(`  baca run: ${s.readError}`);
  return lines.join("\n");
}
