// Uji modul MetaFishtank: parse file run harian (format FINAL) + status
// dari file run terbaru + format status.
// Murni unit test — tidak menyentuh jaringan; status live dibaca dari
// file run lokal yang sudah ada (bukan dari situs MetaFishtank).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  METAFISHTANK_WALLET,
  METAFISHTANK_VALID_DAYS_TARGET,
  METAFISHTANK_SEASON_END,
  seasonDaysLeft,
  parseScore,
  parseMetaFishtankRun,
  readLatestMetaFishtankRun,
  metafishtankStatus,
  formatMetaFishtankStatus,
} from "../src/metafishtank.js";

const run = promisify(execFile);
const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "index.js");

// Teks asli run 10 Des 2026 (hari ke-24), dipotong di bagian klaim slot.
const SAMPLE_RUN_10DES =
  "# MetaFishtank daily run 2026-12-10\n" +
  "\n" +
  "- signed in as 0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b (newUser=false)\n" +
  "- start: date=2026-12-10 validDay=false validDays=23 fpToday=0\n" +
  '- patrol fix: {"status":422}\n' +
  '- feed own picazo.ai #3: {"satiety":100,"pointsAwarded":20,"status":200}\n' +
  "- minigame start: challenge=cmxgu9gi700cwaevatt98enye attempt=1/3; waiting 45s (speed guard)\n" +
  '- minigame submit: {"correct":3,"total":3,"passed":true,"fp":20,"status":200}\n' +
  '- neighbor feed @Sanguan sanguan.ai #2: {"kind":"neighbor","pointsAwarded":10,"status":200}\n' +
  "- FINAL: validDay=true validDays=24 fpToday=50 taskFp=50 tankFp=200 settled=true | care=true patrol=false quiz=20/20 shareGuard=0/20 neighbor=true | balance=4680 seasonEarned=7680\n";

// Teks asli run 9 Des 2026 (hari ke-23) — tankFp berbeda (300).
const SAMPLE_RUN_9DES =
  "# MetaFishtank daily run 2026-12-09\n" +
  "\n" +
  "- signed in as 0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b (newUser=false)\n" +
  "- start: date=2026-12-09 validDay=false validDays=22 fpToday=0\n" +
  '- patrol fix: {"status":422}\n' +
  "- FINAL: validDay=true validDays=23 fpToday=50 taskFp=50 tankFp=300 settled=true | care=true patrol=false quiz=20/20 shareGuard=0/20 neighbor=true | balance=4430 seasonEarned=7430\n";

describe("seasonDaysLeft", () => {
  it("menghitung sisa hari sampai 16 Des 2026", () => {
    assert.equal(seasonDaysLeft("2026-12-10"), 6);
    assert.equal(seasonDaysLeft("2026-12-16"), 0);
    assert.equal(seasonDaysLeft("2026-12-09"), 7);
  });
  it("null untuk tanggal tidak valid", () => {
    assert.equal(seasonDaysLeft("bukan-tanggal"), null);
    assert.equal(seasonDaysLeft(null), null);
  });
});

describe("parseScore", () => {
  it("parse 20/20", () => {
    assert.deepEqual(parseScore("20/20"), { done: 20, total: 20 });
    assert.deepEqual(parseScore("0/20"), { done: 0, total: 20 });
  });
  it("null untuk format lain", () => {
    assert.equal(parseScore("20"), null);
    assert.equal(parseScore(null), null);
  });
});

describe("parseMetaFishtankRun", () => {
  it("parse run 10 Des: valid, 24 hari, saldo 4680", () => {
    const s = parseMetaFishtankRun(SAMPLE_RUN_10DES);
    assert.equal(s.error, undefined);
    assert.equal(s.date, "2026-12-10");
    assert.equal(s.validDay, true);
    assert.equal(s.validDays, 24);
    assert.equal(s.fpToday, 50);
    assert.equal(s.taskFp, 50);
    assert.equal(s.tankFp, 200);
    assert.equal(s.settled, true);
    assert.equal(s.care, true);
    assert.equal(s.patrol, false);
    assert.deepEqual(s.quiz, { done: 20, total: 20 });
    assert.deepEqual(s.shareGuard, { done: 0, total: 20 });
    assert.equal(s.neighbor, true);
    assert.equal(s.balance, 4680);
    assert.equal(s.seasonEarned, 7680);
    assert.equal(s.daysLeft, 6);
  });

  it("parse run 9 Des: tankFp 300, saldo 4430", () => {
    const s = parseMetaFishtankRun(SAMPLE_RUN_9DES);
    assert.equal(s.validDays, 23);
    assert.equal(s.tankFp, 300);
    assert.equal(s.balance, 4430);
    assert.equal(s.seasonEarned, 7430);
  });

  it("error untuk teks kosong / tanpa header / tanpa FINAL", () => {
    assert.equal(parseMetaFishtankRun("").error, "run kosong");
    assert.equal(
      parseMetaFishtankRun("- FINAL: validDay=true validDays=1 balance=10\n").error,
      "header run tidak ditemukan",
    );
    assert.equal(
      parseMetaFishtankRun("# MetaFishtank daily run 2026-12-10\n").error,
      "baris FINAL tidak ditemukan",
    );
  });

  it("error bila angka kunci hilang dari FINAL", () => {
    const noBalance =
      "# MetaFishtank daily run 2026-12-10\n" +
      "- FINAL: validDay=true validDays=24 fpToday=50 settled=true | balance=abc\n";
    // balance=abc bukan angka -> parse gagal di tahap balance
    assert.equal(parseMetaFishtankRun(noBalance).error, "balance tidak ditemukan di FINAL");
  });
});

describe("readLatestMetaFishtankRun + metafishtankStatus (data live lokal)", () => {
  it("membaca run terbaru yang ada di workspace dan cocok dengan file 10 Des", () => {
    const latest = readLatestMetaFishtankRun();
    assert.equal(latest.error, undefined);
    assert.equal(latest.date, "2026-12-10");
    assert.equal(latest.file, "run-2026-12-10.md");
    assert.equal(latest.validDays, 24);
    assert.equal(latest.balance, 4680);
  });

  it("status live: ok karena hari ini valid dan settled", () => {
    const s = metafishtankStatus();
    assert.equal(s.ok, true);
    assert.equal(s.wallet, METAFISHTANK_WALLET);
    assert.equal(s.validDaysTarget, METAFISHTANK_VALID_DAYS_TARGET);
    assert.equal(s.seasonEnd, METAFISHTANK_SEASON_END);
    assert.equal(s.latest.validDays, 24);
  });

  it("format menampilkan saldo, valid days, dan patrol gagal", () => {
    const out = formatMetaFishtankStatus(metafishtankStatus());
    assert.match(out, /MetaFishtank/);
    assert.match(out, /VALID/);
    assert.match(out, /valid days 24\/14/);
    assert.match(out, /4\.680 FP/);
    assert.match(out, /patrol gagal/);
  });

  it("format tanpa run: melaporkan tidak terbaca, tanpa throw", () => {
    const out = formatMetaFishtankStatus({
      wallet: METAFISHTANK_WALLET,
      latest: null,
      readError: "direktori run tidak ada",
    });
    assert.match(out, /tidak terbaca/);
  });
});

describe("CLI: node src/index.js metafishtank", () => {
  it("jalan dan exit 0 dengan status hari ini", async () => {
    const { stdout } = await run(process.execPath, [CLI, "metafishtank"]);
    assert.match(stdout, /MetaFishtank/);
    assert.match(stdout, /valid days 24\/14/);
    assert.match(stdout, /4\.680 FP/);
  });
});
