// Tes modul GlobalMPC: parser run log sintetis (bukan file asli, supaya
// suite tidak merah hanya karena run harian berjalan / checkpoint lepas).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseGlobalMpcRun,
  summarizeGlobalMpcRuns,
  globalmpcStatus,
  formatGlobalMpcStatus,
} from "../src/globalmpc.js";

const NOW = new Date("2026-12-20T03:00:00Z"); // 10:00 WIB

const OK_RUN = `# GlobalMPC — run otomatis 14 Des 2026
- **State akhir**: quest done 17/22, energy/Crew 131, mined 20/20, credit 0.
`;
const BLOCKED = (d) => `# GlobalMPC — run otomatis ${d}
## Hasil: GAGAL TOTAL di langkah 1 — server 429
- state: **HTTP 429**, body HTML "Vercel Security Checkpoint".
State akhir tidak terverifikasi (terakhir terverifikasi 14 Des: quest 17/22, Crew/energy 131).
`;

describe("parseGlobalMpcRun", () => {
  it("memparse run terverifikasi", () => {
    const r = parseGlobalMpcRun("2026-12-14", OK_RUN);
    assert.equal(r.blocked429, false);
    assert.deepEqual(r.verified, { questDone: 17, questTotal: 22, crew: 131 });
  });

  it("memparse run terblokir 429; state lama di log terblokir tidak dihitung verified baru", () => {
    const r = parseGlobalMpcRun("2026-12-20", BLOCKED("20 Des 2026"));
    assert.equal(r.blocked429, true);
    // "Crew/energy" (urutan terbalik) tidak cocok pola energy/Crew -> null.
    assert.equal(r.verified, null);
  });

  it("menolak teks kosong", () => {
    assert.equal(parseGlobalMpcRun("2026-12-20", ""), null);
    assert.equal(parseGlobalMpcRun("2026-12-20", undefined), null);
  });
});

describe("summarizeGlobalMpcRuns", () => {
  it("menghitung rentetan 429 berturut-turut + state terverifikasi terakhir", () => {
    const s = summarizeGlobalMpcRuns([
      parseGlobalMpcRun("2026-12-14", OK_RUN),
      parseGlobalMpcRun("2026-12-15", BLOCKED("15")),
      parseGlobalMpcRun("2026-12-16", BLOCKED("16")),
      parseGlobalMpcRun("2026-12-17", BLOCKED("17")),
    ]);
    assert.equal(s.latest.date, "2026-12-17");
    assert.equal(s.blockedStreak, 3);
    assert.equal(s.lastVerified.date, "2026-12-14");
    assert.equal(s.lastVerified.crew, 131);
  });

  it("rentetan putus bila ada tanggal hilang", () => {
    const s = summarizeGlobalMpcRuns([
      parseGlobalMpcRun("2026-12-15", BLOCKED("15")),
      parseGlobalMpcRun("2026-12-17", BLOCKED("17")),
    ]);
    assert.equal(s.blockedStreak, 1);
  });

  it("daftar kosong -> null", () => {
    assert.equal(summarizeGlobalMpcRuns([]), null);
  });
});

describe("globalmpcStatus + format", () => {
  function dirWith(files) {
    const dir = mkdtempSync(join(tmpdir(), "globalmpc-"));
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(dir, name), text);
    return dir;
  }

  it("terblokir hari ini: ok false, format menyebut rentetan + state lama", () => {
    const dir = dirWith({
      "run-2026-12-14.md": OK_RUN,
      "run-2026-12-19.md": BLOCKED("19"),
      "run-2026-12-20.md": BLOCKED("20"),
      "session.json": "{}",
    });
    const s = globalmpcStatus(dir, NOW);
    assert.equal(s.ok, false);
    assert.equal(s.latest.ranToday, true);
    assert.equal(s.latest.blockedStreak, 2);
    const out = formatGlobalMpcStatus(s);
    assert.match(out, /TERBLOKIR: HTTP 429.*2 hari berturut-turut/);
    assert.match(out, /quest 17\/22, energy\/Crew 131/);
  });

  it("run sehat kemarin tetap OK", () => {
    const dir = dirWith({ "run-2026-12-19.md": OK_RUN });
    const s = globalmpcStatus(dir, NOW);
    assert.equal(s.ok, true);
    assert.match(formatGlobalMpcStatus(s), /tidak terblokir 429/);
  });

  it("menandai basi bila run terakhir >= 2 hari lalu", () => {
    const dir = dirWith({ "run-2026-12-17.md": OK_RUN });
    const s = globalmpcStatus(dir, NOW);
    assert.equal(s.latest.stale, true);
    assert.equal(s.ok, false);
    assert.match(formatGlobalMpcStatus(s), /BASI/);
  });

  it("direktori tanpa run log -> ok false, format tetap rapi", () => {
    const s = globalmpcStatus(dirWith({}), NOW);
    assert.equal(s.ok, false);
    assert.match(formatGlobalMpcStatus(s), /tidak terbaca/);
  });
});
