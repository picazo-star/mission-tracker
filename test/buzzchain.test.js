// Tes modul BuzzChain: RPC Sepolia di-mock (bukan jaringan asli) supaya
// suite tidak merah hanya karena RPC publik lambat/mati.
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  decodeUint256,
  decodeAddress,
  weiToBuzz,
  buzzchainStatus,
  formatBuzzchainStatus,
} from "../src/buzzchain.js";

const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";

function word(hexNoPrefix) {
  return "0x" + hexNoPrefix.padStart(64, "0");
}
function uintWord(n) {
  return word(BigInt(n).toString(16));
}
function addrWord(addr) {
  return word(addr.slice(2).toLowerCase());
}

// Mock fetch: membedakan eth_call dari selector 4 byte pertama data.
function mockFetch(bySelector) {
  return async (_url, opts) => {
    const { params } = JSON.parse(opts.body);
    const selector = params[0].data.slice(0, 10);
    const r = bySelector[selector];
    if (r instanceof Error) throw r;
    return {
      ok: true,
      status: 200,
      json: async () => ({ jsonrpc: "2.0", id: 1, result: r }),
    };
  };
}

const HEALTHY = {
  "0xac86e186": addrWord(EOA), // stakerOf(2842) = EOA
  "0x7dcb2abf": uintWord(40030000000000000n), // pending 0,04003 BUZZ
  "0x817b1cd2": uintWord(3100), // totalStaked
  "0x63d38c3b": uintWord(0), // queuedRewards
  "0x70a08231": uintWord(24225860000000000000n), // saldo 24,22586 BUZZ
  // latestBlock: (698, hash, timestamp) — tiga kata 32 byte.
  "0x07e2da96":
    uintWord(698) + "ab".repeat(32) + (1700000000).toString(16).padStart(64, "0"),
};

describe("decodeUint256 / decodeAddress / weiToBuzz", () => {
  it("memparse kata 32 byte dan menolak yang tidak valid", () => {
    assert.equal(decodeUint256(uintWord(698)), 698n);
    assert.equal(decodeUint256("0x1234"), null);
    assert.equal(decodeUint256(undefined), null);
    assert.equal(decodeAddress(addrWord(EOA)), EOA.toLowerCase());
    assert.equal(decodeAddress("0x"), null);
    assert.equal(weiToBuzz(1000000000000000000n), 1);
    assert.equal(weiToBuzz(null), null);
  });
});

describe("buzzchainStatus", () => {
  it("seat ter-stake, pending di bawah ambang klaim", async () => {
    const s = await buzzchainStatus(mockFetch(HEALTHY));
    assert.equal(s.stillStaked, true);
    assert.ok(Math.abs(s.pendingBuzz - 0.04003) < 1e-9);
    assert.equal(s.claimable, false);
    assert.ok(Math.abs(s.balanceBuzz - 24.22586) < 1e-9);
    assert.equal(s.totalStaked, 3100);
    assert.equal(s.sequencerBlock, 698);
    assert.equal(s.ok, true);
    assert.match(formatBuzzchainStatus(s), /di bawah ambang klaim/);
  });

  it("pending >= 1 BUZZ ditandai siap klaim", async () => {
    const s = await buzzchainStatus(
      mockFetch({ ...HEALTHY, "0x7dcb2abf": uintWord(1500000000000000000n) }),
    );
    assert.equal(s.claimable, true);
    assert.match(formatBuzzchainStatus(s), /SIAP KLAIM/);
  });

  it("seat tidak lagi atas nama EOA = tidak OK", async () => {
    const s = await buzzchainStatus(
      mockFetch({
        ...HEALTHY,
        "0xac86e186": addrWord("0x000000000000000000000000000000000000dEaD"),
      }),
    );
    assert.equal(s.stillStaked, false);
    assert.equal(s.ok, false);
    assert.match(formatBuzzchainStatus(s), /TIDAK ter-stake/);
  });

  it("RPC error tidak throw, dilaporkan apa adanya", async () => {
    const s = await buzzchainStatus(
      mockFetch({ "0xac86e186": new Error("fetch failed") }),
    );
    assert.equal(s.ok, false);
    assert.match(s.rpcError, /fetch failed/);
    assert.match(formatBuzzchainStatus(s), /tidak terjangkau/);
  });
});
