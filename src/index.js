#!/usr/bin/env node
// mission-tracker — CLI pemantau misi testnet.
// Pemakaian: node src/index.js [flop|kgiwa|tzero|aura|vapi|summary|help]

import { flopStatus, formatFlopStatus } from "./flop.js";
import { kgiwaStatus, formatKgiwaStatus } from "./kgiwa.js";
import { tzeroStatus, formatTzeroStatus } from "./tzero.js";
import { auraStatus, formatAuraStatus } from "./aura.js";
import { vapiStatus, formatVapiStatus } from "./vapi.js";
import { summaryStatus, formatSummaryStatus } from "./summary.js";

const cmd = (process.argv[2] || "help").toLowerCase();

if (cmd === "flop") {
  const s = await flopStatus();
  console.log(formatFlopStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "kgiwa") {
  const s = await kgiwaStatus();
  console.log(formatKgiwaStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "tzero") {
  const s = await tzeroStatus();
  console.log(formatTzeroStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "aura") {
  const s = await auraStatus();
  console.log(formatAuraStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "vapi") {
  const s = await vapiStatus();
  console.log(formatVapiStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "summary") {
  const s = await summaryStatus();
  console.log(formatSummaryStatus(s));
  process.exit(s.ok ? 0 : 1);
}

console.log(`mission-tracker v0.1.0
Pemakaian: node src/index.js <perintah>

Perintah:
  flop   Status FLOP testnet (blok + faucet)
  kgiwa  Status KGIWA (rank/volume/poin)
  tzero  Status Tzero (poin + nilai T0)
  aura   Status Aura (poin + streak)
  vapi   Status vAPI Router (request hari ini + quest)
  summary Ringkasan gabungan semua modul + daftar perhatian
  help   Bantuan ini`);
