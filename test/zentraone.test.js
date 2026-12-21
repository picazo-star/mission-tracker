// Tes modul ZentraOne: parser baris run harian sintetis (bukan file memori
// asli, supaya suite tidak merah hanya karena run harian berjalan).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseZentraOneRunLine,
  summarizeZentraOneRuns,
  zentraoneStatus,
  formatZentraOneStatus,
} from "../src/zentraone.js";

const NOW = new Date("2026-12-21T03:00:00Z"); // 10:00 WIB

const RUN_21 =
  "- ZentraOne 21 Des 07:06–07:22 WIB: 8/8 quest Open selesai (+1.970 XP) — XP 33.335 → 35.305, peringkat #2398 → #1481, Quest Progress 23/23, tidak ada quest Open tersisa.";
const RUN_20 =
  "- ZentraOne 20 Des 07:05–07:16 WIB: semua 8 quest Open harian onchain selesai (+1.970 XP) — 32.335 XP (dari 30.365), peringkat #2008 (dari #3321), Quest Progress 21/23.";
const RUN_19 =
  "- ZentraOne 19 Des 07:06–07:17 WIB: semua quest Open selesai 8/8 (+1.970 XP) — 28.395 → 30.365 XP, peringkat #2943 → #1955, Quest Progress 24/24, Est. ZNT 3.036.";

describe("parseZentraOneRunLine", () => {
  it("memparse format terbaru (XP A → B, peringkat A → B)", () => {
    const r = parseZentraOneRunLine("2026-12-21", RUN_21);
    assert.equal(r.xp, 35305);
    assert.equal(r.xpGain, 1970);
    assert.equal(r.rank, 1481);
    assert.equal(r.questDone, 23);
    assert.equal(r.questTotal, 23);
    assert.equal(r.openDone, 8);
    assert.equal(r.openTotal, 8);
  });

  it("memparse varian lama (total XP tunggal + peringkat tunggal)", () => {
    const r = parseZentraOneRunLine("2026-12-20", RUN_20);
    assert.equal(r.xp, 32335);
    assert.equal(r.xpGain, 1970);
    assert.equal(r.rank, 2008);
    assert.equal(r.questDone, 21);
    assert.equal(r.questTotal, 23);
  });

  it("memparse varian panah sebelum XP (A → B XP)", () => {
    const r = parseZentraOneRunLine("2026-12-19", RUN_19);
    assert.equal(r.xp, 30365);
    assert.equal(r.rank, 1955);
    assert.equal(r.questDone, 24);
  });

  it("melewati baris turunan dan baris bukan ZentraOne", () => {
    assert.equal(
      parseZentraOneRunLine(
        "2026-12-21",
        "- [fact|high] On 20 Dec 2026 both remaining ZentraOne Social quests were completed, taking Edy to 33,335 XP, rank #2,004.",
      ),
      null,
    );
    assert.equal(parseZentraOneRunLine("2026-12-21", "- Aura: streak 3 hari"), null);
    assert.equal(parseZentraOneRunLine("2026-12-21", ""), null);
    assert.equal(parseZentraOneRunLine("2026-12-21", undefined), null);
  });
});

describe("summarizeZentraOneRuns", () => {
  it("run terakhir + selisih XP terhadap run sebelumnya", () => {
    const s = summarizeZentraOneRuns([
      parseZentraOneRunLine("2026-12-19", RUN_19),
      parseZentraOneRunLine("2026-12-21", RUN_21),
      parseZentraOneRunLine("2026-12-20", RUN_20),
    ]);
    assert.equal(s.latest.date, "2026-12-21");
    assert.equal(s.previous.date, "2026-12-20");
    assert.equal(s.xpDeltaVsPrevious, 35305 - 32335);
  });

  it("daftar kosong -> null", () => {
    assert.equal(summarizeZentraOneRuns([]), null);
  });
});

describe("zentraoneStatus + format", () => {
  function dirWith(files) {
    const dir = mkdtempSync(join(tmpdir(), "zentraone-"));
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(dir, name), text);
    return dir;
  }

  it("run hari ini tuntas: ok, format menyebut XP/peringkat/progress", () => {
    const dir = dirWith({
      "2026-12-20.md": `# 20 Des\n${RUN_20}\n- [fact|high] ZentraOne turunan 33,335 XP\n`,
      "2026-12-21.md": `# 21 Des\n${RUN_21}\n`,
      "bukan-tanggal.md": `${RUN_21}\n`,
    });
    const s = zentraoneStatus(dir, NOW);
    assert.equal(s.ok, true);
    assert.equal(s.latest.ranToday, true);
    assert.equal(s.latest.questComplete, true);
    assert.equal(s.latest.runs.length, 2);
    const out = formatZentraOneStatus(s);
    assert.match(out, /XP: 35\.305 \(\+1\.970 run terakhir\), peringkat #1\.481, Quest Progress 23\/23 \(tuntas\)/);
    assert.match(out, /quest Open run terakhir: 8\/8 selesai/);
  });

  it("baris terakhir dalam satu hari yang berlaku (quest susulan)", () => {
    const dir = dirWith({
      "2026-12-21.md": `${RUN_20}\n${RUN_21}\n`,
    });
    const s = zentraoneStatus(dir, NOW);
    assert.equal(s.latest.latest.xp, 35305);
    assert.equal(s.latest.runs.length, 1);
  });

  it("Quest Progress belum tuntas ditandai apa adanya", () => {
    const dir = dirWith({ "2026-12-21.md": `${RUN_20}\n` });
    const s = zentraoneStatus(dir, NOW);
    assert.equal(s.latest.questComplete, false);
    assert.match(formatZentraOneStatus(s), /Quest Progress 21\/23 \(BELUM tuntas\)/);
  });

  it("menandai basi bila run terakhir >= 2 hari lalu", () => {
    const dir = dirWith({ "2026-12-19.md": `${RUN_19}\n` });
    const s = zentraoneStatus(dir, NOW);
    assert.equal(s.latest.stale, true);
    assert.equal(s.ok, false);
    assert.match(formatZentraOneStatus(s), /BASI/);
  });

  it("tanpa catatan run -> ok false, format tetap rapi", () => {
    const s = zentraoneStatus(dirWith({ "2026-12-21.md": "- Aura saja\n" }), NOW);
    assert.equal(s.ok, false);
    assert.match(formatZentraOneStatus(s), /tidak terbaca/);
  });
});
