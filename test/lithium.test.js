// Uji modul Lithium: format saldo 6 desimal + parse baris RUN HARIAN
// daily-log.md + verdict posisi bersih + format status.
// Murni unit test — tidak menyentuh jaringan atau RPC.
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  LITHIUM_MARKETS,
  LITHIUM_DAILY_TARGET,
  formatUnits6,
  parseDailyRunLine,
  parseDailyLog,
  isPositionClean,
  formatLithiumStatus,
} from "../src/lithium.js";

const run = promisify(execFile);
const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "index.js");

// Baris asli dari daily-log.md 8 Des 2026 (dipotong di bagian hash).
const SAMPLE_RUN_8DES =
  "2026-12-08T00:14:31Z | RUN HARIAN 07:15 WIB OK — 25 tx live (2 approve 44,0001 USDC + 33,0001 USDT + 7 loop 4 USDC/3 USDT + filler refresh collateral USDC), semua status 1, tanpa retry/error. " +
  "Posisi akhir: USDC supply 0 / borrow 0 / coll 0,1 zkLTC; USDT supply 0 / borrow 0 / coll 0,1 zkLTC. " +
  "Saldo terverifikasi on-chain: USDC 299,999983 / USDT 299,999988 / zkLTC wallet 0,29514316544 (0,2 zkLTC terkunci sbg collateral 0,1/market; gas 25 tx = 0,00002301074 zkLTC). " +
  "Debu pembulatan Comet: −1 unit/loop (USDC −4, USDT −3 unit). Nonce EOA 1082 (1057 + 25 persis, tanpa tx lain).";

describe("Lithium", () => {
  it("dua market (USDC/USDT) + target harian 10 tx", () => {
    assert.equal(LITHIUM_MARKETS.length, 2);
    assert.equal(LITHIUM_MARKETS[0].market, "0x9AAF693E76547ab9423D680890F5c8432C4c9619");
    assert.equal(LITHIUM_MARKETS[1].market, "0x5AbB1216c61b36518a37Cd6dCC4733bf9aFe3895");
    for (const m of LITHIUM_MARKETS) {
      assert.match(m.token, /^0x[0-9a-fA-F]{40}$/);
    }
    assert.equal(LITHIUM_DAILY_TARGET, 10);
  });

  it("formatUnits6: 6 desimal ala ethers", () => {
    assert.equal(formatUnits6(299999983n), "299.999983");
    assert.equal(formatUnits6(100000000n), "100.0");
    assert.equal(formatUnits6(1n), "0.000001");
    assert.equal(formatUnits6(0n), "0.0");
  });

  it("parse baris RUN HARIAN 8 Des: tanggal, tx, posisi, saldo, nonce", () => {
    const p = parseDailyRunLine(SAMPLE_RUN_8DES);
    assert.equal(p.error, undefined);
    assert.equal(p.date, "2026-12-08T00:14:31Z");
    assert.equal(p.txCount, 25);
    assert.deepEqual(p.usdc, { supply: 0, borrow: 0, collateral: 0.1 });
    assert.deepEqual(p.usdt, { supply: 0, borrow: 0, collateral: 0.1 });
    assert.equal(p.balances.usdc, 299.999983);
    assert.equal(p.balances.usdt, 299.999988);
    assert.equal(p.balances.zkLtc, 0.29514316544);
    assert.equal(p.nonce, 1082);
  });

  it("parseDailyLog mengambil baris RUN HARIAN terakhir", () => {
    const older =
      "2026-12-07T00:14:00Z | RUN HARIAN 07:15 WIB OK — 24 tx live. " +
      "Posisi akhir: USDC supply 0 / borrow 0 / coll 0,1 zkLTC; USDT supply 0 / borrow 0 / coll 0,1 zkLTC.";
    const p = parseDailyLog(`${older}\n${SAMPLE_RUN_8DES}\n`);
    assert.equal(p.date, "2026-12-08T00:14:31Z");
    assert.equal(p.txCount, 25);
    assert.equal(parseDailyLog("tidak ada run di sini").error, "tidak ada baris RUN HARIAN");
    assert.equal(parseDailyLog("").error, "log kosong");
  });

  it("isPositionClean: bersih bila supply/borrow 0 dan collateral 0,1", () => {
    assert.equal(isPositionClean(parseDailyRunLine(SAMPLE_RUN_8DES)), true);
    const dirty = parseDailyRunLine(
      SAMPLE_RUN_8DES.replace("USDC supply 0 / borrow 0", "USDC supply 10 / borrow 1"),
    );
    assert.equal(isPositionClean(dirty), false);
    assert.equal(isPositionClean({ error: "x" }), false);
  });

  it("parse menolak baris tanpa posisi akhir", () => {
    assert.equal(
      parseDailyRunLine("2026-12-08T00:00:00Z | RUN HARIAN 07:15 WIB OK — 25 tx live.").error,
      "posisi akhir tidak ditemukan",
    );
    assert.equal(parseDailyRunLine("bukan run").error, "bukan baris RUN HARIAN");
  });

  it("format menampilkan saldo + run terakhir + verdict BERSIH", () => {
    const out = formatLithiumStatus({
      wallet: { usdc: "299.999983", usdt: "299.999988", zkLtc: "0.29514316544", nonce: 1082 },
      lastRun: parseDailyRunLine(SAMPLE_RUN_8DES),
      positionsClean: true,
      dailyTarget: 10,
      rpcError: null,
    });
    assert.match(out, /lithUSDC 299\.999983 \/ lithUSDT 299\.999988/);
    assert.match(out, /nonce EOA: 1082/);
    assert.match(out, /25 tx \(target 10\/hari\)/);
    assert.match(out, /BERSIH/);
  });

  it("bantuan CLI mencantumkan perintah lithium", async () => {
    const { stdout } = await run(process.execPath, [CLI]);
    assert.match(stdout, /lithium/);
  });
});
