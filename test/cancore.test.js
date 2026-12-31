import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCancoreReadme, cancoreStatus, formatCancoreStatus } from "../src/cancore.js";

const README = `# Cancore
## Update 28 Des 2026 10:31 WIB
- Profil: **37 PTS** (tetap), **rank #46.823 dari 49.714, top 95%**. Rincian tetap: Retro 0, Weekly drops 0, Genesis Voice 25, Referrals 12 (1 friend joined). next weekly drop **1 Jan 2027**.
- Task Week 3 open until 30 Des 2026, belum disubmit.
## Update 21 Des 2026 10:31 WIB
- Profil: **37 PTS**, **rank #42.757 dari 45.817, top 94%**. Rincian: Retro 0, Weekly drops 0, Genesis Voice 25, **Referrals 12**.
`;

test("parseCancoreReadme mengambil seksi terbaru + delta", () => {
  const p = parseCancoreReadme(README);
  assert.equal(p.latest.date, "2026-12-28");
  assert.equal(p.latest.points, 37);
  assert.equal(p.latest.rank, 46823);
  assert.equal(p.latest.totalRanked, 49714);
  assert.equal(p.latest.nextDrop, "2027-01-01");
  assert.equal(p.latest.taskDeadline, "2026-12-30");
  assert.equal(p.pointsDelta, 0);
  assert.equal(p.breakdownSum, 37);
});

test("parseCancoreReadme kosong -> null", () => {
  assert.equal(parseCancoreReadme("# kosong"), null);
});

test("format menandai tenggat task lewat + drop besok", () => {
  const s = cancoreStatus("/tidak/ada.md", new Date("2026-12-31T02:00:00Z"));
  assert.equal(s.ok, false);
  assert.match(formatCancoreStatus(s), /tidak terbaca/);
  const p = parseCancoreReadme(README);
  const out = formatCancoreStatus({
    latest: { ...p, daysSinceCheck: 3, stale: false, daysToNextDrop: 1, taskDeadlinePassed: true },
    readError: null, ok: true,
  });
  assert.match(out, /37 PTS/);
  assert.match(out, /sudah lewat, belum disubmit/);
  assert.match(out, /1 hari lagi/);
});
