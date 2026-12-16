// Tes modul ASI Chain: API faucet di-mock (bukan jaringan asli) supaya
// suite tidak merah hanya karena API testnet lambat/mati.
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  atomicToAsi,
  asichainStatus,
  formatAsichainStatus,
} from "../src/asichain.js";

function mockFetch({ balance, config }) {
  return async (url) => {
    const body = url.includes("/balance/") ? balance : config;
    if (body instanceof Error) throw body;
    return { ok: true, status: 200, json: async () => body };
  };
}

const CONFIG = {
  eligibility_ceiling: "1500000000000000000000", // 1.500 ASI
  eligibility_policy: "strict_pre_claim_threshold",
  faucet_amount: "100000000000000000000", // 100 ASI
  native_token_decimals: 18,
};

describe("atomicToAsi", () => {
  it("memparse atomic 18 desimal dan menolak yang tidak valid", () => {
    assert.equal(atomicToAsi("100000000000000000000"), 100);
    assert.equal(atomicToAsi(0n), 0);
    assert.equal(atomicToAsi("1.5"), null);
    assert.equal(atomicToAsi(undefined), null);
  });
});

describe("asichainStatus", () => {
  it("status sehat: saldo terbaca, layak klaim faucet", async () => {
    const s = await asichainStatus(
      mockFetch({ balance: { balance: "99973974000000000000" }, config: CONFIG }),
    );
    assert.ok(Math.abs(s.balanceAsi - 99.973974) < 1e-9);
    assert.equal(s.lowBalance, false);
    assert.equal(s.faucetAmountAsi, 100);
    assert.equal(s.ceilingAsi, 1500);
    assert.equal(s.faucetEligible, true);
    assert.equal(s.ok, true);
    assert.match(formatAsichainStatus(s), /layak klaim/);
  });

  it("saldo di bawah 10 ASI ditandai rendah", async () => {
    const s = await asichainStatus(
      mockFetch({ balance: { balance: "5000000000000000000" }, config: CONFIG }),
    );
    assert.equal(s.balanceAsi, 5);
    assert.equal(s.lowBalance, true);
    assert.match(formatAsichainStatus(s), /RENDAH/);
  });

  it("saldo di atas ceiling = tidak layak klaim", async () => {
    const s = await asichainStatus(
      mockFetch({ balance: { balance: "2000000000000000000000" }, config: CONFIG }),
    );
    assert.equal(s.faucetEligible, false);
    assert.match(formatAsichainStatus(s), /tidak layak klaim/);
  });

  it("API error tidak throw, dilaporkan apa adanya", async () => {
    const s = await asichainStatus(
      mockFetch({ balance: new Error("fetch failed"), config: CONFIG }),
    );
    assert.equal(s.ok, false);
    assert.match(s.apiError, /fetch failed/);
    assert.match(formatAsichainStatus(s), /tidak terjangkau/);
  });
});
