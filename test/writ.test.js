// Tes modul Writ.fi: state runner sintetis (bukan state asli).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseWritState, writStatus, formatWritStatus } from "../src/writ.js";

const NOW = new Date("2026-12-29T03:00:00Z"); // 10:00 WIB

const STATE = JSON.stringify({
  days: {
    "2026-12-28": {
      positions: [
        { hash: "0x1", strike: 42000, qty: "100000", expiry: 1798790400, premium: "70843" },
        { hash: "0x2", isPut: false, strike: 55000, qty: "100000", expiry: 1798790400, premium: "25363" },
        { hash: "0x3", isPut: false, strike: 55000, qty: "100000", expiry: 1798790400, premium: "25525" },
        { hash: "0x4", isPut: false, strike: 55000, qty: "100000", expiry: 1798790400, premium: "25390" },
        { hash: "0x5", isPut: false, strike: 55000, qty: "100000", expiry: 1798790400, premium: "24731" },
        { hash: "0x6", isPut: false, strike: 55000, qty: "100000", expiry: 1798790400, premium: "24630" },
      ],
    },
    "2026-12-29": {
      positions: [
        { hash: "0x7", isPut: true, strike: 43000, qty: "100000", expiry: 1799395200, premium: "60000" },
      ],
    },
  },
});

describe("parseWritState", () => {
  it("meringkas put/call, strike, dan premi skala 1e6", () => {
    const parsed = parseWritState(STATE);
    assert.equal(parsed.totalPositions, 7);
    assert.equal(parsed.days[0].complete, true);
    assert.equal(parsed.days[0].puts, 1); // tanpa isPut = put pertama
    assert.equal(parsed.days[0].calls, 5);
    assert.deepEqual(parsed.days[0].strikes, [42000, 55000]);
    assert.ok(Math.abs(parsed.days[0].premiumUsdc - 0.196482) < 1e-12);
    assert.equal(parsed.latest.date, "2026-12-29");
    assert.equal(parsed.latest.complete, false);
    assert.equal(parseWritState("bukan json"), null);
    assert.equal(parseWritState("{}"), null);
  });
});

describe("writStatus + formatWritStatus", () => {
  it("membaca state dan memformat run terakhir", () => {
    const dir = mkdtempSync(join(tmpdir(), "writ-"));
    const path = join(dir, "state.json");
    writeFileSync(path, STATE);
    const s = writStatus(path, NOW);
    assert.equal(s.latest.ranToday, true);
    assert.equal(s.ok, false); // hari ini baru 1/6 posisi
    const out = formatWritStatus(s);
    assert.match(out, /posisi 1\/6 \(belum lengkap\)/);
    assert.match(out, /quest sosial X 02–11/);
  });

  it("state basi dan file hilang dilaporkan apa adanya", () => {
    const dir = mkdtempSync(join(tmpdir(), "writ-"));
    const path = join(dir, "state.json");
    writeFileSync(path, STATE);
    const stale = writStatus(path, new Date("2027-01-01T03:00:00Z"));
    assert.equal(stale.latest.stale, true);
    assert.match(formatWritStatus(stale), /BASI/);

    const missing = writStatus(join(dir, "tidak-ada.json"), NOW);
    assert.equal(missing.ok, false);
    assert.match(formatWritStatus(missing), /tidak terbaca/);
  });
});
