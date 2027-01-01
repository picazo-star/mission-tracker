import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseBullshotRunLine,
  bullshotStatus,
  formatBullshotStatus,
} from "../src/bullshot.js";

const LINE_ID =
  "- Bullshot daily 31 Des 2026 (~08:49-08:57 WIB): login masih terblokir. dua QR di-decode lokal dan pairing disetujui signer EOA (session_approved x2, proposal Bullgem), 0 session_request; situs tetap guest Not connected Level 1 0/100 XP 0.0 GEMS. Tidak ada quest/mining/achievements/deposit/X; keadaan akun terakhir terverifikasi tetap 22 Des Level 3, 397/520 XP, 1.780 GEMS. Retry run harian berikutnya.";
const LINE_NEW =
  "- Bullshot/Bullgem 1 Jan 2027 08:49 WIB: 2x login WalletConnect lokal — session approved, tidak ada session_request/sign masuk, situs tetap guest Not connected (Level 1, 0/100 XP, GEMS 0.0); quest/mining/achievements tidak jalan, tidak ada deposit/bayar.";

test("parseBullshotRunLine varian Indonesia + keadaan terverifikasi", () => {
  const r = parseBullshotRunLine("2026-12-31", LINE_ID);
  assert.equal(r.loginBlocked, true);
  assert.equal(r.pairingsApproved, 2);
  assert.equal(r.sessionRequestSeen, false);
  assert.equal(r.missionsDone, false);
  assert.deepEqual(r.verified, { dayOfMonth: 22, level: 3, xp: 397, xpTarget: 520, gems: 1780 });
});

test("parseBullshotRunLine varian baru tanpa keadaan terverifikasi", () => {
  const r = parseBullshotRunLine("2027-01-01", LINE_NEW);
  assert.equal(r.loginBlocked, true);
  assert.equal(r.missionsDone, false);
  assert.equal(r.verified, null);
});

test("baris turunan/bukan run -> null", () => {
  assert.equal(parseBullshotRunLine("2026-12-31", "- [fact|high] Bullshot login blocked"), null);
  assert.equal(parseBullshotRunLine("2026-12-31", "- ZentraOne run"), null);
});

test("bullshotStatus menghitung rentetan terblokir + format", () => {
  const dir = mkdtempSync(join(tmpdir(), "bullshot-"));
  writeFileSync(join(dir, "2026-12-31.md"), LINE_ID + "\n");
  writeFileSync(join(dir, "2027-01-01.md"), LINE_NEW + "\n");
  const s = bullshotStatus(dir, new Date("2027-01-01T02:43:00Z"));
  assert.equal(s.ok, true);
  assert.equal(s.latest.blockedStreak, 2);
  assert.equal(s.latest.verified.gems, 1780);
  const out = formatBullshotStatus(s);
  assert.match(out, /TERBLOKIR/);
  assert.match(out, /2 run berturut-turut/);
  assert.match(out, /Level 3, 397\/520 XP, 1\.780 GEMS/);
});

test("direktori kosong -> tidak terbaca", () => {
  const dir = mkdtempSync(join(tmpdir(), "bullshot-"));
  const s = bullshotStatus(dir, new Date("2027-01-01T02:43:00Z"));
  assert.equal(s.ok, false);
  assert.match(formatBullshotStatus(s), /tidak terbaca/);
});
