// Tes modul Gamatiles: parser tiles.md sintetis (bukan file asli, supaya
// suite tidak merah hanya karena run harian berjalan / tile bertambah).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseIdDecimal,
  parseLaunchLine,
  parseGamatilesTiles,
  gamatilesStatus,
  formatGamatilesStatus,
} from "../src/gamatiles.js";

const NOW = new Date("2026-12-13T03:00:00Z"); // 10:00 WIB

const TILES = `# Gamatiles tiles Edy

- MUSENG, NASGOR (Nasi Goreng), GAMA (5000 GAMA), HIMALAYA 0x644981880e4674d95f8bF6163Ca60cF9E0C53333 (5 Des), Lumora
- 12 Des 2026: RINJANI (RNJ) 0xEDE274f4b173529295Ff6D27a69365Cf2Ad63333 — launch tx 0xf7a5, call id 29710 onChart, first trade beli 0,001 ETH tx 0xe2b8. Saldo ETH GIWA Sepolia akhir 3,2304. Heat tidak terbaca API publik.
- Skrip make-a-call per token: ~/workspace/eth-tools/gama_make_call_token.mjs (env GAMA_TOKEN).
- 13 Des 2026: SEMERU (SMRU) 0x931d4Abc90CDA11238C4E3f74D05F965Fa593333 — launch tx 0x08f4 blok 43781849 (0,0105 ETH), call id 30740 onChart terverifikasi, first trade beli 0,001 ETH tx 0xcb18. Saldo ETH GIWA Sepolia akhir 3,2195. Heat tidak terbaca API publik.
`;

describe("parseIdDecimal", () => {
  it("memparse desimal koma Indonesia", () => {
    assert.equal(parseIdDecimal("3,2195"), 3.2195);
    assert.equal(parseIdDecimal("0,0105"), 0.0105);
    assert.equal(parseIdDecimal("bukan angka"), null);
    assert.equal(parseIdDecimal(undefined), null);
  });
});

describe("parseLaunchLine", () => {
  it("memparse baris launch bertanggal lengkap", () => {
    const l = parseLaunchLine(
      "- 13 Des 2026: SEMERU (SMRU) 0x931d4Abc90CDA11238C4E3f74D05F965Fa593333 — call id 30740, first trade beli 0,001 ETH. Saldo ETH GIWA Sepolia akhir 3,2195.",
    );
    assert.equal(l.date, "2026-12-13");
    assert.equal(l.name, "SEMERU");
    assert.equal(l.ticker, "SMRU");
    assert.equal(l.callId, 30740);
    assert.equal(l.firstTrade, true);
    assert.equal(l.ethBalance, 3.2195);
  });

  it("menolak baris non-launch", () => {
    assert.equal(parseLaunchLine("- MUSENG, NASGOR, GAMA"), null);
    assert.equal(parseLaunchLine("- Skrip make-a-call: x.mjs"), null);
    assert.equal(parseLaunchLine("# judul"), null);
    assert.equal(parseLaunchLine(undefined), null);
  });
});

describe("parseGamatilesTiles", () => {
  it("memparse status lengkap: launch hari ini, total tile, sisa kiln", () => {
    const s = parseGamatilesTiles(TILES, NOW);
    assert.equal(s.error, undefined);
    assert.equal(s.launches.length, 2);
    assert.equal(s.legacyCount, 5);
    assert.equal(s.totalTiles, 7);
    assert.equal(s.latest.ticker, "SMRU");
    assert.equal(s.launchedToday, true);
    assert.equal(s.stale, false);
    assert.equal(s.kilnDaysLeft, 10); // 13 -> 23 Des
    assert.equal(s.kilnClosed, false);
    assert.equal(s.heatReadable, false);
  });

  it("menandai basi bila launch terakhir >= 2 hari lalu", () => {
    const s = parseGamatilesTiles(TILES, new Date("2026-12-15T03:00:00Z"));
    assert.equal(s.daysSinceLatest, 2);
    assert.equal(s.stale, true);
    assert.equal(s.launchedToday, false);
  });

  it("menandai kiln tutup setelah tanggal perkiraan", () => {
    const s = parseGamatilesTiles(TILES, new Date("2026-12-24T03:00:00Z"));
    assert.equal(s.kilnClosed, true);
    assert.ok(s.kilnDaysLeft < 0);
  });

  it("error rapi untuk file kosong / tanpa launch", () => {
    assert.ok(parseGamatilesTiles("", NOW).error);
    assert.ok(parseGamatilesTiles("# kosong\n- MUSENG, GAMA\n", NOW).error);
  });
});

describe("gamatilesStatus + format", () => {
  it("membaca file dan memformat status OK", () => {
    const dir = mkdtempSync(join(tmpdir(), "gamatiles-"));
    const file = join(dir, "tiles.md");
    writeFileSync(file, TILES);
    const s = gamatilesStatus(file, NOW);
    assert.equal(s.ok, true);
    const out = formatGamatilesStatus(s);
    assert.match(out, /SEMERU \(SMRU\)/);
    assert.match(out, /call id 30740/);
    assert.match(out, /Heat tidak terbaca/);
    assert.match(out, /10 hari lagi/);
  });

  it("file tidak ada -> ok false, format tetap rapi", () => {
    const s = gamatilesStatus("/tidak/ada/tiles.md", NOW);
    assert.equal(s.ok, false);
    assert.match(formatGamatilesStatus(s), /tidak terbaca/);
  });
});
