// Tes modul Xcroll: parser baris run sintetis (bukan file memori asli).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseXcrollRunLine,
  summarizeXcrollRuns,
  xcrollStatus,
  formatXcrollStatus,
} from "../src/xcroll.js";

const NOW = new Date("2026-12-24T03:00:00Z"); // 10:00 WIB

const RUN_24 =
  "- Xcroll harian 24 Des 2026 (cron 08:49 WIB): akun terverifikasi, poin 460P -> 480P (+20), misi 3/13 -> 5/13. Selesai run ini: check-in web Day 2/14 (+10P), Like today's post (+5P) & Repost today's post (+5P) via klik-link + Verify tanpa aksi X. Season 1 tampil Ends Jan 4, 2027, tidak ada pengumuman snapshot. Terblokir: Reply today's post +20P (10x Verify tetap tidak menemukan reply — perlu reply Edy sendiri), Telegram daily message +10P (link hanya pratinjau t.me, Telegram Web belum login — langkah Edy), app 0/4 (Earn 20 WP 0/20 — hanya app), onchain daily check-in +60P & vote poll +40P: dialog \"No wallet found — Install a browser wallet to continue.\"";

describe("parseXcrollRunLine", () => {
  it("memparse poin/misi sesudah panah + check-in + terblokir", () => {
    const r = parseXcrollRunLine("2026-12-24", RUN_24);
    assert.equal(r.points, 480);
    assert.equal(r.missionsDone, 5);
    assert.equal(r.missionsTotal, 13);
    assert.equal(r.checkInDay, 2);
    assert.equal(r.checkInTotal, 14);
    assert.equal(r.replyBlocked, true);
    assert.equal(r.telegramBlocked, true);
    assert.equal(r.appBlocked, true);
    assert.equal(r.onchainBlocked, true);
    assert.equal(r.snapshotAnnounced, false);
  });

  it("melewati baris turunan dan baris bukan run harian", () => {
    assert.equal(
      parseXcrollRunLine("2026-12-24", "- [fact|high] Xcroll poin 480P, misi 5/13."),
      null,
    );
    assert.equal(parseXcrollRunLine("2026-12-24", "- Aura saja"), null);
    assert.equal(parseXcrollRunLine("2026-12-24", undefined), null);
    assert.equal(parseXcrollRunLine("2026-12-24", "- Xcroll harian gagal login"), null);
  });

  it("snapshot diumumkan terdeteksi, negasi tidak", () => {
    const r = parseXcrollRunLine(
      "2026-12-24",
      "- Xcroll harian: poin 480P, misi 5/13, snapshot diumumkan hari ini.",
    );
    assert.equal(r.snapshotAnnounced, true);
  });
});

describe("summarizeXcrollRuns", () => {
  it("run terakhir + selisih poin", () => {
    const s = summarizeXcrollRuns([
      parseXcrollRunLine("2026-12-24", RUN_24),
      parseXcrollRunLine(
        "2026-12-23",
        "- Xcroll harian 23 Des 2026: poin 460P, misi 9/13, check-in web Day 1/14.",
      ),
    ]);
    assert.equal(s.latest.date, "2026-12-24");
    assert.equal(s.pointsDelta, 20);
  });

  it("daftar kosong -> null", () => {
    assert.equal(summarizeXcrollRuns([]), null);
  });
});

describe("xcrollStatus + format", () => {
  function dirWith(files) {
    const dir = mkdtempSync(join(tmpdir(), "xcroll-"));
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(dir, name), text);
    return dir;
  }

  it("run hari ini: ok, terblokir ditandai apa adanya", () => {
    const dir = dirWith({
      "2026-12-23.md":
        "- Xcroll harian 23 Des 2026: poin 460P, misi 9/13, check-in web Day 1/14.\n",
      "2026-12-24.md": `# 24 Des\n${RUN_24}\n`,
    });
    const s = xcrollStatus(dir, NOW);
    assert.equal(s.ok, true);
    assert.equal(s.latest.ranToday, true);
    const out = formatXcrollStatus(s);
    assert.match(out, /poin 480P \(\+20 dari run sebelumnya\), misi 5\/13, check-in web Day 2\/14/);
    assert.match(out, /terblokir run terakhir: reply X harian/);
    assert.match(out, /akhir season belum pasti/);
  });

  it("menandai basi bila run terakhir >= 2 hari lalu", () => {
    const s = xcrollStatus(dirWith({ "2026-12-22.md": `${RUN_24}\n` }), NOW);
    assert.equal(s.latest.stale, true);
    assert.equal(s.ok, false);
    assert.match(formatXcrollStatus(s), /BASI/);
  });

  it("tanpa catatan run -> ok false, format tetap rapi", () => {
    const s = xcrollStatus(dirWith({ "2026-12-24.md": "- Aura saja\n" }), NOW);
    assert.equal(s.ok, false);
    assert.match(formatXcrollStatus(s), /tidak terbaca/);
  });
});
