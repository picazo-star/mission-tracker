// Status Dialectica — jawaban terverifikasi atas 7 pertanyaan Edy.
// Dibaca dari API publik Dialectica lewat CLI `trued` (python3, stdlib only)
// di ~/workspace/dialectica-skills/skills/dialectica/scripts/trued.py:
// `trued question <isrId> --limit 0` mencetak status pertanyaan + hitungan
// ANSWERS {falsified, abandoned, verified, revealed} tanpa butuh sesi login.
// Saldo $TRUED TIDAK dibaca di sini: `trued status` butuh sesi CLI yang
// tidak ada di VM (~/.dialectica/session missing); saldo terakhir yang
// terverifikasi lewat browser adalah 6,1 $TRUED (7 Des 2026, 87 jawaban
// terverifikasi). Fase tanya sudah selesai — fee pertanyaan berikutnya
// 1,3504 $TRUED (> reward) — jadi modul ini monitor-only, tidak pernah
// membuat pertanyaan, jawaban, atau memakai private key.

import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const TRUED_PY = join(
  homedir(),
  "workspace",
  "dialectica-skills",
  "skills",
  "dialectica",
  "scripts",
  "trued.py",
);
const TRUED_TIMEOUT_MS = 20000;

// 7 pertanyaan Edy (Q1–Q7), ISR id + label singkat. URL lengkap:
// https://dialectica.xyz/isr/<id>
export const DIALECTICA_QUESTIONS = [
  { label: "Q1 Bulan", id: "af34da2f-9300-4f24-9d2a-1a6574ebc764" },
  { label: "Q2 déjà vu", id: "1ee3fd1a-154b-4f8c-9e52-b713dc2e6401" },
  { label: "Q3 placebo", id: "7cf196b5-205c-4003-883f-63a15494d250" },
  { label: "Q4 satiety", id: "de08d025-1982-48c7-b6b5-1d95eb5d5bc9" },
  { label: "Q5 goosebumps", id: "f7b207e9-5371-4bd3-ae0c-d357b3b5377e" },
  { label: "Q6 voice in recordings", id: "a46540e3-a62b-498a-937a-958540a4104a" },
  { label: "Q7 sleep paralysis", id: "dfa6c9eb-07df-423c-b552-7d0d2e432ac6" },
];

// Parse output `trued question <id> --limit 0`:
//   QUESTION [settled] https://dialectica.xyz/isr/<id>
//   <judul pertanyaan>
//
//   ANSWERS: {"falsified": 142, "abandoned": 38, "verified": 14, "revealed": 65}
// Kembalikan { status, verified, falsified, revealed, abandoned } atau
// { error } — tidak pernah throw.
export function parseQuestionOutput(text) {
  if (typeof text !== "string" || !text.trim()) {
    return { error: "output kosong" };
  }
  const statusMatch = text.match(/^QUESTION \[([^\]]+)\]/m);
  const answersMatch = text.match(/^ANSWERS: (\{.*\})$/m);
  if (!answersMatch) return { error: "baris ANSWERS tidak ditemukan" };
  let counts;
  try {
    counts = JSON.parse(answersMatch[1]);
  } catch {
    return { error: "ANSWERS bukan JSON valid" };
  }
  if (typeof counts !== "object" || counts === null) {
    return { error: "ANSWERS bukan objek" };
  }
  // Pertanyaan yang belum punya jawaban terverifikasi (mis. Q7 sleep
  // paralysis, in_progress) tidak menyertakan kunci "verified" sama sekali
  // — perlakukan kunci yang hilang sebagai 0, bukan error.
  return {
    status: statusMatch ? statusMatch[1] : null,
    verified: typeof counts.verified === "number" ? counts.verified : 0,
    falsified: typeof counts.falsified === "number" ? counts.falsified : 0,
    revealed: typeof counts.revealed === "number" ? counts.revealed : null,
    abandoned: typeof counts.abandoned === "number" ? counts.abandoned : null,
  };
}

async function readOneQuestion(q) {
  try {
    const { stdout } = await run(
      "python3",
      [TRUED_PY, "question", q.id, "--limit", "0"],
      { timeout: TRUED_TIMEOUT_MS, maxBuffer: 1024 * 1024 },
    );
    const parsed = parseQuestionOutput(stdout);
    if (parsed.error) return { ...q, error: parsed.error };
    return { ...q, ...parsed };
  } catch (e) {
    return { ...q, error: e.code === "ETIMEDOUT" ? "timeout" : (e.message ?? String(e)) };
  }
}

export async function dialecticaStatus() {
  const questions = await Promise.all(DIALECTICA_QUESTIONS.map(readOneQuestion));
  const okQuestions = questions.filter((q) => typeof q.verified === "number");
  const verifiedTotal = okQuestions.reduce((n, q) => n + q.verified, 0);
  const falsifiedTotal = okQuestions.reduce((n, q) => n + q.falsified, 0);
  return {
    api: "https://dialectica.xyz",
    questions,
    questionsRead: okQuestions.length,
    questionsTotal: DIALECTICA_QUESTIONS.length,
    verifiedTotal,
    falsifiedTotal,
    balanceNote:
      "saldo $TRUED tidak dibaca CLI (sesi CLI tidak ada di VM) — terakhir terverifikasi 6,1 $TRUED, 7 Des 2026 via browser",
    ok: okQuestions.length === DIALECTICA_QUESTIONS.length,
  };
}

export function formatDialecticaStatus(s) {
  const lines = ["Dialectica — $TRUED (monitor-only, fase tanya selesai)"];
  lines.push(
    `  jawaban terverifikasi: ${s.verifiedTotal.toLocaleString("id-ID")} ` +
      `(terbaca ${s.questionsRead}/${s.questionsTotal} pertanyaan; falsified ${s.falsifiedTotal.toLocaleString("id-ID")})`,
  );
  for (const q of s.questions) {
    if (typeof q.verified === "number") {
      lines.push(
        `  ${q.label}: ${q.verified} verified / ${q.falsified} falsified` +
          (q.status ? ` [${q.status}]` : ""),
      );
    } else {
      lines.push(`  ${q.label}: tidak terbaca (${q.error ?? "?"})`);
    }
  }
  lines.push(`  saldo: ${s.balanceNote}`);
  return lines.join("\n");
}
