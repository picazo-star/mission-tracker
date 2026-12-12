// Tes modul DecaLabs: parser file state sintetis (bukan file state asli,
// supaya suite tidak merah hanya karena cek harian berjalan / task berubah).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  classifyTask,
  parseDeadline,
  parseDecalabsState,
  decalabsStatus,
  formatDecalabsStatus,
} from "../src/decalabs.js";

const NOW = new Date("2026-12-12T03:00:00Z"); // 10:00 WIB

const STATE = JSON.stringify({
  account: {
    level: "Level 3 (Regular)",
    points: 105,
    points_to_level_4: 195,
    badges: "2/10",
    streak: "3 weeks in a row — 'keep it this week' (0 poin minggu ini sejauh ini)",
  },
  last_check: "2026-12-12T09:48:00+07:00",
  tasks: [
    { name: "Quote A", points: 15, status: "open — BARU; dilaporkan ke Edy", deadline: "2026-12-12T19:10:36Z (tutup Minggu 13 Des 02:10:36 WIB)" },
    { name: "Bring a friend", points: 30, status: "open (0 bergabung)" },
    { name: "Paid test", points: 200, status: "open — SKIP (berbayar)", deadline: "sebelumnya tercatat 2026-12-15T12:00:00Z — tidak lagi ditampilkan" },
    { name: "Quote lama", points: 15, status: "EXPIRED — hilang dari To do", deadline: "2026-12-10T21:43:59Z" },
    { name: "Follow DECA", points: 10, status: "Done" },
    { name: "In-app bug", points: 25, status: "in-app (Connect first)" },
  ],
});

describe("classifyTask", () => {
  it("mengklasifikasikan status teks bebas", () => {
    assert.equal(classifyTask("open — BARU"), "open");
    assert.equal(classifyTask("EXPIRED — hilang"), "expired");
    assert.equal(classifyTask("Done · counted (+10)"), "done");
    assert.equal(classifyTask("Closed · counted"), "done");
    assert.equal(classifyTask("Approved · counted"), "done");
    assert.equal(classifyTask("in-app (Connect first)"), "in-app");
    assert.equal(classifyTask(""), "unknown");
    assert.equal(classifyTask(undefined), "unknown");
  });
});

describe("parseDeadline", () => {
  it("hanya menerima ISO di awal teks", () => {
    assert.equal(parseDeadline("2026-12-12T19:10:36Z (tutup ...)").toISOString(), "2026-12-12T19:10:36.000Z");
    assert.equal(parseDeadline("sebelumnya tercatat 2026-12-15T12:00:00Z"), null);
    assert.equal(parseDeadline(undefined), null);
  });
});

describe("parseDecalabsState", () => {
  it("memparse akun, streak berisiko, dan task terbuka terurut tenggat", () => {
    const s = parseDecalabsState(STATE, NOW);
    assert.equal(s.error, undefined);
    assert.equal(s.points, 105);
    assert.equal(s.pointsToNextLevel, 195);
    assert.equal(s.streakWeeks, 3);
    assert.equal(s.streakAtRisk, true);
    assert.equal(s.stale, false);
    assert.deepEqual(s.counts, { total: 6, open: 3, done: 1, expired: 1, inApp: 1 });
    // Quote A (tenggat terdekat) pertama; yang tanpa tenggat terakhir.
    assert.equal(s.open[0].name, "Quote A");
    assert.equal(s.open[0].urgent, true); // sisa ~16,2 jam
    assert.equal(s.urgent.length, 1);
    assert.equal(s.openFree.length, 2);
    const paid = s.open.find((t) => t.name === "Paid test");
    assert.equal(paid.paid, true);
    assert.equal(paid.deadline, null); // tenggat lama tidak dihitung aktif
  });

  it("menandai data basi bila cek terakhir > 6 jam", () => {
    const old = JSON.stringify({ ...JSON.parse(STATE), last_check: "2026-12-11T09:48:00+07:00" });
    assert.equal(parseDecalabsState(old, NOW).stale, true);
  });

  it("error rapi untuk JSON rusak / tanpa tasks / tanpa poin", () => {
    assert.match(parseDecalabsState("{rusak", NOW).error, /JSON/);
    assert.match(parseDecalabsState("{}", NOW).error, /tasks/);
    assert.match(parseDecalabsState(JSON.stringify({ tasks: [] }), NOW).error, /poin/);
  });
});

describe("decalabsStatus + format", () => {
  it("membaca file state dari disk dan memformat", () => {
    const dir = mkdtempSync(join(tmpdir(), "decalabs-"));
    const file = join(dir, "state.json");
    writeFileSync(file, STATE);
    const s = decalabsStatus(file, NOW);
    assert.equal(s.ok, true);
    const out = formatDecalabsStatus(s);
    assert.match(out, /105 poin/);
    assert.match(out, /BERISIKO/);
    assert.match(out, /MENDESAK.*Quote A \+15/);
    assert.match(out, /SKIP berbayar.*Paid test/);
  });

  it("file tidak ada -> ok false, format tetap jalan", () => {
    const s = decalabsStatus("/tidak/ada/state.json", NOW);
    assert.equal(s.ok, false);
    assert.match(formatDecalabsStatus(s), /tidak terbaca/);
  });
});
