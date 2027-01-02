// Perintah summary — ringkasan gabungan semua modul misi dalam satu tampilan.
// Menjalankan tiga puluh tiga modul status secara paralel (Promise.allSettled) supaya
// satu modul yang gagal/tidak terjangkau tidak menggagalkan modul lain, dan
// tiap modul dibatasi MODULE_TIMEOUT_MS (90 dtk) supaya satu modul yang
// menggantung tidak menahan seluruh ringkasan — modul itu dilaporkan TIMEOUT.
// Setiap modul tetap menampilkan formatnya sendiri; summary menambahkan
// hitungan modul OK dan daftar "perhatian" (aksi tertunda / data tidak
// tersedia) yang dirangkum dari hasil tiap modul. Modul ini read-only:
// tidak mengirim transaksi, tidak memakai private key, tidak memakai key
// Router vAPI — sama seperti modul-modul yang digabungkannya.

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

const MODULES = [
  { key: "flop", label: "FLOP testnet", run: flopStatus, format: formatFlopStatus },
  { key: "kgiwa", label: "KGIWA", run: kgiwaStatus, format: formatKgiwaStatus },
  { key: "tzero", label: "Tzero", run: tzeroStatus, format: formatTzeroStatus },
  { key: "aura", label: "Aura", run: auraStatus, format: formatAuraStatus },
  { key: "vapi", label: "vAPI Router", run: vapiStatus, format: formatVapiStatus },
  { key: "pexel", label: "PEXEL watch", run: pexelStatus, format: formatPexelStatus },
  { key: "firstprint", label: "Firstprint", run: firstprintStatus, format: formatFirstprintStatus },
  { key: "dialectica", label: "Dialectica", run: dialecticaStatus, format: formatDialecticaStatus },
  { key: "lithium", label: "Lithium", run: lithiumStatus, format: formatLithiumStatus },
  { key: "loqua", label: "Loqua", run: loquaStatus, format: formatLoquaStatus },
  { key: "metafishtank", label: "MetaFishtank", run: metafishtankStatus, format: formatMetaFishtankStatus },
  { key: "decalabs", label: "DecaLabs", run: decalabsStatus, format: formatDecalabsStatus },
  { key: "gamatiles", label: "Gamatiles", run: gamatilesStatus, format: formatGamatilesStatus },
  { key: "polyester", label: "Polyester", run: polyesterStatus, format: formatPolyesterStatus },
  { key: "lightchain", label: "Lightchain", run: lightchainStatus, format: formatLightchainStatus },
  { key: "asichain", label: "ASI Chain", run: asichainStatus, format: formatAsichainStatus },
  { key: "buzzchain", label: "BuzzChain", run: buzzchainStatus, format: formatBuzzchainStatus },
  { key: "nilly", label: "nilly", run: nillyStatus, format: formatNillyStatus },
  { key: "kenomic", label: "Kenomic", run: kenomicStatus, format: formatKenomicStatus },
  { key: "globalmpc", label: "GlobalMPC", run: globalmpcStatus, format: formatGlobalMpcStatus },
  { key: "zentraone", label: "ZentraOne", run: zentraoneStatus, format: formatZentraOneStatus },
  { key: "crytex", label: "Crytex", run: crytexStatus, format: formatCrytexStatus },
  { key: "asentum", label: "Asentum", run: asentumStatus, format: formatAsentumStatus },
  { key: "xcroll", label: "Xcroll", run: xcrollStatus, format: formatXcrollStatus },
  { key: "seasons", label: "Seasons", run: seasonsStatus, format: formatSeasonsStatus },
  { key: "vperp", label: "VPERP", run: vperpStatus, format: formatVperpStatus },
  { key: "ravenet", label: "RaveNet", run: ravenetStatus, format: formatRavenetStatus },
  { key: "blink", label: "Blink", run: blinkStatus, format: formatBlinkStatus },
  { key: "writ", label: "Writ.fi", run: writStatus, format: formatWritStatus },
  { key: "ammora", label: "Ammora", run: ammoraStatus, format: formatAmmoraStatus },
  { key: "cancore", label: "Cancore Genesis", run: cancoreStatus, format: formatCancoreStatus },
  { key: "bullshot", label: "Bullshot/Bullgem", run: bullshotStatus, format: formatBullshotStatus },
  { key: "verio", label: "Verio", run: verioStatus, format: formatVerioStatus },
];

// Batas waktu per modul di summary: tiap modul sudah punya timeout fetch
// sendiri, tapi guard ini memastikan satu modul yang menggantung (mis. RPC
// lambat di luar timeout fetch, atau pemindaian log KGIWA yang panjang)
// tidak menahan seluruh ringkasan selamanya. Modul yang kehabisan waktu
// dilaporkan TIMEOUT, modul lain tetap jalan.
export const MODULE_TIMEOUT_MS = 90000;

export function runWithTimeout(promise, ms = MODULE_TIMEOUT_MS) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Tanggal hari ini (WIB) sebagai YYYY-MM-DD.
function todayWib() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// Kumpulkan "perhatian" dari hasil tiap modul: aksi tertunda atau data yang
// tidak tersedia. Tidak pernah throw; modul yang gagal sudah ditandai di
// hasil agregasi. Diekspor supaya bisa diuji dengan data sintetis.
export function collectAlerts(results) {
  const alerts = [];
  for (const m of MODULES) {
    const r = results[m.key];
    if (r && r.ok === false && r.timeout)
      alerts.push(
        `${m.label}: timeout — modul tidak merespons dalam ${MODULE_TIMEOUT_MS / 1000} dtk`,
      );
  }
  const flop = results.flop?.value;
  if (flop && flop.ok === false && flop.chainError)
    alerts.push(`FLOP: chain tidak terjangkau (${flop.chainError})`);
  if (flop && flop.faucetReady === false)
    alerts.push("FLOP: faucet belum ready — klaim belum bisa");
  if (flop && flop.faucetError)
    alerts.push(`FLOP: faucet error (${flop.faucetError})`);
  const kgiwa = results.kgiwa?.value;
  if (kgiwa && kgiwa.ok === false && kgiwa.chainError)
    alerts.push(`KGIWA: RPC GIWA tidak terjangkau (${kgiwa.chainError})`);
  if (kgiwa?.mine?.rank === null)
    alerts.push("KGIWA: EOA belum ada Trade di launchpad");
  const tzero = results.tzero?.value;
  if (tzero && tzero.ok === false && tzero.chainError)
    alerts.push(`Tzero: RPC Base Sepolia tidak terjangkau (${tzero.chainError})`);
  if (tzero?.pointsError)
    alerts.push("Tzero: poin tidak tersedia — API poin mati sejak 19 Nov 2026");
  if (typeof tzero?.t0ValueEth === "number" && tzero.t0ValueEth < 1.1 && tzero.t0Balance > 0)
    alerts.push(
      `Tzero: nilai T0 ${tzero.t0ValueEth.toFixed(4)} ETH masih di bawah target jual 1,1 ETH`,
    );
  const aura = results.aura?.value;
  if (aura && aura.ok === false && aura.chainError)
    alerts.push(`Aura: RPC LitVM tidak terjangkau (${aura.chainError})`);
  if (aura?.pointsError)
    alerts.push(`Aura: poin/streak tidak tersedia (${aura.pointsError})`);
  if (typeof aura?.streak === "number" && aura.streak < aura.streakTarget)
    alerts.push(
      `Aura: streak login ${aura.streak}/${aura.streakTarget} hari${aura.loginClaimable ? " — klaim hari ini TERSEDIA" : ""}`,
    );
  const vapi = results.vapi?.value;
  if (vapi?.keyRevokePending)
    alerts.push("vAPI: revoke Router key di dashboard masih menunggu aksi Edy");
  if (vapi && vapi.routerReachable === false)
    alerts.push(`vAPI: endpoint Router tidak terjangkau (${vapi.routerError})`);
  if (vapi && vapi.requestToday === false)
    alerts.push("vAPI: belum ada request Router hari ini");
  const pexel = results.pexel?.value;
  if (pexel && pexel.ok === false && pexel.apiError)
    alerts.push(`PEXEL: DexScreener tidak terjangkau (${pexel.apiError})`);
  if (pexel?.alerts?.length)
    for (const a of pexel.alerts) alerts.push(`PEXEL ALERT: ${a}`);
  const fp = results.firstprint?.value;
  if (fp?.pointsError)
    alerts.push(`Firstprint: poin tidak tersedia (${fp.pointsError})`);
  if (fp?.canClaimDaily)
    alerts.push("Firstprint: klaim harian TERSEDIA");
  const dc = results.dialectica?.value;
  if (dc && dc.questionsRead < dc.questionsTotal)
    alerts.push(
      `Dialectica: hanya ${dc.questionsRead}/${dc.questionsTotal} pertanyaan terbaca`,
    );
  const li = results.lithium?.value;
  if (li && li.ok === false && li.rpcError)
    alerts.push(`Lithium: RPC LitVM tidak terjangkau (${li.rpcError})`);
  if (li?.lastRun && li.positionsClean === false)
    alerts.push("Lithium: posisi akhir run harian TIDAK BERSIH — cek log harian");
  if (li && !li.lastRun)
    alerts.push("Lithium: run harian 25 tx belum tercatat di log hari ini");
  const lq = results.loqua?.value;
  if (lq?.latest?.snapshotAnnounced === true)
    alerts.push("Loqua: SNAPSHOT DIUMUMKAN — hentikan klaim harian, laporkan ke Edy");
  if (lq && !lq.latest)
    alerts.push(`Loqua: run harian tidak terbaca (${lq.readError})`);
  if (lq?.latest && lq.latest.checkInDone !== true)
    alerts.push("Loqua: check-in hari ini belum tercatat");
  const mf = results.metafishtank?.value;
  if (mf && !mf.latest)
    alerts.push(`MetaFishtank: run harian tidak terbaca (${mf.readError})`);
  if (mf?.latest && mf.latest.validDay !== true)
    alerts.push("MetaFishtank: hari ini BELUM VALID — cek tugas yang gagal di log run");
  if (mf?.latest?.patrol === false)
    alerts.push("MetaFishtank: patrol gagal (server 422) — coba lagi besok");
  if (mf?.latest && mf.latest.daysLeft !== null && mf.latest.daysLeft <= 3)
    alerts.push(`MetaFishtank: Season 2 berakhir ${mf.latest.daysLeft} hari lagi (16 Des 2026)`);
  const dl = results.decalabs?.value;
  if (dl && !dl.latest)
    alerts.push(`DecaLabs: file state tidak terbaca (${dl.readError})`);
  if (dl?.latest?.stale)
    alerts.push("DecaLabs: data cek terakhir BASI (>6 jam) — cron cek mungkin berhenti");
  for (const t of dl?.latest?.urgent ?? [])
    alerts.push(
      `DecaLabs: task "${t.name}" +${t.points} tutup ${t.hoursLeft.toFixed(1)} jam lagi — langkah Edy (posting X)`,
    );
  if (dl?.latest?.streakAtRisk)
    alerts.push(
      `DecaLabs: streak ${dl.latest.streakWeeks} minggu BERISIKO — belum ada poin minggu ini`,
    );
  const gt = results.gamatiles?.value;
  if (gt && !gt.latest)
    alerts.push(`Gamatiles: file tiles tidak terbaca (${gt.readError})`);
  if (gt?.latest?.stale)
    alerts.push(
      `Gamatiles: launch terakhir ${gt.latest.daysSinceLatest} hari lalu — run harian mungkin terlewat`,
    );
  if (gt?.latest?.kilnClosed)
    alerts.push("Gamatiles: kiln diperkirakan sudah tutup — cek pengumuman hasil Heat");
  else if (gt?.latest && gt.latest.kilnDaysLeft !== null && gt.latest.kilnDaysLeft <= 3)
    alerts.push(
      `Gamatiles: kiln diperkirakan tutup ${gt.latest.kilnDaysLeft} hari lagi (${gt.latest.kilnClose})`,
    );
  const pe = results.polyester?.value;
  if (pe?.stale)
    alerts.push(
      pe.latestDate
        ? `Polyester: run terakhir ${pe.latestDate} — run harian hari ini belum tercatat`
        : "Polyester: belum ada run harian tercatat",
    );
  if (pe && !pe.stale && pe.trade?.readError)
    alerts.push(`Polyester: file trade tidak terbaca (${pe.trade.readError})`);
  if (pe && !pe.stale && pe.swap?.readError)
    alerts.push(`Polyester: file swap tidak terbaca (${pe.swap.readError})`);
  if (pe?.trade && !pe.trade.readError && pe.trade.status !== "completed")
    alerts.push(`Polyester: trade status ${pe.trade.status ?? "?"} (${pe.trade.tradesDone}/10)`);
  if (pe?.swap && !pe.swap.readError && pe.swap.status !== "completed")
    alerts.push(
      `Polyester: swap status ${pe.swap.status ?? "?"} (${pe.swap.swapsDone}/10)${pe.swap.error ? ` — ${pe.swap.error}` : ""}`,
    );
  if (pe?.trade?.belowMinNotional)
    alerts.push(
      `Polyester: notional trade terkecil ${pe.trade.minNotionalUsdt.toFixed(2)} USDT di bawah minimum 3.000 USDT/leg — saldo testnet menipis?`,
    );
  if (pe?.swap?.belowMinNotional)
    alerts.push(
      `Polyester: notional swap terkecil ${pe.swap.minNotionalUsdt.toFixed(2)} USDT di bawah minimum 3.000 USDT/leg`,
    );
  const lc = results.lightchain?.value;
  if (lc && lc.ok === false && lc.rpcError)
    alerts.push(`Lightchain: RPC tidak terjangkau (${lc.rpcError})`);
  if (lc && !lc.rpcError && lc.contractAlive === false)
    alerts.push("Lightchain: kontrak tidak ada kode — chain mungkin di-reset");
  if (lc?.lowBalance)
    alerts.push(`Lightchain: saldo ${lc.balanceLcai.toFixed(4)} LCAI rendah — klaim faucet 2 LCAI`);
  const ac = results.asichain?.value;
  if (ac && ac.ok === false && ac.apiError)
    alerts.push(`ASI Chain: API faucet tidak terjangkau (${ac.apiError})`);
  if (ac?.lowBalance)
    alerts.push(`ASI Chain: saldo ${ac.balanceAsi.toFixed(4)} ASI rendah — klaim faucet ${ac.faucetAmountAsi ?? 100} ASI`);
  const bc = results.buzzchain?.value;
  if (bc && bc.ok === false && bc.rpcError)
    alerts.push(`BuzzChain: RPC Sepolia tidak terjangkau (${bc.rpcError})`);
  if (bc && !bc.rpcError && bc.stillStaked === false)
    alerts.push(`BuzzChain: seat #${bc.seatId} tidak lagi ter-stake atas nama EOA (stakerOf=${bc.staker ?? "?"})`);
  if (bc?.claimable)
    alerts.push(`BuzzChain: pending ${bc.pendingBuzz.toFixed(5)} BUZZ >= 1 BUZZ — siap klaim`);
  const nl = results.nilly?.value;
  if (nl && !nl.latest)
    alerts.push(`nilly: state harian tidak terbaca (${nl.readError})`);
  if (nl?.latest?.stale)
    alerts.push(
      `nilly: trade terakhir ${nl.latest.state.lastDate} (${nl.latest.daysSinceLast} hari lalu) — run harian mungkin terlewat`,
    );
  if (nl?.latest?.stateLogMismatch)
    alerts.push(
      `nilly: state/log tidak sinkron (state ${nl.latest.state.lastDate}, log ${nl.latest.log.latest.date})`,
    );
  if (nl?.latest?.state?.duplicateMarkets)
    alerts.push(
      `nilly: ${nl.latest.state.duplicateMarkets} market duplikat di daily-state.json — state mungkin rusak`,
    );
  const km = results.kenomic?.value;
  if (km && km.ok === false && km.rpcError)
    alerts.push(`Kenomic: RPC Arbitrum Sepolia tidak terjangkau (${km.rpcError})`);
  if (km && !km.rpcError && km.chainOk === false)
    alerts.push(`Kenomic: RPC menjawab chain ${km.chainId}, bukan 421614`);
  if (km?.lowEth)
    alerts.push(`Kenomic: saldo ${km.ethBalance.toFixed(5)} ETH rendah — gas rutinitas harian menipis`);
  if (km?.lowK2usd)
    alerts.push(`Kenomic: saldo ${km.k2usdBalance.toFixed(2)} K2USD rendah — mint harian maks 50.000 dulu`);
  const gm = results.globalmpc?.value;
  if (gm && !gm.latest)
    alerts.push(`GlobalMPC: run log tidak terbaca (${gm.readError})`);
  if (gm?.latest?.stale)
    alerts.push(
      `GlobalMPC: run terakhir ${gm.latest.latest.date} (${gm.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (gm?.latest?.latest?.blocked429)
    alerts.push(
      `GlobalMPC: TERBLOKIR 429 Vercel checkpoint ${gm.latest.blockedStreak} hari berturut-turut — cek harian saja, tanpa workaround`,
    );
  const zo = results.zentraone?.value;
  if (zo && !zo.latest)
    alerts.push(`ZentraOne: catatan run harian tidak terbaca (${zo.readError})`);
  if (zo?.latest?.stale)
    alerts.push(
      `ZentraOne: run terakhir ${zo.latest.latest.date} (${zo.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (zo?.latest && zo.latest.latest.questDone !== null && !zo.latest.questComplete)
    alerts.push(
      `ZentraOne: Quest Progress ${zo.latest.latest.questDone}/${zo.latest.latest.questTotal} belum tuntas`,
    );
  const cx = results.crytex?.value;
  if (cx && !cx.latest)
    alerts.push(`Crytex: catatan run 6 jam tidak terbaca (${cx.readError})`);
  if (cx?.latest?.stale)
    alerts.push(
      `Crytex: run terakhir ${cx.latest.latest.date} (${cx.latest.daysSinceLatest} hari lalu) — cron 6 jam mungkin terlewat`,
    );
  if (cx?.latest?.restakeReady)
    alerts.push("Crytex: CTX bebas >= 1.000 — siap stake ulang");
  if (cx?.latest?.withdrawReady)
    alerts.push("Crytex: USD bebas >= $10 — siap withdraw BEP20 (cek kunci bonus di docs resmi)");
  const as = results.asentum?.value;
  if (as && !as.latest)
    alerts.push(`Asentum: catatan run harian tidak terbaca (${as.readError})`);
  if (as?.latest?.stale)
    alerts.push(
      `Asentum: run terakhir ${as.latest.latest.date} (${as.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (as?.latest?.wormholeReady)
    alerts.push("Asentum: saldo >= 5 ASE — Wormhole City Practice siap dimainkan");
  if (as?.latest?.latest?.faucetRejected)
    alerts.push("Asentum: faucet dashboard ditolak (X strength belum ter-skor) — faucet Telegram 5 ASE/jam adalah klik Edy");
  const xc = results.xcroll?.value;
  if (xc && !xc.latest)
    alerts.push(`Xcroll: catatan run harian tidak terbaca (${xc.readError})`);
  if (xc?.latest?.stale)
    alerts.push(
      `Xcroll: run terakhir ${xc.latest.latest.date} (${xc.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (xc?.latest?.latest?.snapshotAnnounced)
    alerts.push("Xcroll: SNAPSHOT DIUMUMKAN — hentikan rutinitas harian, laporkan ke Edy");
  if (xc?.latest?.latest?.onchainBlocked)
    alerts.push("Xcroll: onchain check-in +60P & vote poll +40P terblokir dialog wallet ekstensi");
  if (xc?.latest?.latest?.replyBlocked)
    alerts.push("Xcroll: Reply today's post +20P menunggu reply Edy sendiri");
  if (xc?.latest?.latest?.telegramBlocked)
    alerts.push("Xcroll: Telegram daily message +10P menunggu login Telegram Web Edy");
  const sn = results.seasons?.value;
  if (sn && !sn.latest)
    alerts.push(`Seasons: catatan run harian tidak terbaca (${sn.readError})`);
  if (sn?.latest?.stale)
    alerts.push(
      `Seasons: run terakhir ${sn.latest.latest.date} (${sn.latest.daysSinceLatest} hari lalu) — check-in harian mungkin terlewat`,
    );
  if (sn?.latest?.latest?.checkInFailed)
    alerts.push("Seasons: check-in terakhir BELUM tercatat (gagal Turnstile) — Edy perlu check-in manual");
  if (sn?.latest?.latest?.onHold)
    alerts.push(
      `Seasons: klaim $SEAS ON HOLD${sn.latest.latest.underReview ? " (wallet under review tim Seasons)" : ""} — klaim butuh tanda tangan Edy, tidak otomatis`,
    );
  if (sn?.latest?.latest?.snapshotAnnounced)
    alerts.push("Seasons: SNAPSHOT DIUMUMKAN — hentikan check-in harian, laporkan ke Edy");
  const vp = results.vperp?.value;
  if (vp && !vp.latest)
    alerts.push(`VPERP: state runner tidak terbaca (${vp.readError})`);
  if (vp?.latest?.stale)
    alerts.push(
      `VPERP: run terakhir ${vp.latest.date} (${vp.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (vp?.latest?.tradesOpen)
    alerts.push(
      `VPERP: ${vp.latest.tradesOpen} posisi MASIH TERBUKA — orphan tanpa monitoring TP/SL lokal?`,
    );
  const rn = results.ravenet?.value;
  if (rn && !rn.latest)
    alerts.push(`RaveNet: state runner tidak terbaca (${rn.readError})`);
  if (rn?.latest?.stale)
    alerts.push(
      `RaveNet: run terakhir ${rn.latest.day} (${rn.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (rn?.latest?.unrecorded)
    alerts.push(
      `RaveNet: ${rn.latest.unrecorded} tx belum tercatat — menunggu record+verify+claim Edy di wallet app`,
    );
  const bl = results.blink?.value;
  if (bl && !bl.latest)
    alerts.push(`Blink: catatan run harian tidak terbaca (${bl.readError})`);
  if (bl?.latest?.stale)
    alerts.push(
      `Blink: run terakhir ${bl.latest.latest.date} (${bl.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (bl?.latest?.latest?.pointsMentioned)
    alerts.push("Blink: poin/quest/referral/snapshot DISEBUT di catatan run terakhir — cek!");
  if (bl?.latest?.latest && !bl.latest.latest.featuresComplete)
    alerts.push(
      `Blink: fitur run terakhir ${bl.latest.latest.features.length}/5 — belum lengkap`,
    );
  const wr = results.writ?.value;
  if (wr && !wr.latest)
    alerts.push(`Writ.fi: state runner tidak terbaca (${wr.readError})`);
  if (wr?.latest?.stale)
    alerts.push(
      `Writ.fi: run terakhir ${wr.latest.latest.date} (${wr.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (wr?.latest?.latest && !wr.latest.latest.complete)
    alerts.push(
      `Writ.fi: posisi run terakhir ${wr.latest.latest.count}/${wr.latest.latest.target} — belum lengkap`,
    );
  const am = results.ammora?.value;
  if (am && !am.latest)
    alerts.push(`Ammora: state runner tidak terbaca (${am.readError})`);
  if (am?.latest?.stale)
    alerts.push(
      `Ammora: run terakhir ${am.latest.latest.date} (${am.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (am?.latest?.latest && !am.latest.latest.complete)
    alerts.push(
      `Ammora: launch harian ${am.latest.latest.symbol ?? "?"} belum lengkap (launch/buy/klaim fee)`,
    );
  if (am?.latest?.duplicateDates)
    alerts.push(`Ammora: ${am.latest.duplicateDates} tanggal duplikat di state runner`);
  const cc = results.cancore?.value;
  if (cc && !cc.latest)
    alerts.push(`Cancore: catatan pantau mingguan tidak terbaca (${cc.readError})`);
  if (cc?.latest?.stale)
    alerts.push(
      `Cancore: cek terakhir ${cc.latest.latest.date} (${cc.latest.daysSinceCheck} hari lalu) — pantau mingguan mungkin terlewat`,
    );
  if (cc?.latest?.daysToNextDrop !== null && cc?.latest?.daysToNextDrop !== undefined && cc.latest.daysToNextDrop <= 1)
    alerts.push(
      cc.latest.daysToNextDrop >= 0
        ? `Cancore: weekly drop ${cc.latest.latest.nextDrop} — poin Genesis Voice/referral masuk saat drop`
        : `Cancore: weekly drop ${cc.latest.latest.nextDrop} sudah lewat — poin belum terverifikasi di pantau berikutnya`,
    );
  if (cc?.latest?.taskDeadlinePassed && cc.latest.latest.taskUnsubmitted)
    alerts.push("Cancore: task Genesis Voice terakhir lewat tenggat belum disubmit saat dicek");
  const bs = results.bullshot?.value;
  if (bs && !bs.latest)
    alerts.push(`Bullshot: catatan run harian tidak terbaca (${bs.readError})`);
  if (bs?.latest?.stale)
    alerts.push(
      `Bullshot: run terakhir ${bs.latest.latest.date} (${bs.latest.daysSinceLatest} hari lalu) — run harian mungkin terlewat`,
    );
  if (bs?.latest?.latest?.loginBlocked)
    alerts.push(
      `Bullshot: login TERBLOKIR ${bs.latest.blockedStreak} run berturut-turut (situs guest Not connected) — quest/mining tidak jalan, keadaan terverifikasi terakhir tetap 22 Des 2026`,
    );
  if (bs?.latest?.latest?.snapshotAnnounced)
    alerts.push("Bullshot: SNAPSHOT DIUMUMKAN — hentikan rutinitas harian, laporkan ke Edy");
  const vr = results.verio?.value;
  if (vr && !vr.latest)
    alerts.push(`Verio: state runner tidak terbaca (${vr.readError})`);
  if (vr?.latest?.stale)
    alerts.push(
      `Verio: run terakhir ${vr.latest.runDateWib} (${vr.latest.daysSinceRun} hari lalu) — run harian mungkin terlewat`,
    );
  if (vr?.latest && !vr.latest.dailyComplete && !vr.latest.stale)
    alerts.push(
      `Verio: quest harian ${vr.latest.todayUtc} (UTC) belum lengkap (${Object.entries(vr.latest.dailyToday)
        .filter(([, done]) => !done)
        .map(([q]) => q)
        .join(", ")})`,
    );
  return alerts;
}

export async function summaryStatus() {
  const date = todayWib();
  const settled = await Promise.allSettled(
    MODULES.map((m) => runWithTimeout(m.run())),
  );
  const results = {};
  let modulesOk = 0;
  let modulesRan = 0;
  MODULES.forEach((m, i) => {
    const s = settled[i];
    if (s.status === "fulfilled") {
      results[m.key] = { ok: true, value: s.value };
      modulesRan += 1;
      if (s.value?.ok) modulesOk += 1;
    } else {
      const timedOut = s.reason?.message === "timeout";
      results[m.key] = {
        ok: false,
        timeout: timedOut,
        error: timedOut ? "timeout" : (s.reason?.message ?? String(s.reason)),
      };
    }
  });
  const alerts = collectAlerts(results);
  return {
    date,
    results,
    modulesTotal: MODULES.length,
    modulesRan,
    modulesOk,
    // Semua modul selesai dieksekusi (tanpa throw) = summary berhasil jalan,
    // walau ada modul yang status internalnya tidak OK (mis. API mati).
    allOk: modulesOk === MODULES.length,
    alerts,
    ok: modulesRan === MODULES.length,
  };
}

export function formatSummaryStatus(s) {
  const lines = [`Ringkasan misi — ${s.date} (WIB)`];
  lines.push(`  modul OK: ${s.modulesOk}/${s.modulesTotal} (jalan: ${s.modulesRan}/${s.modulesTotal})`);
  lines.push("");
  for (const m of MODULES) {
    const r = s.results[m.key];
    const badge = !r
      ? "GAGAL"
      : r.ok
        ? (r.value?.ok ? "OK" : "SEBAGIAN")
        : r.timeout
          ? "TIMEOUT"
          : "GAGAL";
    lines.push(`── ${m.label} [${badge}] ──`);
    if (!r) {
      lines.push("  error: hasil modul tidak ada");
    } else if (r.ok) {
      lines.push(m.format(r.value));
    } else {
      lines.push(`  error: ${r.error}`);
    }
    lines.push("");
  }
  if (s.alerts.length) {
    lines.push("Perhatian:");
    for (const a of s.alerts) lines.push(`  - ${a}`);
  } else {
    lines.push("Perhatian: tidak ada — semua modul OK dan tidak ada aksi tertunda.");
  }
  return lines.join("\n");
}
