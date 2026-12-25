// Tes modul Seasons: parser baris run sintetis (bukan file memori asli).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseSeasonsRunLine,
  summarizeSeasonsRuns,
  seasonsStatus,
  formatSeasonsStatus,
} from "../src/seasons.js";

const NOW = new Date("2026-12-25T03:00:00Z"); // 10:00 WIB

const RUN_OK =
  "- Seasons check-in 23 Des 2026 BERHASIL: streak 7 hari, reward hari ini +12 $SEAS, total terkumpul 18 $SEAS (tidak diklaim; claims on hold), tidak ada pengumuman snapshot/akhir musim.";
const RUN_FAIL =
  "- Seasons check-in 24 Des 2026 BELUM tercatat: dua browser task gagal Cloudflare Turnstile berulang kali; streak tetap 7 hari, Christmas Eve bonus +2 $SEAS belum diterima, total 18 $SEAS ready to claim (tidak diklaim). Tidak ada pengumuman snapshot; Edy perlu check-in manual di browser biasa.";

describe("parseSeasonsRunLine", () => {
  it("memparse run berhasil: streak/reward/total/on hold", () => {
    const r = parseSeasonsRunLine("2026-12-23", RUN_OK);
    assert.equal(r.streak, 7);
    assert.equal(r.todayReward, 12);
    assert.equal(r.totalSeas, 18);
    assert.equal(r.checkInOk, true);
    assert.equal(r.checkInFailed, false);
    assert.equal(r.onHold, true);
    assert.equal(r.snapshotAnnounced, false);
  });

  it("bonus belum diterima bukan reward hari ini; gagal + manual terdeteksi", () => {
    const r = parseSeasonsRunLine("2026-12-24", RUN_FAIL);
    assert.equal(r.streak, 7);
    assert.equal(r.todayReward, null);
    assert.equal(r.pendingBonus, 2);
    assert.equal(r.totalSeas, 18);
    assert.equal(r.claimableSeas, 18);
    assert.equal(r.checkInOk, false);
    assert.equal(r.checkInFailed, true);
    assert.equal(r.manualNeeded, true);
  });

  it("melewati baris turunan dan baris bukan run Seasons", () => {
    assert.equal(
      parseSeasonsRunLine("2026-12-24", "- [event|high] Seasons streak 7 hari, total 20 $SEAS."),
      null,
    );
    assert.equal(parseSeasonsRunLine("2026-12-24", "- Aura saja"), null);
    assert.equal(parseSeasonsRunLine("2026-12-24", undefined), null);
    assert.equal(parseSeasonsRunLine("2026-12-24", "- Seasons disebut sekilas"), null);
  });

  it("baris [event] check-in manual menimpa run gagal tanggal sama", () => {
    const manual = parseSeasonsRunLine(
      "2026-12-24",
      "- [event|high] On 24 Dec 2026 evening Edy manually completed the Seasons check-in after the automated Turnstile attempts failed; his screenshots showed total earned 20 $SEAS with 19 $SEAS claimable but on hold because his wallet is under review by the Seasons team, so no claim was completed.",
    );
    assert.equal(manual.checkInOk, true);
    assert.equal(manual.manualDone, true);
    assert.equal(manual.totalSeas, 20);
    assert.equal(manual.claimableSeas, 19);
    assert.equal(manual.onHold, true);
    assert.equal(manual.underReview, true);
    const s = summarizeSeasonsRuns([
      parseSeasonsRunLine("2026-12-23", RUN_OK),
      parseSeasonsRunLine("2026-12-24", RUN_FAIL),
      manual,
    ]);
    assert.equal(s.runs.length, 2);
    assert.equal(s.latest.totalSeas, 20);
    assert.equal(s.latest.streak, 7); // diwarisi run sebelumnya
    assert.equal(s.totalDelta, 2);
  });

  it("snapshot diumumkan terdeteksi, negasi tidak", () => {
    const r = parseSeasonsRunLine(
      "2026-12-25",
      "- Seasons check-in berhasil: streak 8 hari, total 25 $SEAS, snapshot diumumkan hari ini.",
    );
    assert.equal(r.snapshotAnnounced, true);
  });
});

describe("summarizeSeasonsRuns", () => {
  it("run terakhir + selisih total", () => {
    const s = summarizeSeasonsRuns([
      parseSeasonsRunLine("2026-12-23", RUN_OK),
      parseSeasonsRunLine(
        "2026-12-22",
        "- Seasons 22 Des 2026: check-in Holiday BERHASIL, streak 6 hari, +1 $SEAS hari ini, total terkumpul 6 $SEAS (klaim dialog 5 $SEAS waiting, claims on hold).",
      ),
    ]);
    assert.equal(s.latest.date, "2026-12-23");
    assert.equal(s.totalDelta, 12);
    assert.equal(s.runs[0].claimableSeas, 5);
  });

  it("daftar kosong -> null", () => {
    assert.equal(summarizeSeasonsRuns([]), null);
  });
});

describe("seasonsStatus + format", () => {
  function dirWith(files) {
    const dir = mkdtempSync(join(tmpdir(), "seasons-"));
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(dir, name), text);
    return dir;
  }

  it("run gagal kemarin tanpa manual: ok false, manual + on hold ditandai", () => {
    const dir = dirWith({
      "2026-12-23.md": `${RUN_OK}\n`,
      "2026-12-24.md": `# 24 Des\n${RUN_FAIL}\n`,
    });
    const s = seasonsStatus(dir, NOW);
    assert.equal(s.ok, false);
    assert.equal(s.latest.stale, false);
    const out = formatSeasonsStatus(s);
    assert.match(out, /BELUM tercatat \(gagal Turnstile\) — Edy perlu check-in manual/);
    assert.match(out, /bonus \+2 \$SEAS belum diterima/);
    assert.match(out, /double rewards 25 Des 2026–2 Jan 2027/);
  });

  it("menandai basi bila run terakhir >= 2 hari lalu", () => {
    const s = seasonsStatus(dirWith({ "2026-12-23.md": `${RUN_OK}\n` }), NOW);
    assert.equal(s.latest.stale, true);
    assert.equal(s.ok, false);
    assert.match(formatSeasonsStatus(s), /BASI/);
  });

  it("tanpa catatan run -> ok false, format tetap rapi", () => {
    const s = seasonsStatus(dirWith({ "2026-12-25.md": "- Aura saja\n" }), NOW);
    assert.equal(s.ok, false);
    assert.match(formatSeasonsStatus(s), /tidak terbaca/);
  });
});
