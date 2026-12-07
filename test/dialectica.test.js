// Uji modul Dialectica: parse output `trued question --limit 0` + format.
// Murni unit test — tidak menyentuh jaringan atau CLI.
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  DIALECTICA_QUESTIONS,
  parseQuestionOutput,
  formatDialecticaStatus,
} from "../src/dialectica.js";

const run = promisify(execFile);
const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "index.js");

const SAMPLE =
  "QUESTION [settled] https://dialectica.xyz/isr/f7b207e9-5371-4bd3-ae0c-d357b3b5377e\n" +
  "Why do some people get goosebumps when listening to music?\n" +
  "\n" +
  'ANSWERS: {"falsified": 142, "abandoned": 38, "verified": 14, "revealed": 65}\n';

describe("Dialectica", () => {
  it("daftar 7 pertanyaan Edy (Q1–Q7) dengan ISR id", () => {
    assert.equal(DIALECTICA_QUESTIONS.length, 7);
    assert.equal(DIALECTICA_QUESTIONS[4].label, "Q5 goosebumps");
    assert.equal(DIALECTICA_QUESTIONS[4].id, "f7b207e9-5371-4bd3-ae0c-d357b3b5377e");
    for (const q of DIALECTICA_QUESTIONS) {
      assert.match(q.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    }
  });

  it("parse output trued question: status + hitungan ANSWERS", () => {
    const p = parseQuestionOutput(SAMPLE);
    assert.equal(p.status, "settled");
    assert.equal(p.verified, 14);
    assert.equal(p.falsified, 142);
    assert.equal(p.revealed, 65);
    assert.equal(p.abandoned, 38);
    assert.equal(p.error, undefined);
  });

  it("parse pertanyaan in_progress tanpa kunci verified → 0", () => {
    const p = parseQuestionOutput(
      "QUESTION [in_progress] https://dialectica.xyz/isr/dfa6c9eb-07df-423c-b552-7d0d2e432ac6\n" +
        "Why do we experience sleep paralysis?\n" +
        "\n" +
        'ANSWERS: {"revealed": 227, "abandoned": 24, "falsified": 9}\n',
    );
    assert.equal(p.status, "in_progress");
    assert.equal(p.verified, 0);
    assert.equal(p.falsified, 9);
    assert.equal(p.error, undefined);
  });

  it("parse menolak output tanpa baris ANSWERS", () => {
    assert.equal(parseQuestionOutput("QUESTION [settled] x\n").error, "baris ANSWERS tidak ditemukan");
    assert.equal(parseQuestionOutput("").error, "output kosong");
    assert.equal(
      parseQuestionOutput('ANSWERS: {bukan json}\n').error,
      "ANSWERS bukan JSON valid",
    );
  });

  it("format menampilkan total + per pertanyaan + catatan saldo", () => {
    const out = formatDialecticaStatus({
      verifiedTotal: 87,
      falsifiedTotal: 400,
      questionsRead: 7,
      questionsTotal: 7,
      questions: [
        { label: "Q5 goosebumps", verified: 14, falsified: 142, status: "settled" },
        { label: "Q7 sleep paralysis", error: "timeout" },
      ],
      balanceNote: "saldo $TRUED tidak dibaca CLI (sesi CLI tidak ada di VM)",
    });
    assert.match(out, /jawaban terverifikasi: 87/);
    assert.match(out, /Q5 goosebumps: 14 verified \/ 142 falsified \[settled\]/);
    assert.match(out, /Q7 sleep paralysis: tidak terbaca \(timeout\)/);
    assert.match(out, /saldo: /);
  });

  it("bantuan CLI mencantumkan perintah dialectica", async () => {
    const { stdout } = await run(process.execPath, [CLI]);
    assert.match(stdout, /dialectica/);
  });
});
