// Uji cache pemindaian KGIWA (tanpa jaringan): serialisasi BigInt,
// penggabungan agregasi, dan muat/simpan cache termasuk cache rusak.
// Jalankan: npm test

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CACHE_VERSION,
  loadCache,
  saveCache,
  buildCache,
  serializeVols,
  deserializeVols,
  mergeVols,
} from "../src/kgiwa-cache.js";
import { formatKgiwaStatus } from "../src/kgiwa.js";

const LAUNCHPAD = "0xa3990EEaf5079D99f28d1cf008eA84b8EEeCa506";
const TRADER_A = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const TRADER_B = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

function sampleVols() {
  return new Map([
    [TRADER_A, { vol: 1234567890123456789n, trades: 4, buyVol: 1000000000000000000n, sellVol: 234567890123456789n }],
    [TRADER_B, { vol: 5000000000000000000n, trades: 2, buyVol: 5000000000000000000n, sellVol: 0n }],
  ]);
}

describe("serializeVols / deserializeVols", () => {
  it("round-trip mempertahankan nilai BigInt dan jumlah trade", () => {
    const vols = sampleVols();
    const back = deserializeVols(serializeVols(vols));
    assert.equal(back.size, 2);
    assert.equal(back.get(TRADER_A).vol, 1234567890123456789n);
    assert.equal(back.get(TRADER_A).trades, 4);
    assert.equal(back.get(TRADER_A).buyVol, 1000000000000000000n);
    assert.equal(back.get(TRADER_B).sellVol, 0n);
  });

  it("melewati entri rusak tanpa membatalkan entri lain", () => {
    const back = deserializeVols({
      [TRADER_A]: { vol: "10", trades: 1, buyVol: "10", sellVol: "0" },
      [TRADER_B]: { vol: "bukan-angka", trades: 2, buyVol: "5", sellVol: "0" },
    });
    assert.equal(back.size, 1);
    assert.equal(back.get(TRADER_A).vol, 10n);
  });
});

describe("mergeVols", () => {
  it("menjumlahkan volume trader lama dan menambahkan trader baru", () => {
    const base = new Map([
      [TRADER_A, { vol: 10n, trades: 1, buyVol: 10n, sellVol: 0n }],
    ]);
    const fresh = new Map([
      [TRADER_A, { vol: 5n, trades: 2, buyVol: 0n, sellVol: 5n }],
      [TRADER_B, { vol: 7n, trades: 1, buyVol: 7n, sellVol: 0n }],
    ]);
    const merged = mergeVols(base, fresh);
    assert.equal(merged.size, 2);
    assert.equal(merged.get(TRADER_A).vol, 15n);
    assert.equal(merged.get(TRADER_A).trades, 3);
    assert.equal(merged.get(TRADER_A).sellVol, 5n);
    assert.equal(merged.get(TRADER_B).vol, 7n);
  });
});

describe("loadCache / saveCache", () => {
  let dir;
  let path;

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), "kgiwa-cache-"));
    path = join(dir, "scan.json");
  });
  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("mengembalikan null bila file tidak ada", async () => {
    assert.equal(await loadCache(path), null);
  });

  it("round-trip simpan lalu muat mempertahankan isi cache", async () => {
    const cache = buildCache(LAUNCHPAD, 41650000, 120, sampleVols());
    await saveCache(cache, path);
    const loaded = await loadCache(path);
    assert.equal(loaded.version, CACHE_VERSION);
    assert.equal(loaded.launchpad, LAUNCHPAD.toLowerCase());
    assert.equal(loaded.scannedToBlock, 41650000);
    assert.equal(loaded.tradeEvents, 120);
    const vols = deserializeVols(loaded.traders);
    assert.equal(vols.get(TRADER_A).vol, 1234567890123456789n);
  });

  it("mengembalikan null untuk JSON rusak, versi salah, atau bentuk salah", async () => {
    await writeFile(path, "{bukan json", "utf8");
    assert.equal(await loadCache(path), null);
    await writeFile(path, JSON.stringify({ version: 99, launchpad: LAUNCHPAD, scannedToBlock: 1, tradeEvents: 0, traders: {} }), "utf8");
    assert.equal(await loadCache(path), null);
    await writeFile(path, JSON.stringify({ version: CACHE_VERSION, launchpad: LAUNCHPAD, scannedToBlock: "x", tradeEvents: 0, traders: {} }), "utf8");
    assert.equal(await loadCache(path), null);
  });
});

describe("formatKgiwaStatus (scan inkremental)", () => {
  const base = {
    block: 41650010,
    scanFrom: 41640000,
    chunks: 1,
    tradeEvents: 121,
    traders: 15,
    totalVolumeEth: 46.18,
    address: "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b",
    snapshot: "2026-12-31",
    ethPriceUsd: 3200,
    mine: { rank: 41, volEth: 46.18, trades: 200, buyEth: 50, sellEth: 3.82 },
    pointsEstimate: 150000,
  };

  it("menampilkan baris scan inkremental + event baru", () => {
    const out = formatKgiwaStatus({
      ...base,
      scanMode: "incremental",
      cachedToBlock: 41650000,
      newEvents: 1,
    });
    assert.match(out, /scan: inkremental — cache s\.d\. blok 41650000, 1 event baru/);
    assert.match(out, /event Trade: 121 dari 15 trader \(blok 41640000–41650010, 1 chunk baru\)/);
  });

  it("menampilkan baris scan penuh dan catatan cache bila ada", () => {
    const out = formatKgiwaStatus({
      ...base,
      scanMode: "full",
      chunks: 11,
      cacheError: "cache tidak valid — pemindaian penuh",
    });
    assert.match(out, /scan: penuh — 11 chunk/);
    assert.match(out, /cache: cache tidak valid — pemindaian penuh/);
  });
});
