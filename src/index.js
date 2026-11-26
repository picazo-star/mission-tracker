#!/usr/bin/env node
// mission-tracker — CLI pemantau misi testnet.
// Pemakaian: node src/index.js [flop|help]

import { flopStatus, formatFlopStatus } from "./flop.js";
import { kgiwaStatus, formatKgiwaStatus } from "./kgiwa.js";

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

console.log(`mission-tracker v0.1.0
Pemakaian: node src/index.js <perintah>

Perintah:
  flop   Status FLOP testnet (blok + faucet)
  kgiwa  Status KGIWA (rank/volume/poin)
  help   Bantuan ini`);
