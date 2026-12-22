// Tes modul Crytex: parser baris run 6 jam sintetis (bukan file memori
// asli, supaya suite tidak merah hanya karena rutinitas berjalan).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseCrytexRunLine,
  summarizeCrytexRuns,
  crytexStatus,
  formatCrytexStatus,
} from "../src/crytex.js";

const NOW = new Date("2026-12-22T03:00:00Z"); // 10:00 WIB

const RUN_21 =
  "- Crytex run 6 jam 21 Des ~16:27–16:29 WIB (cron crytex-6h-auto): klaim stake 15,19 CTX berhasil (\"Reward claimed\"), 2 spin gratis Mystery Box menang 7,00 CTX + $0,08. Stake ulang 22 CTX ditolak: \"Minimum staking amount is 1,000 CTX.\" Saldo akhir: USD bebas $2,28, CTX bebas 22,95, staking 4.463 CTX, total claimed 15,19 CTX. Withdraw belum (di bawah 10). Tanpa deposit/pembayaran/KYC.";
const RUN_22 =
  "- Crytex run 6 jam 22 Des ~04:30 WIB (cron crytex-6h-auto): klaim stake 15,20 CTX berhasil, 2 spin gratis Mystery Box menang 5,50 CTX + $0,10. Saldo akhir: USD bebas $2,38, CTX bebas 43,65, staking 4.463 CTX, total claimed 30,39 CTX.";

describe("parseCrytexRunLine", () => {
  it("memparse klaim/box/saldo format Indonesia", () => {
    const r = parseCrytexRunLine("2026-12-21", RUN_21);
    assert.equal(r.claimedCtx, 15.19);
    assert.equal(r.boxCtx, 7);
    assert.equal(r.boxUsd, 0.08);
    assert.equal(r.freeUsd, 2.28);
    assert.equal(r.freeCtx, 22.95);
    assert.equal(r.stakedCtx, 4463);
    assert.equal(r.totalClaimedCtx, 15.19);
  });

  it("melewati baris turunan dan baris bukan run Crytex", () => {
    assert.equal(
      parseCrytexRunLine(
        "2026-12-21",
        "- [fact|medium] Crytex 6-hour run 21 Dec 2026: claimed 15.19 CTX, $2.28 free USD.",
      ),
      null,
    );
    assert.equal(parseCrytexRunLine("2026-12-21", "- Aura saja"), null);
    assert.equal(parseCrytexRunLine("2026-12-21", undefined), null);
    // Baris run tanpa saldo akhir tidak dihitung.
    assert.equal(parseCrytexRunLine("2026-12-21", "- Crytex run gagal login"), null);
  });
});

describe("summarizeCrytexRuns", () => {
  it("run terakhir + total tercatat", () => {
    const s = summarizeCrytexRuns([
      parseCrytexRunLine("2026-12-22", RUN_22),
      parseCrytexRunLine("2026-12-21", RUN_21),
    ]);
    assert.equal(s.latest.date, "2026-12-22");
    assert.equal(s.recordedClaimedCtx, 15.19 + 15.2);
    assert.equal(s.recordedBoxUsd, 0.08 + 0.1);
  });

  it("daftar kosong -> null", () => {
    assert.equal(summarizeCrytexRuns([]), null);
  });
});

describe("crytexStatus + format", () => {
  function dirWith(files) {
    const dir = mkdtempSync(join(tmpdir(), "crytex-"));
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(dir, name), text);
    return dir;
  }

  it("run hari ini: ok, ambang belum tercapai ditandai apa adanya", () => {
    const dir = dirWith({
      "2026-12-21.md": `# 21 Des\n${RUN_21}\n- [fact|medium] Crytex turunan\n`,
      "2026-12-22.md": `# 22 Des\n${RUN_22}\n`,
    });
    const s = crytexStatus(dir, NOW);
    assert.equal(s.ok, true);
    assert.equal(s.latest.ranToday, true);
    assert.equal(s.latest.runs.length, 2);
    assert.equal(s.latest.restakeReady, false);
    assert.equal(s.latest.withdrawReady, false);
    const out = formatCrytexStatus(s);
    assert.match(out, /USD bebas \$2,38, CTX bebas 43,65, staking 4\.463 CTX/);
    assert.match(out, /withdraw belum/);
  });

  it("ambang stake ulang/withdraw tercapai terdeteksi", () => {
    const dir = dirWith({
      "2026-12-22.md":
        "- Crytex run 6 jam 22 Des: klaim stake 20,00 CTX berhasil. Saldo akhir: USD bebas $10,50, CTX bebas 1.020,00, staking 4.463 CTX, total claimed 50,39 CTX.\n",
    });
    const s = crytexStatus(dir, NOW);
    assert.equal(s.latest.restakeReady, true);
    assert.equal(s.latest.withdrawReady, true);
    assert.match(formatCrytexStatus(s), /withdraw SIAP/);
  });

  it("menandai basi bila run terakhir >= 2 hari lalu", () => {
    const dir = dirWith({ "2026-12-20.md": `${RUN_21}\n` });
    const s = crytexStatus(dir, NOW);
    assert.equal(s.latest.stale, true);
    assert.equal(s.ok, false);
    assert.match(formatCrytexStatus(s), /BASI/);
  });

  it("tanpa catatan run -> ok false, format tetap rapi", () => {
    const s = crytexStatus(dirWith({ "2026-12-22.md": "- Aura saja\n" }), NOW);
    assert.equal(s.ok, false);
    assert.match(formatCrytexStatus(s), /tidak terbaca/);
  });
});
