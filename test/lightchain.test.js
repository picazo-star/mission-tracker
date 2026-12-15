// Tes modul Lightchain: RPC di-mock (bukan jaringan asli) supaya suite
// tidak merah hanya karena RPC testnet lambat/mati.
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hexToBigInt,
  weiToLcai,
  lightchainStatus,
  formatLightchainStatus,
} from "../src/lightchain.js";

function mockFetch(results) {
  return async (_url, opts) => {
    const { method } = JSON.parse(opts.body);
    const r = results[method];
    if (r instanceof Error) throw r;
    return {
      ok: true,
      status: 200,
      json: async () => ({ jsonrpc: "2.0", id: 1, result: r }),
    };
  };
}

const HEALTHY = {
  eth_chainId: "0x2008", // 8200
  eth_blockNumber: "0x1b0000",
  eth_getBalance: "0x1a5a1b2c3d4e5f6", // ~0,118 LCAI? dihitung di tes saldo
  eth_getTransactionCount: "0x5",
  eth_getCode: "0x600160005260206000f3",
  eth_call: "0x000000000000000000000000000000000000000000000000000000000000002a",
};

describe("hexToBigInt / weiToLcai", () => {
  it("memparse hex quantity dan menolak yang tidak valid", () => {
    assert.equal(hexToBigInt("0x2008"), 8200n);
    assert.equal(hexToBigInt("0x"), null);
    assert.equal(hexToBigInt("8200"), null);
    assert.equal(hexToBigInt(undefined), null);
    assert.equal(weiToLcai(2000000000000000000n), 2);
    assert.equal(weiToLcai(null), null);
  });
});

describe("lightchainStatus", () => {
  it("status sehat: chain 8200, kontrak hidup, call return 42", async () => {
    const s = await lightchainStatus(mockFetch(HEALTHY));
    assert.equal(s.chainId, 8200);
    assert.equal(s.chainOk, true);
    assert.equal(s.nonce, 5);
    assert.equal(s.contractAlive, true);
    assert.equal(s.callReturns, 42);
    assert.equal(s.ok, true);
    assert.match(formatLightchainStatus(s), /return 42/);
  });

  it("saldo di bawah 0,5 LCAI ditandai rendah", async () => {
    const s = await lightchainStatus(
      mockFetch({ ...HEALTHY, eth_getBalance: "0x58d15e176280000" }), // 0,4 LCAI
    );
    assert.ok(s.balanceLcai < 0.5);
    assert.equal(s.lowBalance, true);
    assert.match(formatLightchainStatus(s), /RENDAH/);
  });

  it("kontrak tanpa kode = tidak OK (chain mungkin di-reset)", async () => {
    const s = await lightchainStatus(mockFetch({ ...HEALTHY, eth_getCode: "0x" }));
    assert.equal(s.contractAlive, false);
    assert.equal(s.ok, false);
    assert.match(formatLightchainStatus(s), /TIDAK ADA KODE/);
  });

  it("RPC error tidak throw, dilaporkan apa adanya", async () => {
    const s = await lightchainStatus(
      mockFetch({ eth_chainId: new Error("fetch failed") }),
    );
    assert.equal(s.ok, false);
    assert.match(s.rpcError, /fetch failed/);
    assert.match(formatLightchainStatus(s), /tidak terjangkau/);
  });
});
