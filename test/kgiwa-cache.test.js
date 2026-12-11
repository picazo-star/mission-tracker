// Uji cache pemindaian KGIWA (tanpa jaringan): serialisasi BigInt,
// penggabungan agregasi, dan muat/simpan cache termasuk cache rusak.
// Jalankan: npm test

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CACHE_MAX_AGE_MS,
  CACHE_VERSION,
  cacheAgeMs,
  isCacheStale,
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
    [TRADER_A, { vol: 1234567890123456789n, trades: 4, buyVol: 1000000000000000000n, sellVol: 234567890123456789n, feeVol: 12345678901234567n }],
    [TRADER_B, { vol: 5000000000000000000n, trades: 2, buyVol: 5000000000000000000n, sellVol: 0n, feeVol: 50000000000000000n }],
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
    assert.equal(back.get(TRADER_A).feeVol, 12345678901234567n);
    assert.equal(back.get(TRADER_B).feeVol, 50000000000000000n);
  });

  it("melewati entri rusak tanpa membatalkan entri lain", () => {
    const back = deserializeVols({
      [TRADER_A]: { vol: "10", trades: 1, buyVol: "10", sellVol: "0", feeVol: "1" },
      [TRADER_B]: { vol: "bukan-angka", trades: 2, buyVol: "5", sellVol: "0", feeVol: "1" },
    });
    assert.equal(back.size, 1);
    assert.equal(back.get(TRADER_A).vol, 10n);
    assert.equal(back.get(TRADER_A).feeVol, 1n);
  });

  it("membaca entri tanpa feeVol (cache lama) sebagai feeVol 0", () => {
    const back = deserializeVols({
      [TRADER_A]: { vol: "10", trades: 1, buyVol: "10", sellVol: "0" },
    });
    assert.equal(back.size, 1);
    assert.equal(back.get(TRADER_A).feeVol, 0n);
  });
});

describe("mergeVols", () => {
  it("menjumlahkan volume trader lama dan menambahkan trader baru", () => {
    const base = new Map([
      [TRADER_A, { vol: 10n, trades: 1, buyVol: 10n, sellVol: 0n, feeVol: 1n }],
    ]);
    const fresh = new Map([
      [TRADER_A, { vol: 5n, trades: 2, buyVol: 0n, sellVol: 5n, feeVol: 2n }],
      [TRADER_B, { vol: 7n, trades: 1, buyVol: 7n, sellVol: 0n, feeVol: 0n }],
    ]);
    const merged = mergeVols(base, fresh);
    assert.equal(merged.size, 2);
    assert.equal(merged.get(TRADER_A).vol, 15n);
    assert.equal(merged.get(TRADER_A).trades, 3);
    assert.equal(merged.get(TRADER_A).sellVol, 5n);
    assert.equal(merged.get(TRADER_A).feeVol, 3n);
    assert.equal(merged.get(TRADER_B).vol, 7n);
    assert.equal(merged.get(TRADER_B).feeVol, 0n);
  });

  it("mentolerir entri segar tanpa feeVol (dianggap 0)", () => {
    const base = new Map([
      [TRADER_A, { vol: 10n, trades: 1, buyVol: 10n, sellVol: 0n, feeVol: 1n }],
    ]);
    const fresh = new Map([
      [TRADER_A, { vol: 5n, trades: 1, buyVol: 5n, sellVol: 0n }],
    ]);
    const merged = mergeVols(base, fresh);
    assert.equal(merged.get(TRADER_A).feeVol, 1n);
  });
});

describe("cacheAgeMs / isCacheStale", () => {
  const NOW = Date.parse("2026-12-05T02:00:00.000Z");
  const DAY = 24 * 60 * 60 * 1000;
  const cacheAt = (iso) => ({ updatedAt: iso });

  it("umur 7 hari tepat pada batas maksimum", () => {
    assert.equal(CACHE_MAX_AGE_MS, 7 * DAY);
    assert.equal(cacheAgeMs(cacheAt("2026-12-04T02:00:00.000Z"), NOW), 1 * DAY);
    assert.equal(isCacheStale(cacheAt("2026-12-04T02:00:00.000Z"), NOW), false);
  });

  it("kedaluwarsa bila lebih tua dari 7 hari", () => {
    assert.equal(isCacheStale(cacheAt("2026-11-27T02:00:00.000Z"), NOW), true);
    assert.equal(isCacheStale(cacheAt("2026-11-28T02:00:00.001Z"), NOW), false);
  });

  it("fail-closed: tanpa stempel waktu atau tanggal tidak valid -> kedaluwarsa", () => {
    assert.equal(cacheAgeMs({}), null);
    assert.equal(cacheAgeMs(cacheAt("bukan-tanggal")), null);
    assert.equal(isCacheStale({}), true);
    assert.equal(isCacheStale(null), true);
    assert.equal(isCacheStale(cacheAt("bukan-tanggal")), true);
  });

  it("batas umur bisa diubah pemanggil", () => {
    const c = cacheAt("2026-12-04T02:00:00.000Z");
    assert.equal(isCacheStale(c, NOW, 12 * 60 * 60 * 1000), true);
    assert.equal(isCacheStale(c, NOW, 30 * DAY), false);
  });
});

describe("buildCache updatedAt", () => {
  it("menyertakan stempel waktu ISO yang valid dan dekat dengan sekarang", () => {
    const before = Date.now();
    const cache = buildCache(LAUNCHPAD, 41650000, 120, sampleVols());
    const after = Date.now();
    const t = Date.parse(cache.updatedAt);
    assert.ok(!Number.isNaN(t));
    assert.ok(t >= before && t <= after);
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

  it("mengisi updatedAt dari mtime file untuk cache format lama", async () => {
    const oldCache = {
      version: CACHE_VERSION,
      launchpad: LAUNCHPAD,
      scannedToBlock: 41650000,
      tradeEvents: 120,
      traders: {},
    };
    await writeFile(path, JSON.stringify(oldCache), "utf8");
    const loaded = await loadCache(path);
    assert.ok(loaded !== null);
    assert.equal(typeof loaded.updatedAt, "string");
    assert.ok(!Number.isNaN(Date.parse(loaded.updatedAt)));
    assert.equal(loaded.scannedToBlock, 41650000);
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

  it("menampilkan alasan pemindaian penuh saat cache kedaluwarsa + drift nol", () => {
    const out = formatKgiwaStatus({
      ...base,
      scanMode: "full",
      chunks: 141,
      cacheStale: true,
      cacheAgeDays: 8.5,
      cacheMaxAgeDays: 7,
      cacheDrift: { events: 0, volumeEth: 0 },
    });
    assert.match(out, /scan: penuh — 141 chunk \(cache kedaluwarsa 8\.5 hari > maks 7 hari — validasi ulang\)/);
    assert.match(out, /drift cache vs rantai: 0 event, 0\.0000 ETH \(cache cocok dengan rantai\)/);
  });

  it("menampilkan drift bukan nol saat pemindaian penuh memperbaiki agregasi", () => {
    const out = formatKgiwaStatus({
      ...base,
      scanMode: "full",
      chunks: 141,
      cacheStale: true,
      cacheAgeDays: 9,
      cacheMaxAgeDays: 7,
      cacheDrift: { events: 3, volumeEth: -0.25 },
    });
    assert.match(out, /drift cache vs rantai: \+3 event, -0\.2500 ETH — agregasi lama diperbaiki/);
  });

  it("menampilkan catatan pemindaian penuh yang dipaksa --full", () => {
    const out = formatKgiwaStatus({
      ...base,
      scanMode: "full",
      chunks: 141,
      forcedFull: true,
    });
    assert.match(out, /scan: penuh — 141 chunk \(dipaksa --full\)/);
  });

  it("menampilkan rincian beli/jual/fee + selisih totalVolume() bila ada", () => {
    const out = formatKgiwaStatus({
      ...base,
      totalVolumeEth: 100,
      totalVolumeOnChainEth: 101.55,
      totalBuyEth: 51,
      totalSellEth: 49,
      totalFeeEth: 1.02,
      volumeGapEth: 1.55,
      volumeGapPct: 1.55,
      totalVolumeBlock: 41650010,
      mine: { rank: 41, volEth: 46.18, trades: 200, buyEth: 50, sellEth: 3.82, feeEth: 0.46 },
      pointsEstimate: 150000,
    });
    assert.match(out, /total volume launchpad: 100\.0000 ETH \(kontrak totalVolume\(\): 101\.5500 ETH\)/);
    assert.match(out, /beli 51\.0000 \/ jual 49\.0000 ETH; fee Trade 1\.0200 ETH \(1\.02%\)/);
    assert.match(out, /selisih totalVolume\(\) − agregasi log: \+1\.5500 ETH \(1\.55%\) — bukan fee/);
    assert.match(out, /fee Trade: 0\.4600 ETH/);
    assert.doesNotMatch(out, /perkiraan/);
  });

  it("menandai selisih sebagai perkiraan bila totalVolume() dibaca latest", () => {
    const out = formatKgiwaStatus({
      ...base,
      totalVolumeEth: 100,
      totalVolumeOnChainEth: 101.55,
      totalBuyEth: 51,
      totalSellEth: 49,
      totalFeeEth: 1.02,
      volumeGapEth: 1.55,
      volumeGapPct: 1.55,
      totalVolumeBlock: null,
    });
    assert.match(out, /perkiraan — totalVolume\(\) dibaca latest/);
  });

  it("tidak menampilkan rincian fee/gap bila datanya tidak ada (status lama)", () => {
    const out = formatKgiwaStatus({
      ...base,
      scanMode: "incremental",
      cachedToBlock: 41650000,
      newEvents: 1,
      mine: { rank: 41, volEth: 46.18, trades: 200, buyEth: 50, sellEth: 3.82 },
      pointsEstimate: 150000,
    });
    assert.doesNotMatch(out, /fee Trade/);
    assert.doesNotMatch(out, /selisih totalVolume/);
  });
});
