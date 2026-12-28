// Tes modul Blink: parse catatan run sintetis (bukan README asli).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseBlinkRuns,
  blinkStatus,
  formatBlinkStatus,
} from "../src/blink.js";

const NOW = new Date("2026-12-28T03:00:00Z"); // 10:00 WIB

const README = `# Blink Trade testnet (app.blink.trade)

## Recon
- Tidak ada token/poin/quest/referral/airdrop/snapshot diumumkan per 27 Des 2026.

## Hari pertama — 27 Des 2026 (selesai via browser)
- Faucet via Deposit: +1.000 spot USDC +1.000 margin USDC testnet.
- Spot: buy 0,001 BTC.
- Perp: LONG 0,001 BTC, leverage 5x.
- UP/DOWN: BUY UP 10 USDC.
- Coin Race: ETH YES 10 USDC.
- Vault: deposit 10 USDC.
- Equity akhir $1.971,63, volume $116,68.
- Poin/quest/referral/snapshot: tidak ada.

## Run harian — 28 Des 2026
- Spot: buy 0,001 BTC.
- Perp: LONG 0,001 BTC, leverage 5x.
- UP/DOWN: BUY UP 10 USDC.
- Coin Race: ETH YES 10 USDC.
- Vault: deposit 10 USDC.
- Equity akhir $1.985,10, volume $230,00.
- Poin/quest/referral/snapshot: tidak ada.

## Aturan
- Gratis/testnet saja.
`;

describe("parseBlinkRuns", () => {
  it("memparse run bertanggal saja, equity/volume format Indonesia", () => {
    const runs = parseBlinkRuns(README);
    assert.equal(runs.length, 2);
    assert.equal(runs[0].date, "2026-12-27");
    assert.equal(runs[0].equityUsd, 1971.63);
    assert.equal(runs[0].volumeUsd, 116.68);
    assert.equal(runs[0].featuresComplete, true);
    assert.equal(runs[0].faucetClaimed, true);
    assert.equal(runs[0].pointsMentioned, false);
    assert.equal(runs[1].equityUsd, 1985.1);
    assert.deepEqual(parseBlinkRuns(null), []);
    assert.deepEqual(parseBlinkRuns("# tanpa run"), []);
  });
});

describe("blinkStatus + formatBlinkStatus", () => {
  it("membaca README dan memformat run terakhir + selisih equity", () => {
    const dir = mkdtempSync(join(tmpdir(), "blink-"));
    const path = join(dir, "README.md");
    writeFileSync(path, README);
    const s = blinkStatus(path, NOW);
    assert.equal(s.ok, true);
    assert.equal(s.latest.ranToday, true);
    assert.ok(Math.abs(s.latest.equityDeltaVsPrevious - 13.47) < 1e-9);
    const out = formatBlinkStatus(s);
    assert.match(out, /fitur 5\/5 \(lengkap\)/);
    assert.match(out, /equity \$1\.985,10/);
  });

  it("catatan basi dan file hilang dilaporkan apa adanya", () => {
    const dir = mkdtempSync(join(tmpdir(), "blink-"));
    const path = join(dir, "README.md");
    writeFileSync(path, README.split("## Run harian")[0]);
    const stale = blinkStatus(path, new Date("2026-12-30T03:00:00Z"));
    assert.equal(stale.ok, false);
    assert.equal(stale.latest.stale, true);
    assert.match(formatBlinkStatus(stale), /BASI/);

    const missing = blinkStatus(join(dir, "tidak-ada.md"), NOW);
    assert.equal(missing.ok, false);
    assert.match(formatBlinkStatus(missing), /tidak terbaca/);
  });
});
