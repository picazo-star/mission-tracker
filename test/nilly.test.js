// Tes modul nilly: parser daily-state.json + daily-log.md sintetis (bukan
// file asli, supaya suite tidak merah hanya karena run harian berjalan).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseIdThousands,
  parseNillyState,
  parseDailyOkLine,
  parseNillyLog,
  nillyStatus,
  formatNillyStatus,
} from "../src/nilly.js";

const NOW = new Date("2026-12-18T03:00:00Z"); // 10:00 WIB

const STATE = JSON.stringify({
  lastDate: "2026-12-17",
  dayCount: 31,
  boughtMarkets: [
    "0xce619bebfc2707ae44981db4d4af2ab84e6ef873",
    "0x611ac93b02ecddfaafd87a48ed88891adb2bf4aa",
    "0xf8d55bb5dc83caca620d06670d5ab28968e49ad1",
  ],
});

const LOG = `- 2026-12-16T02:48:38.457Z DAILY OK 2026-12-16 hari ke-29: beli MGT10 0,0001 ETH tx 0x1a2a9b7465ab68124f857f46e851e8de700d284f57ca71318136a9292bff8e02 blok 72337236; koin Edy: BORO 0%/0t, ESCAM 100%/2t, PCZ 100%/10t

## 2026-12-16 (Day-29)
- Estimasi poin: ~1.380 (estimasi 1.360 per 15 Des + 20 trade hari ini)
- 2026-12-17T02:48:35.365Z DAILY OK 2026-12-17 hari ke-30: beli MOON 0,0001 ETH tx 0xc38a38a39003859c4e3795ad5967f016689a06f437fe57148948d3b69738c32b blok 72769224; koin Edy: BORO 0%/0t, SOBET 100%/2t, PCZ 100%/10t

## 2026-12-17 (Day-30)
- Estimasi poin: ~1.400 (estimasi 1.380 per 16 Des + 20 trade hari ini; profil terverifikasi terakhir 1.300 pts rank 2.266/42.043 per 13 Des)
- Verifikasi profil: poin terverifikasi 1.300, rank 2.266/42.043, trades 49.
`;

describe("parseIdThousands", () => {
  it("memparse ribuan titik + desimal koma Indonesia", () => {
    assert.equal(parseIdThousands("1.400"), 1400);
    assert.equal(parseIdThousands("42.043"), 42043);
    assert.equal(parseIdThousands("0,0001"), 0.0001);
    assert.equal(parseIdThousands("bukan angka"), null);
    assert.equal(parseIdThousands(undefined), null);
  });
});

describe("parseNillyState", () => {
  it("memparse state lengkap", () => {
    const s = parseNillyState(STATE);
    assert.equal(s.error, undefined);
    assert.equal(s.lastDate, "2026-12-17");
    assert.equal(s.dayCount, 31);
    assert.equal(s.boughtUnique, 3);
    assert.equal(s.duplicateMarkets, 0);
  });

  it("menghitung duplikat + alamat tidak valid", () => {
    const s = parseNillyState(
      JSON.stringify({
        lastDate: "2026-12-17",
        dayCount: 31,
        boughtMarkets: [
          "0xCE619bebfc2707ae44981db4d4af2ab84e6ef873",
          "0xce619bebfc2707ae44981db4d4af2ab84e6ef873",
          "bukan-alamat",
        ],
      }),
    );
    assert.equal(s.boughtUnique, 1);
    assert.equal(s.duplicateMarkets, 1);
    assert.equal(s.invalidMarkets, 1);
  });

  it("error rapi untuk JSON rusak / tanpa lastDate", () => {
    assert.ok(parseNillyState("{rusak").error);
    assert.ok(parseNillyState(JSON.stringify({ dayCount: 1 })).error);
  });
});

describe("parseDailyOkLine", () => {
  it("memparse baris DAILY OK lengkap + koin Edy", () => {
    const t = parseDailyOkLine(
      "- 2026-12-17T02:48:35.365Z DAILY OK 2026-12-17 hari ke-30: beli MOON 0,0001 ETH tx 0xc38a38a39003859c4e3795ad5967f016689a06f437fe57148948d3b69738c32b blok 72769224; koin Edy: BORO 0%/0t, PCZ 100%/10t",
    );
    assert.equal(t.date, "2026-12-17");
    assert.equal(t.dayNumber, 30);
    assert.equal(t.token, "MOON");
    assert.equal(t.amountEth, 0.0001);
    assert.equal(t.block, 72769224);
    assert.equal(t.coins.length, 2);
    assert.equal(t.graduatedCoins, 1);
  });

  it("menolak baris non-DAILY OK", () => {
    assert.equal(parseDailyOkLine("## 2026-12-17 (Day-30)"), null);
    assert.equal(parseDailyOkLine("- Estimasi poin: ~1.400"), null);
    assert.equal(parseDailyOkLine(undefined), null);
  });
});

describe("parseNillyLog", () => {
  it("memparse trade terakhir, estimasi, dan verifikasi profil", () => {
    const l = parseNillyLog(LOG);
    assert.equal(l.error, undefined);
    assert.equal(l.tradeDaysLogged, 2);
    assert.equal(l.latest.token, "MOON");
    assert.equal(l.estimatedPoints, 1400);
    assert.equal(l.lastVerified.points, 1300);
    assert.equal(l.lastVerified.rank, 2266);
    assert.equal(l.lastVerified.rankTotal, 42043);
  });

  it("error rapi untuk log kosong / tanpa DAILY OK", () => {
    assert.ok(parseNillyLog("").error);
    assert.ok(parseNillyLog("# kosong\n- belum ada trade\n").error);
  });
});

describe("nillyStatus + format", () => {
  function dirWith(state, log) {
    const dir = mkdtempSync(join(tmpdir(), "nilly-"));
    if (state !== null) writeFileSync(join(dir, "daily-state.json"), state);
    if (log !== null) writeFileSync(join(dir, "daily-log.md"), log);
    return dir;
  }

  it("trade kemarin (run hari ini belum jalan) tetap OK", () => {
    const s = nillyStatus(dirWith(STATE, LOG), NOW);
    assert.equal(s.ok, true);
    assert.equal(s.latest.tradedToday, false);
    assert.equal(s.latest.stale, false);
    const out = formatNillyStatus(s);
    assert.match(out, /beli MOON 0\.0001 ETH \(hari ke-30/);
    assert.match(out, /market terbeli: 3 unik/);
    assert.match(out, /estimasi poin: ~1400/);
    assert.match(out, /2\/3 graduated \(SOBET\/PCZ\)/);
  });

  it("menandai basi bila trade terakhir >= 2 hari lalu", () => {
    const s = nillyStatus(dirWith(STATE, LOG), new Date("2026-12-19T03:00:00Z"));
    assert.equal(s.latest.daysSinceLast, 2);
    assert.equal(s.latest.stale, true);
    assert.equal(s.ok, false);
    assert.match(formatNillyStatus(s), /BASI/);
  });

  it("menandai state/log tidak sinkron", () => {
    const state = JSON.stringify({
      lastDate: "2026-12-18",
      dayCount: 32,
      boughtMarkets: [],
    });
    const s = nillyStatus(dirWith(state, LOG), NOW);
    assert.equal(s.latest.stateLogMismatch, true);
    assert.equal(s.ok, false);
    assert.match(formatNillyStatus(s), /TIDAK SINKRON/);
  });

  it("log hilang = status sebagian dari state, bukan crash", () => {
    const s = nillyStatus(dirWith(STATE, null), NOW);
    assert.equal(s.ok, true);
    assert.match(formatNillyStatus(s), /log tidak terbaca/);
  });

  it("state tidak ada -> ok false, format tetap rapi", () => {
    const s = nillyStatus(dirWith(null, LOG), NOW);
    assert.equal(s.ok, false);
    assert.match(formatNillyStatus(s), /tidak terbaca/);
  });
});
