// Tes modul Asentum: parser baris run sintetis (bukan file memori asli).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseAsentumRunLine,
  summarizeAsentumRuns,
  asentumStatus,
  formatAsentumStatus,
} from "../src/asentum.js";

const NOW = new Date("2026-12-23T03:00:00Z"); // 10:00 WIB

const RUN_22 =
  "- Asentum otomatis: saldo awal 5 ASE. Dig ASE Vegas map 10596 cell 210 harga 0,5 ASE, tx sukses, saldo 4,5 ASE, quest Dig DONE, XP 40→51 rank #120.742. Wormhole City Practice 5 ASE, saldo kurang.";
const RUN_23 =
  "- Asentum 07:30 WIB: saldo tetap 4,5 ASE (belum ada drip faucet Telegram +5), faucet dashboard ditolak lagi (X strength belum ter-skor). Quest hari baru: check-in DONE, dig ASE Vegas 0,5 ASE sukses (cell 210), XP 51→62, rank #119.859, streak 2d, saldo 4,0 ASE.";

describe("parseAsentumRunLine", () => {
  it("memparse saldo terakhir/XP akhir/rank/streak format Indonesia", () => {
    const r = parseAsentumRunLine("2026-12-23", RUN_23);
    assert.equal(r.balanceAse, 4.0); // saldo akhir, bukan saldo tetap awal run
    assert.equal(r.xp, 62);
    assert.equal(r.rank, 119859);
    assert.equal(r.streakDays, 2);
    assert.equal(r.checkInDone, true);
    assert.equal(r.digDone, true);
    assert.equal(r.faucetRejected, true);
  });

  it("melewati baris turunan dan baris bukan run Asentum", () => {
    assert.equal(
      parseAsentumRunLine("2026-12-23", "- [fact|medium] Asentum XP 62, saldo 4,0 ASE."),
      null,
    );
    assert.equal(parseAsentumRunLine("2026-12-23", "- Aura saja"), null);
    assert.equal(parseAsentumRunLine("2026-12-23", undefined), null);
    assert.equal(parseAsentumRunLine("2026-12-23", "- Asentum login gagal"), null);
  });
});

describe("summarizeAsentumRuns", () => {
  it("run terakhir + selisih XP", () => {
    const s = summarizeAsentumRuns([
      parseAsentumRunLine("2026-12-23", RUN_23),
      parseAsentumRunLine("2026-12-22", RUN_22),
    ]);
    assert.equal(s.latest.date, "2026-12-23");
    assert.equal(s.xpDelta, 11);
  });

  it("daftar kosong -> null", () => {
    assert.equal(summarizeAsentumRuns([]), null);
  });
});

describe("asentumStatus + format", () => {
  function dirWith(files) {
    const dir = mkdtempSync(join(tmpdir(), "asentum-"));
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(dir, name), text);
    return dir;
  }

  it("run hari ini: ok, Wormhole belum siap ditandai apa adanya", () => {
    const dir = dirWith({
      "2026-12-22.md": `# 22 Des\n${RUN_22}\n`,
      "2026-12-23.md": `# 23 Des\n${RUN_23}\n`,
    });
    const s = asentumStatus(dir, NOW);
    assert.equal(s.ok, true);
    assert.equal(s.latest.ranToday, true);
    assert.equal(s.latest.wormholeReady, false);
    const out = formatAsentumStatus(s);
    assert.match(out, /XP 62 \(\+11 dari run sebelumnya\), rank #119\.859, streak 2d, saldo 4,0 ASE/);
    assert.match(out, /Wormhole City Practice: belum/);
  });

  it("saldo >= 5 ASE terdeteksi siap Wormhole", () => {
    const dir = dirWith({
      "2026-12-23.md":
        "- Asentum 08:00 WIB: check-in DONE, XP 62→77, rank #118.000, streak 3d, saldo 9,0 ASE.\n",
    });
    const s = asentumStatus(dir, NOW);
    assert.equal(s.latest.wormholeReady, true);
    assert.match(formatAsentumStatus(s), /Wormhole City Practice: SIAP/);
  });

  it("menandai basi bila run terakhir >= 2 hari lalu", () => {
    const s = asentumStatus(dirWith({ "2026-12-21.md": `${RUN_22}\n` }), NOW);
    assert.equal(s.latest.stale, true);
    assert.equal(s.ok, false);
    assert.match(formatAsentumStatus(s), /BASI/);
  });

  it("tanpa catatan run -> ok false, format tetap rapi", () => {
    const s = asentumStatus(dirWith({ "2026-12-23.md": "- Aura saja\n" }), NOW);
    assert.equal(s.ok, false);
    assert.match(formatAsentumStatus(s), /tidak terbaca/);
  });
});
