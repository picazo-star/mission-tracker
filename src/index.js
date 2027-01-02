#!/usr/bin/env node
// mission-tracker — CLI pemantau misi testnet.
// Pemakaian: node src/index.js [flop|kgiwa|tzero|aura|vapi|pexel|firstprint|dialectica|lithium|loqua|metafishtank|decalabs|gamatiles|polyester|lightchain|asichain|buzzchain|nilly|kenomic|globalmpc|zentraone|crytex|asentum|xcroll|seasons|vperp|ravenet|blink|writ|ammora|cancore|bullshot|verio|summary|help]

import { flopStatus, formatFlopStatus } from "./flop.js";
import { kgiwaStatus, formatKgiwaStatus } from "./kgiwa.js";
import { tzeroStatus, formatTzeroStatus } from "./tzero.js";
import { auraStatus, formatAuraStatus } from "./aura.js";
import { vapiStatus, formatVapiStatus } from "./vapi.js";
import { pexelStatus, formatPexelStatus } from "./pexel.js";
import { firstprintStatus, formatFirstprintStatus } from "./firstprint.js";
import { dialecticaStatus, formatDialecticaStatus } from "./dialectica.js";
import { lithiumStatus, formatLithiumStatus } from "./lithium.js";
import { loquaStatus, formatLoquaStatus } from "./loqua.js";
import { metafishtankStatus, formatMetaFishtankStatus } from "./metafishtank.js";
import { decalabsStatus, formatDecalabsStatus } from "./decalabs.js";
import { gamatilesStatus, formatGamatilesStatus } from "./gamatiles.js";
import { polyesterStatus, formatPolyesterStatus } from "./polyester.js";
import { lightchainStatus, formatLightchainStatus } from "./lightchain.js";
import { asichainStatus, formatAsichainStatus } from "./asichain.js";
import { buzzchainStatus, formatBuzzchainStatus } from "./buzzchain.js";
import { nillyStatus, formatNillyStatus } from "./nilly.js";
import { kenomicStatus, formatKenomicStatus } from "./kenomic.js";
import { globalmpcStatus, formatGlobalMpcStatus } from "./globalmpc.js";
import { zentraoneStatus, formatZentraOneStatus } from "./zentraone.js";
import { crytexStatus, formatCrytexStatus } from "./crytex.js";
import { asentumStatus, formatAsentumStatus } from "./asentum.js";
import { xcrollStatus, formatXcrollStatus } from "./xcroll.js";
import { seasonsStatus, formatSeasonsStatus } from "./seasons.js";
import { vperpStatus, formatVperpStatus } from "./vperp.js";
import { ravenetStatus, formatRavenetStatus } from "./ravenet.js";
import { blinkStatus, formatBlinkStatus } from "./blink.js";
import { writStatus, formatWritStatus } from "./writ.js";
import { ammoraStatus, formatAmmoraStatus } from "./ammora.js";
import { cancoreStatus, formatCancoreStatus } from "./cancore.js";
import { bullshotStatus, formatBullshotStatus } from "./bullshot.js";
import { verioStatus, formatVerioStatus } from "./verio.js";
import { summaryStatus, formatSummaryStatus } from "./summary.js";

const cmd = (process.argv[2] || "help").toLowerCase();

if (cmd === "flop") {
  const s = await flopStatus();
  console.log(formatFlopStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "kgiwa") {
  const forceFull = process.argv.slice(3).includes("--full");
  const s = await kgiwaStatus(undefined, { forceFull });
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

if (cmd === "pexel") {
  const s = await pexelStatus();
  console.log(formatPexelStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "firstprint") {
  const s = await firstprintStatus();
  console.log(formatFirstprintStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "dialectica") {
  const s = await dialecticaStatus();
  console.log(formatDialecticaStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "lithium") {
  const s = await lithiumStatus();
  console.log(formatLithiumStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "loqua") {
  const s = loquaStatus();
  console.log(formatLoquaStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "metafishtank") {
  const s = metafishtankStatus();
  console.log(formatMetaFishtankStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "decalabs") {
  const s = decalabsStatus();
  console.log(formatDecalabsStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "gamatiles") {
  const s = gamatilesStatus();
  console.log(formatGamatilesStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "polyester") {
  const s = polyesterStatus();
  console.log(formatPolyesterStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "lightchain") {
  const s = await lightchainStatus();
  console.log(formatLightchainStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "asichain") {
  const s = await asichainStatus();
  console.log(formatAsichainStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "buzzchain") {
  const s = await buzzchainStatus();
  console.log(formatBuzzchainStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "nilly") {
  const s = nillyStatus();
  console.log(formatNillyStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "kenomic") {
  const s = await kenomicStatus();
  console.log(formatKenomicStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "globalmpc") {
  const s = globalmpcStatus();
  console.log(formatGlobalMpcStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "zentraone") {
  const s = zentraoneStatus();
  console.log(formatZentraOneStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "crytex") {
  const s = crytexStatus();
  console.log(formatCrytexStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "asentum") {
  const s = asentumStatus();
  console.log(formatAsentumStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "xcroll") {
  const s = xcrollStatus();
  console.log(formatXcrollStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "seasons") {
  const s = seasonsStatus();
  console.log(formatSeasonsStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "vperp") {
  const s = vperpStatus();
  console.log(formatVperpStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "ravenet") {
  const s = ravenetStatus();
  console.log(formatRavenetStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "blink") {
  const s = blinkStatus();
  console.log(formatBlinkStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "writ") {
  const s = writStatus();
  console.log(formatWritStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "ammora") {
  const s = ammoraStatus();
  console.log(formatAmmoraStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "cancore") {
  const s = cancoreStatus();
  console.log(formatCancoreStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "bullshot") {
  const s = bullshotStatus();
  console.log(formatBullshotStatus(s));
  process.exit(s.ok ? 0 : 1);
}

if (cmd === "verio") {
  const s = verioStatus();
  console.log(formatVerioStatus(s));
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
  kgiwa  Status KGIWA (rank/volume/poin) — tambah --full untuk
         memaksa pemindaian penuh (validasi ulang cache)
  tzero  Status Tzero (poin + nilai T0)
  aura   Status Aura (poin + streak)
  vapi   Status vAPI Router (request hari ini + quest)
  pexel  Status PEXEL watch-only (harga/likuiditas/volume 24j + alert)
  firstprint Status Firstprint (poin/streak/prediksi + saldo TestFPT)
  dialectica Status Dialectica (jawaban terverifikasi Q1–Q7, monitor-only)
  lithium Status Lithium (saldo + nonce + run harian 25 tx, posisi bersih)
  loqua  Status Loqua (poin/check-in/chat harian + status snapshot)
  metafishtank Status MetaFishtank (FP/valid days/tugas harian, Season 2)
  decalabs Status DecaLabs (poin/level/streak + task terbuka & tenggat)
  gamatiles Status Gamatiles (tile harian GIWA Sepolia + sisa kiln)
  polyester Status Polyester (10 trade + 10 swap harian testnet, min 3.000 USDT/leg)
  lightchain Status Lightchain (saldo LCAI/nonce/kontrak, chain 8200)
  asichain Status ASI Chain (saldo ASI + kelayakan faucet, blockDAG)
  buzzchain Status BuzzChain (seat #2842/pending BUZZ/blok sequencer)
  nilly  Status nilly (trade harian 0,0001 ETH/estimasi poin/koin graduated)
  kenomic Status Kenomic (saldo ETH/K2USD/NASGR Arbitrum Sepolia + poin terakhir)
  globalmpc Status GlobalMPC (run harian/terblokir 429/state terverifikasi terakhir)
  zentraone Status ZentraOne (XP/peringkat/Quest Progress dari catatan run harian)
  crytex Status Crytex (saldo USD/CTX bebas + staking dari catatan run 6 jam)
  asentum Status Asentum (XP/rank/streak/saldo ASE dari catatan run harian)
  xcroll Status Xcroll (poin/misi/check-in dari catatan run harian)
  seasons Status Seasons (streak check-in Holiday/$SEAS/klaim on hold dari catatan run harian)
  vperp  Status VPERP (trade harian/PnL/equity/rank dari state runner)
  ravenet Status RaveNet (tx harian multi-testnet/PTS belum tercatat dari state runner)
  blink  Status Blink (equity/volume/fitur harian dari catatan run)
  writ   Status Writ.fi (posisi opsi BTC harian GIWA Sepolia dari state runner)
  ammora Status Ammora (launch token harian Picazo Launchpad + klaim fee dari state runner)
  cancore Status Cancore Genesis (PTS/rank/drop mingguan dari catatan pantau; trading mainnet di-skip)
  bullshot Status Bullshot/Bullgem (login terblokir/keadaan terverifikasi dari catatan run harian)
  verio  Status Verio (total poin/quest harian/streak check-in dari state runner)
  summary Ringkasan gabungan semua modul + daftar perhatian
  help   Bantuan ini`);
