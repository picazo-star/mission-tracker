// Tes modul Ammora: state runner sintetis (bukan state asli).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseAmmoraState, ammoraStatus, formatAmmoraStatus } from "../src/ammora.js";

const NOW = new Date("2026-12-30T03:00:00Z"); // 10:00 WIB

const STATE = JSON.stringify({
  configId: "229",
  verified: { symbol: "MUSENG", currentFeeBps: 100, balanceAfter: "6.467924" },
  daily: [
    {
      date: "2026-12-29",
      name: "Rinjani",
      symbol: "RINJANI",
      launchTx: "0x1",
      buyTx: "0x2",
      claimTx: "0x3",
      claimedWethWei: "13412800000000",
      verified: {
        symbol: "RINJANI",
        curveStatus: 1,
        currentFeeBps: 100,
        claimableAfterWei: "0",
        balanceAfter: "6.418236",
      },
    },
    {
      date: "2026-12-30",
      name: "Semeru",
      symbol: "SEMERU",
      launchTx: "0x4",
      buyTx: "0x5",
      claimTx: "0x6",
      claimedWethWei: "23661583889753",
      verified: {
        symbol: "SEMERU",
        curveStatus: 1,
        currentFeeBps: 100,
        claimableAfterWei: "0",
        balanceAfter: "6.369550",
      },
    },
  ],
});

describe("parseAmmoraState", () => {
  it("meringkas hari, total token, dan fee terklaim", () => {
    const parsed = parseAmmoraState(STATE);
    assert.equal(parsed.configId, "229");
    assert.equal(parsed.totalTokens, 3); // MUSENG awal + 2 harian
    assert.equal(parsed.latest.symbol, "SEMERU");
    assert.equal(parsed.latest.complete, true);
    assert.equal(parsed.totalClaimedWei, "37074383889753");
    assert.ok(Math.abs(parsed.totalClaimedEth - 0.000037074383889753) < 1e-15);
    assert.equal(parseAmmoraState("bukan json"), null);
    assert.equal(parseAmmoraState("{}"), null);
  });

  it("hari tanpa klaim tuntas tidak dianggap lengkap", () => {
    const parsed = parseAmmoraState(
      JSON.stringify({
        daily: [
          {
            date: "2026-12-30",
            name: "Semeru",
            symbol: "SEMERU",
            launchTx: "0x4",
            buyTx: "0x5",
            verified: { claimableAfterWei: "123" },
          },
        ],
      }),
    );
    assert.equal(parsed.latest.complete, false);
    assert.equal(parsed.latest.feeClaimed, false);
  });
});

describe("ammoraStatus + formatAmmoraStatus", () => {
  it("membaca state dan memformat run terakhir", () => {
    const dir = mkdtempSync(join(tmpdir(), "ammora-"));
    const path = join(dir, "state.json");
    writeFileSync(path, STATE);
    const s = ammoraStatus(path, NOW);
    assert.equal(s.latest.ranToday, true);
    assert.equal(s.ok, true);
    const out = formatAmmoraStatus(s);
    assert.match(out, /Config #229 \(fee 1%\)/);
    assert.match(out, /Semeru \(SEMERU\).*\(lengkap\)/);
    assert.match(out, /leaderboard belum terdaftar/);
  });

  it("state basi dan file hilang dilaporkan apa adanya", () => {
    const dir = mkdtempSync(join(tmpdir(), "ammora-"));
    const path = join(dir, "state.json");
    writeFileSync(path, STATE);
    const stale = ammoraStatus(path, new Date("2027-01-02T03:00:00Z"));
    assert.equal(stale.latest.stale, true);
    assert.match(formatAmmoraStatus(stale), /BASI/);

    const missing = ammoraStatus(join(dir, "tidak-ada.json"), NOW);
    assert.equal(missing.ok, false);
    assert.match(formatAmmoraStatus(missing), /tidak terbaca/);
  });
});
