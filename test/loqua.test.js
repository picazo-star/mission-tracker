// Uji modul Loqua: parse file run harian (dua format lapangan) + status
// dari file run terbaru + format status.
// Murni unit test — tidak menyentuh jaringan. Tes "live" memakai direktori
// sementara berisi teks run contoh (bukan file run asli di workspace):
// file run asli berubah tiap hari dan bisa berisi run gagal (mis. 11 Des
// 2026 gagal login, tanpa Cumulative Points) — suite tidak boleh merah
// hanya karena rutinitas harian berjalan. Tes CLI memakai status live
// apa adanya: exit 0 bila ok, 1 bila run terbaru gagal.
// Jalankan: npm test

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import {
  LOQUA_SUI_ADDRESS,
  LOQUA_CHECKIN_POINTS,
  LOQUA_DAILY_CHATS,
  parseIdPoints,
  parseLoquaRun,
  readLatestLoquaRun,
  loquaStatus,
  formatLoquaStatus,
} from "../src/loqua.js";

const run = promisify(execFile);
const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "index.js");

// Teks asli run 9 Des 2026 (hari ke-10), dipotong di bagian anomali.
const SAMPLE_RUN_9DES =
  "# Loqua daily run — 2026-12-09 (hari ke-10)\n" +
  "- Run: 08:20–08:23 WIB, browser-task:632334ef-e056-5fe8-a2bd-545617f7a55b\n" +
  '- Login: OK (sesi Google/zkLogin masih aktif, header "A7 0x7b61...4ba7"; tanpa kode/2FA)\n' +
  '- Snapshot: belum ada pengumuman (beranda loqua.net + pencarian "snapshot"/"airdrop" di Docs loqua.gitbook.io = no results)\n' +
  '- Check-in: SUDAH "Checked Today" saat panel pertama kali dimuat 08:20 WIB — TIDAK ada klik Check In baru pada sesi ini. Cumulative Points 2.700 → 3.000, Total Check-ins 9 → 10 Days.\n' +
  '- Chat: 10/10 terhitung "MY" (08:21–08:23 WIB, tanpa kegagalan kirim)\n' +
  "- Total Invitations: 0\n" +
  "- Catatan: chat tetap tidak menambah poin terlihat (hari ke-10 berturut-turut)\n";

// Teks asli run 8 Des 2026 (hari ke-9) — format lama, totals di baris terpisah.
const SAMPLE_RUN_8DES =
  "# Loqua daily run — 2026-12-08 (hari ke-9)\n" +
  "- Run: 15:00–15:04 WIB, recovery run\n" +
  '- Snapshot: belum ada pengumuman (Docs loqua.gitbook.io, pencarian "snapshot" = no results)\n' +
  "- Check-in: OK (+300)\n" +
  "- Chat: 10/10 terhitung \"MY\" (15:01–15:04 WIB)\n" +
  "- Cumulative Points: 2.700 | Total Check-ins: 9 Days | Total Invitations: 0\n";

describe("Loqua", () => {
  // Direktori run contoh (8 + 9 Des) — dipakai tes status/format supaya
  // hasilnya deterministik walau file run asli terus bertambah.
  let runDir;
  before(async () => {
    runDir = await mkdtemp(join(tmpdir(), "loqua-runs-"));
    await writeFile(join(runDir, "run-2026-12-08.md"), SAMPLE_RUN_8DES, "utf8");
    await writeFile(join(runDir, "run-2026-12-09.md"), SAMPLE_RUN_9DES, "utf8");
  });
  after(async () => {
    await rm(runDir, { recursive: true, force: true });
  });

  it("konstanta: alamat Sui + 300 poin/check-in + 10 chat/hari", () => {
    assert.match(LOQUA_SUI_ADDRESS, /^0x[0-9a-f]{64}$/);
    assert.equal(LOQUA_CHECKIN_POINTS, 300);
    assert.equal(LOQUA_DAILY_CHATS, 10);
  });

  it("parseIdPoints: titik ribuan Indonesia", () => {
    assert.equal(parseIdPoints("2.700"), 2700);
    assert.equal(parseIdPoints("3.000"), 3000);
    assert.equal(parseIdPoints("10"), 10);
    assert.equal(parseIdPoints("bukan-angka"), null);
    assert.equal(parseIdPoints(null), null);
  });

  it("parse run 9 Des: panah → ambil angka terakhir", () => {
    const s = parseLoquaRun(SAMPLE_RUN_9DES);
    assert.equal(s.error, undefined);
    assert.equal(s.date, "2026-12-09");
    assert.equal(s.day, 10);
    assert.equal(s.points, 3000);
    assert.equal(s.checkIns, 10);
    assert.equal(s.invitations, 0);
    assert.equal(s.chatsSent, 10);
    assert.equal(s.chatsTarget, 10);
    assert.equal(s.checkInDone, true);
    assert.equal(s.snapshotAnnounced, false);
  });

  it("parse run 8 Des: format lama, totals di baris terpisah", () => {
    const s = parseLoquaRun(SAMPLE_RUN_8DES);
    assert.equal(s.error, undefined);
    assert.equal(s.date, "2026-12-08");
    assert.equal(s.day, 9);
    assert.equal(s.points, 2700);
    assert.equal(s.checkIns, 9);
    assert.equal(s.invitations, 0);
    assert.equal(s.chatsSent, 10);
    assert.equal(s.checkInDone, true);
    assert.equal(s.snapshotAnnounced, false);
  });

  it("parse gagal: header hilang / totals hilang", () => {
    assert.equal(parseLoquaRun("").error, "run kosong");
    assert.equal(
      parseLoquaRun("# Loqua daily run — 2026-12-09 (hari ke-10)\n- Chat: 10/10\n").error,
      "Cumulative Points tidak ditemukan",
    );
    assert.equal(
      parseLoquaRun("- Cumulative Points: 3.000 | Total Check-ins: 10 Days\n").error,
      "header run tidak ditemukan",
    );
  });

  it("snapshot diumumkan terbaca true (bukan kegagalan)", () => {
    const s = parseLoquaRun(
      SAMPLE_RUN_9DES.replace(
        "belum ada pengumuman",
        "DIUMUMKAN hari ini — snapshot 15 Des 2026",
      ),
    );
    assert.equal(s.snapshotAnnounced, true);
  });

  it("readLatestLoquaRun: file run terbaru 9 Des terbaca dari direktori yang diberikan", () => {
    const s = readLatestLoquaRun(runDir);
    assert.equal(s.error, undefined);
    assert.equal(s.file, "run-2026-12-09.md");
    assert.equal(s.points, 3000);
    assert.equal(s.checkIns, 10);
  });

  it("readLatestLoquaRun: run gagal login (tanpa Cumulative Points) dilaporkan sebagai error", async () => {
    const badDir = await mkdtemp(join(tmpdir(), "loqua-bad-"));
    try {
      // Teks asli run 11 Des 2026 (hari ke-11) — GAGAL LOGIN.
      await writeFile(
        join(badDir, "run-2026-12-11.md"),
        "# Loqua daily run — 2026-12-11 (hari ke-11) — GAGAL LOGIN\n" +
          "- Login: GAGAL — sesi Google/zkLogin sebelumnya sudah tidak aktif\n" +
          "- Snapshot: BELUM ada pengumuman\n" +
          "- Check-in: TIDAK dilakukan (login prasyarat). Chat: 0/10.\n",
        "utf8",
      );
      assert.equal(
        readLatestLoquaRun(badDir).error,
        "Cumulative Points tidak ditemukan",
      );
    } finally {
      await rm(badDir, { recursive: true, force: true });
    }
  });

  it("loquaStatus (dari direktori yang diberikan): ok, 3000 poin / 10 check-in", () => {
    const s = loquaStatus(runDir);
    assert.equal(s.ok, true);
    assert.equal(s.latest.points, 3000);
    assert.equal(s.latest.checkIns, 10);
    assert.equal(s.latest.snapshotAnnounced, false);
  });

  it("formatLoquaStatus: memuat poin, check-in, chat, dan status snapshot", () => {
    const out = formatLoquaStatus(loquaStatus(runDir));
    assert.match(out, /3\.000 poin/);
    assert.match(out, /10 check-in/);
    assert.match(out, /chat: 10\/10/);
    assert.match(out, /belum ada pengumuman/);
  });

  it("CLI 'loqua' jalan, exit code sesuai status live", async () => {
    const s = loquaStatus();
    try {
      const { stdout } = await run(process.execPath, [CLI, "loqua"]);
      assert.equal(s.ok, true);
      assert.match(stdout, /Loqua/);
    } catch (e) {
      assert.equal(s.ok, false);
      assert.equal(e.code, 1);
      assert.match(e.stdout ?? "", /Loqua/);
    }
  });
});
