import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  sumProgressPoints,
  checkInStreak,
  parseVerioState,
  verioStatus,
  formatVerioStatus,
} from "../src/verio.js";

// Bentuk state runner asli 2 Jan 2027 (total 2.255 = quest 2.055 + counted 200).
const STATE = {
  lastRun: {
    at: "2027-01-02T02:40:55.165Z",
    total: 2255,
    progress: {
      checkFile: { "2026-12-28": { steps: 1, points: 60 } },
      checkIn: {
        "2027-01-01": { steps: 1, points: 50 },
        "2027-01-02": { steps: 1, points: 50 },
      },
      dataset: { once: { steps: 1, points: 200 } },
      firstStamp: { once: { steps: 1, points: 100 } },
      fiveFinds: { once: { steps: 2, points: 0 } },
      history: { once: { steps: 3, points: 300 } },
      hunt: {
        "2027-01-01": { steps: 1, points: 50 },
        "2027-01-02": { steps: 1, points: 50 },
      },
      like: { "2026-12-28": { steps: 3, points: 45 } },
      model: { once: { steps: 1, points: 200 } },
      perfectQuiz: { once: { steps: 1, points: 100 } },
      quiz: { "2026-12-28": { steps: 1, points: 120, correct: 6 } },
      script: { once: { steps: 1, points: 250 } },
      spotChange: {
        "2027-01-01": { steps: 1, points: 40 },
        "2027-01-02": { steps: 1, points: 40 },
      },
      stampWeek: { "2026-12-28": { steps: 1, points: 100 } },
      wanted: { "2026-12-28": { steps: 1, points: 300 } },
    },
  },
  publish: {
    at: "2027-01-01T12:58:33Z",
    dataset: "picazo/explained-code-functions",
    model: "picazo/tiny-sentiment-classifier",
    gasTotalEth: "0.000001440096",
    proveTxs: 7,
    total: 2115,
  },
  lastCheckIn: { date: "2027-01-02", hash: "0xabc", gasEth: "0.000000174888" },
};

test("sumProgressPoints menjumlah semua periode, abaikan entri rusak", () => {
  assert.equal(sumProgressPoints(STATE.lastRun.progress), 2055);
  assert.equal(sumProgressPoints({ a: { once: { points: 5 } }, b: null, c: { x: {} } }), 5);
  assert.equal(sumProgressPoints(null), null);
});

test("checkInStreak menghitung hari berturut-turut di ujung", () => {
  assert.deepEqual(checkInStreak(STATE.lastRun.progress), {
    streak: 2,
    lastDate: "2027-01-02",
  });
  const gap = { checkIn: { "2027-01-01": {}, "2027-01-03": {}, "2027-01-04": {} } };
  assert.equal(checkInStreak(gap).streak, 2);
  assert.deepEqual(checkInStreak({}), { streak: 0, lastDate: null });
});

test("parseVerioState: total/quest/counted + harian lengkap + fiveFinds", () => {
  const l = parseVerioState(STATE, new Date("2027-01-02T02:43:00Z"));
  assert.equal(l.total, 2255);
  assert.equal(l.questPoints, 2055);
  assert.equal(l.countedPoints, 200);
  assert.equal(l.dailyComplete, true);
  assert.equal(l.fiveFindsSteps, 2);
  assert.equal(l.stale, false);
  assert.equal(l.publish.dataset, "picazo/explained-code-functions");
});

test("parseVerioState: harian belum + basi + state rusak -> null", () => {
  const l = parseVerioState(STATE, new Date("2027-01-05T02:43:00Z"));
  assert.equal(l.dailyComplete, false);
  assert.equal(l.stale, true);
  assert.equal(parseVerioState({}, new Date()), null);
  assert.equal(parseVerioState({ lastRun: { at: "bukan-tanggal", total: 1 } }, new Date()), null);
});

test("verioStatus membaca file + format; file hilang/rusak -> tidak terbaca", () => {
  const dir = mkdtempSync(join(tmpdir(), "verio-"));
  const path = join(dir, "state.json");
  writeFileSync(path, JSON.stringify(STATE));
  const s = verioStatus(path, new Date("2027-01-02T02:43:00Z"));
  assert.equal(s.ok, true);
  const out = formatVerioStatus(s);
  assert.match(out, /total 2\.255 poin \(quest 2\.055 \+ counted 200\)/);
  assert.match(out, /streak check-in 2\/5 hari, fiveFinds 2\/5/);
  assert.match(out, /picazo\/tiny-sentiment-classifier/);

  const missing = verioStatus(join(dir, "tidak-ada.json"), new Date());
  assert.equal(missing.ok, false);
  assert.match(formatVerioStatus(missing), /tidak terbaca/);

  writeFileSync(path, "{bukan json");
  assert.equal(verioStatus(path, new Date()).ok, false);
});
