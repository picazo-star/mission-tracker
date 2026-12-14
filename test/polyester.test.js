// Tes modul Polyester: parser file run harian sintetis (bukan file asli,
// supaya suite tidak merah hanya karena run harian berjalan / gagal).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  e18ToNumber,
  parseTradeRun,
  parseSwapRun,
  polyesterStatus,
  formatPolyesterStatus,
} from "../src/polyester.js";

const NOW = new Date("2026-12-14T03:00:00Z"); // 10:00 WIB, 14 Des 2026

// 5 round-trip, qty 0,06375639 BTC @ 47.766,69 ≈ 3.045 USDT/leg beli.
function tradeRun(overrides = {}) {
  return {
    round_trips: Array.from({ length: 5 }, (_, i) => ({
      n: i + 1,
      buy_price: "47766.69",
      buy_qty_scaled: 6375639,
      sell_price: "47752.37",
      fees_e18: 9134925662690100000,
    })),
    trades_done_api: 10,
    status: "completed",
    total_fees_e18: 45672204673613700000,
    ...overrides,
  };
}

function swapRun(overrides = {}) {
  const dirs = ["USDT->USDC", "USDC->USDT", "USDT->TRX", "TRX->USDT"];
  return {
    date: "2026-12-14",
    status: "completed",
    swaps: Array.from({ length: 10 }, (_, i) => ({
      n: i + 1,
      direction: dirs[i % dirs.length],
      spent_e18: 3049999999842880000000,
      received_e18: 3036175823016536275000,
      fee_e18: 0,
    })),
    ...overrides,
  };
}

function writeRuns(dir, date, trade, swap) {
  if (trade) writeFileSync(join(dir, `trade-run-${date}.json`), JSON.stringify(trade));
  if (swap) writeFileSync(join(dir, `swap-run-${date}.json`), JSON.stringify(swap));
}

describe("e18ToNumber", () => {
  it("mengonversi nilai e18 ke desimal", () => {
    assert.ok(Math.abs(e18ToNumber(3049999999842880000000) - 3050) < 0.001);
    assert.equal(e18ToNumber("1500000000000000000"), 1.5);
    assert.equal(e18ToNumber(undefined), null);
    assert.equal(e18ToNumber("bukan angka"), null);
  });
});

describe("parseTradeRun", () => {
  it("memparse run lengkap: 10 trade, fee, notional di atas minimum", () => {
    const t = parseTradeRun(tradeRun(), "2026-12-14");
    assert.equal(t.status, "completed");
    assert.equal(t.roundTrips, 5);
    assert.equal(t.tradesDone, 10);
    assert.ok(Math.abs(t.totalFeesUsdt - 45.67) < 0.01);
    assert.ok(t.minNotionalUsdt > 3000 && t.minNotionalUsdt < 3050);
    assert.equal(t.belowMinNotional, false);
  });

  it("menandai notional di bawah minimum 3.000 USDT", () => {
    const small = tradeRun();
    small.round_trips = small.round_trips.map((r) => ({ ...r, buy_qty_scaled: 2106118, buy_price: "47416.7" }));
    const t = parseTradeRun(small, "2026-12-14");
    assert.ok(t.minNotionalUsdt > 990 && t.minNotionalUsdt < 1010);
    assert.equal(t.belowMinNotional, true);
  });

  it("data rusak -> error rapi, tidak throw", () => {
    assert.ok(parseTradeRun(null, "2026-12-14").error);
    const t = parseTradeRun({}, "2026-12-14");
    assert.equal(t.roundTrips, 0);
    assert.equal(t.tradesDone, 0);
    assert.equal(t.minNotionalUsdt, null);
  });
});

describe("parseSwapRun", () => {
  it("memparse run lengkap dan hanya menilai leg berangkat dari USDT", () => {
    const w = parseSwapRun(swapRun(), "2026-12-14");
    assert.equal(w.status, "completed");
    assert.equal(w.swapsDone, 10);
    assert.ok(Math.abs(w.minNotionalUsdt - 3050) < 0.001);
    assert.equal(w.belowMinNotional, false);
    assert.equal(w.error, null);
  });

  it("status berhenti karena error dilaporkan apa adanya", () => {
    const w = parseSwapRun(
      { date: "2026-12-14", status: "stopped_on_error", swaps: [], error: "swap 1: RuntimeError" },
      "2026-12-14",
    );
    assert.equal(w.status, "stopped_on_error");
    assert.equal(w.swapsDone, 0);
    assert.match(w.error, /RuntimeError/);
  });
});

describe("polyesterStatus + format", () => {
  it("run hari ini lengkap -> ok, format memuat target dan reward manual", () => {
    const dir = mkdtempSync(join(tmpdir(), "polyester-"));
    writeRuns(dir, "2026-12-13", tradeRun(), swapRun({ date: "2026-12-13" }));
    writeRuns(dir, "2026-12-14", tradeRun(), swapRun());
    const s = polyesterStatus(dir, NOW);
    assert.equal(s.ok, true);
    assert.equal(s.stale, false);
    assert.equal(s.latestDate, "2026-12-14");
    const out = formatPolyesterStatus(s);
    assert.match(out, /trade 2026-12-14: 10\/10 trade/);
    assert.match(out, /swap 2026-12-14: 10\/10 swap/);
    assert.match(out, /klaim manual Edy/);
  });

  it("swap gagal hari ini -> tidak ok, error tampil di format", () => {
    const dir = mkdtempSync(join(tmpdir(), "polyester-"));
    writeRuns(dir, "2026-12-14", tradeRun(), {
      date: "2026-12-14",
      status: "stopped_on_error",
      swaps: [],
      error: "swap 1: RuntimeError: swap not completed",
    });
    const s = polyesterStatus(dir, NOW);
    assert.equal(s.ok, false);
    assert.equal(s.tradeOk, true);
    assert.equal(s.swapOk, false);
    assert.match(formatPolyesterStatus(s), /stopped_on_error/);
  });

  it("run terakhir kemarin -> BASI dan tidak ok", () => {
    const dir = mkdtempSync(join(tmpdir(), "polyester-"));
    writeRuns(dir, "2026-12-13", tradeRun(), swapRun({ date: "2026-12-13" }));
    const s = polyesterStatus(dir, NOW);
    assert.equal(s.stale, true);
    assert.equal(s.daysSinceLatest, 1);
    assert.equal(s.ok, false);
    assert.match(formatPolyesterStatus(s), /BASI/);
  });

  it("direktori tidak ada -> tidak ok, format tetap rapi", () => {
    const s = polyesterStatus("/tidak/ada/polyester", NOW);
    assert.equal(s.ok, false);
    assert.match(formatPolyesterStatus(s), /tidak terbaca/);
  });
});
