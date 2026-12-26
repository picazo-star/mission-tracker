// Tes modul VPERP: ringkasan state runner sintetis (bukan state asli).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  summarizeVperpState,
  vperpStatus,
  formatVperpStatus,
} from "../src/vperp.js";

const NOW = new Date("2026-12-26T03:00:00Z"); // 10:00 WIB

const STATE = {
  date: "2026-12-26",
  trades: [
    { idx: 1, coin: "ETH", dir: "long", pnl: -2.5453, equityAfter: 985.79, stillOpen: false },
    { idx: 2, coin: "SOL", dir: "short", pnl: 3.9031, equityAfter: 989.7, stillOpen: false },
  ],
  done: false,
  finalEquity: 988.34,
  rank: 21687,
  competition: {
    rank: 21687,
    volume_usd: 17019.0122,
    published_batch_id: "pg17_20261225110600",
  },
};

describe("summarizeVperpState", () => {
  it("meringkas progres/PnL/equity/rank/volume dari state", () => {
    const s = summarizeVperpState(STATE);
    assert.equal(s.tradesDone, 2);
    assert.equal(s.tradesOpen, 0);
    assert.equal(s.done, false);
    assert.ok(Math.abs(s.dayPnl - 1.3578) < 1e-9);
    assert.equal(s.wins, 1);
    assert.equal(s.losses, 1);
    assert.equal(s.bestPnl, 3.9031);
    assert.equal(s.worstPnl, -2.5453);
    assert.equal(s.equity, 989.7);
    assert.equal(s.rank, 21687);
    assert.equal(s.referralActive, true);
  });

  it("posisi stillOpen dihitung orphan, bukan trade selesai", () => {
    const s = summarizeVperpState({
      ...STATE,
      trades: [...STATE.trades, { idx: 3, coin: "BTC", stillOpen: true }],
    });
    assert.equal(s.tradesDone, 2);
    assert.equal(s.tradesOpen, 1);
  });

  it("volume di bawah 10.000 = referral belum aktif; state rusak = null", () => {
    const s = summarizeVperpState({
      ...STATE,
      competition: { rank: 1, volume_usd: 1001 },
    });
    assert.equal(s.referralActive, false);
    assert.equal(summarizeVperpState(null), null);
    assert.equal(summarizeVperpState({ date: "2026-12-26" }), null);
    assert.equal(summarizeVperpState("bukan objek"), null);
  });
});

describe("vperpStatus + formatVperpStatus", () => {
  it("state hari ini terbaca dan terformat; orphan membuat ok=false", () => {
    const dir = mkdtempSync(join(tmpdir(), "vperp-"));
    const path = join(dir, "state.json");
    writeFileSync(path, JSON.stringify(STATE));
    const s = vperpStatus(path, NOW);
    assert.equal(s.ok, true);
    assert.equal(s.latest.ranToday, true);
    const out = formatVperpStatus(s);
    assert.match(out, /trade 2\/10 \(berjalan\)/);
    assert.match(out, /PnL hari itu \+1\.36 tUSDC/);
    assert.match(out, /rank kompetisi #21\.687/);
    assert.match(out, /reward referral AKTIF/);

    writeFileSync(
      path,
      JSON.stringify({
        ...STATE,
        trades: [...STATE.trades, { idx: 3, stillOpen: true }],
      }),
    );
    const orphan = vperpStatus(path, NOW);
    assert.equal(orphan.ok, false);
    assert.match(formatVperpStatus(orphan), /POSISI MASIH TERBUKA/);
  });

  it("state basi dan file hilang dilaporkan apa adanya", () => {
    const dir = mkdtempSync(join(tmpdir(), "vperp-"));
    const path = join(dir, "state.json");
    writeFileSync(path, JSON.stringify({ ...STATE, date: "2026-12-23" }));
    const stale = vperpStatus(path, NOW);
    assert.equal(stale.ok, false);
    assert.equal(stale.latest.stale, true);
    assert.match(formatVperpStatus(stale), /BASI/);

    const missing = vperpStatus(join(dir, "tidak-ada.json"), NOW);
    assert.equal(missing.ok, false);
    assert.match(formatVperpStatus(missing), /tidak terbaca/);
  });
});
