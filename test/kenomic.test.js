// Tes modul Kenomic: decoder + formatter + fallback RPC dengan fetch
// sintetis (tanpa jaringan). Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  decodeUint256,
  rawToDecimal,
  rpcWithFallback,
  kenomicStatus,
  formatKenomicStatus,
  KENOMIC_K2USD,
} from "../src/kenomic.js";

const word = (n) => "0x" + BigInt(n).toString(16).padStart(64, "0");

// Fetch sintetis yang menjawab seperti RPC Arbitrum Sepolia: chain 421614,
// ETH 0,09942, K2USD 99.238,83 (6 desimal), NASGR 0.
function fakeFetch(url, opts) {
  const { method, params } = JSON.parse(opts.body);
  let result;
  if (method === "eth_chainId") result = "0x66eee";
  else if (method === "eth_blockNumber") result = "0x14335f6c";
  else if (method === "eth_getBalance") result = "0x" + (99420000000000000n).toString(16);
  else if (method === "eth_call" && params[0].to === KENOMIC_K2USD)
    result = word(99238830000n);
  else if (method === "eth_call") result = word(0n);
  else throw new Error(`method tak dikenal ${method}`);
  return Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ jsonrpc: "2.0", id: 1, result }),
  });
}

describe("decodeUint256 + rawToDecimal", () => {
  it("memparse kata 32 byte dan mengonversi desimal token", () => {
    assert.equal(decodeUint256(word(99238830000n)), 99238830000n);
    assert.equal(rawToDecimal(99238830000n, 6), 99238.83);
    assert.equal(rawToDecimal(0n, 18), 0);
  });
  it("menolak hex tidak valid", () => {
    assert.equal(decodeUint256("0x1234"), null);
    assert.equal(decodeUint256(undefined), null);
    assert.equal(rawToDecimal(null, 6), null);
    assert.equal(rawToDecimal(10n, -1), null);
  });
});

describe("rpcWithFallback", () => {
  it("jatuh ke RPC berikutnya bila yang pertama gagal", async () => {
    const calls = [];
    const fetchFn = (url) => {
      calls.push(url);
      if (calls.length === 1) return Promise.reject(new Error("conn closed"));
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ result: "0x66eee" }),
      });
    };
    const r = await rpcWithFallback(fetchFn, "eth_chainId", [], ["https://a", "https://b"]);
    assert.equal(r, "0x66eee");
    assert.deepEqual(calls, ["https://a", "https://b"]);
  });
  it("melempar error terakhir bila semua RPC gagal", async () => {
    const fetchFn = () =>
      Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({}) });
    await assert.rejects(
      rpcWithFallback(fetchFn, "eth_chainId", [], ["https://a", "https://b"]),
      /HTTP 403/,
    );
  });
});

describe("kenomicStatus + formatKenomicStatus", () => {
  it("membaca saldo lengkap dan memformatnya", async () => {
    const s = await kenomicStatus(fakeFetch);
    assert.equal(s.ok, true);
    assert.equal(s.chainId, 421614);
    assert.equal(s.k2usdBalance, 99238.83);
    assert.equal(s.nasgrBalance, 0);
    assert.equal(s.lowEth, false);
    assert.equal(s.lowK2usd, false);
    const out = formatKenomicStatus(s);
    assert.match(out, /Kenomic/);
    assert.match(out, /K2USD/);
    assert.match(out, /NASGR \(alokasi creator vesting\)/);
    assert.match(out, /poin terakhir terverifikasi/);
  });
  it("RPC mati -> ok false, error dilaporkan, poin catatan tetap tampil", async () => {
    const s = await kenomicStatus(() => Promise.reject(new Error("offline")));
    assert.equal(s.ok, false);
    assert.match(s.rpcError, /offline/);
    const out = formatKenomicStatus(s);
    assert.match(out, /RPC tidak terjangkau \(offline\)/);
    assert.match(out, /poin terakhir terverifikasi/);
  });
  it("saldo rendah ditandai RENDAH", () => {
    const out = formatKenomicStatus({
      chainId: 421614,
      chainOk: true,
      block: 1,
      ethBalance: 0.001,
      lowEth: true,
      k2usdBalance: 10,
      lowK2usd: true,
      nasgrBalance: 5,
      lastPoints: { points: 4678, rank: 11165, date: "2026-12-19" },
      rpcError: null,
      ok: true,
    });
    assert.match(out, /RENDAH, gas/);
    assert.match(out, /RENDAH, mint/);
  });
});
