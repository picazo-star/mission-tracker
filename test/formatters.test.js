// Uji formatter tiap modul dengan data sintetis (tanpa jaringan).
// Menjamin format tampilan tetap benar saat data lengkap, sebagian, atau
// berisi error — kasus yang muncul di pemakaian harian (API mati, RPC
// tidak terjangkau, cookie tidak ada).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatFlopStatus } from "../src/flop.js";
import { formatKgiwaStatus } from "../src/kgiwa.js";
import { formatTzeroStatus } from "../src/tzero.js";
import { formatAuraStatus } from "../src/aura.js";
import { formatVapiStatus } from "../src/vapi.js";
import { formatSummaryStatus, collectAlerts, runWithTimeout } from "../src/summary.js";
import { formatPexelStatus } from "../src/pexel.js";
import { formatFirstprintStatus } from "../src/firstprint.js";

const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";

describe("formatFlopStatus", () => {
  it("menampilkan blok, final, faucet ready + saldo saat data lengkap", () => {
    const out = formatFlopStatus({
      block: 464541,
      finalized: 464400,
      faucetReady: true,
      faucetLive: true,
      fundingOk: true,
      faucetBalance: 66.68,
    });
    assert.match(out, /blok: 464541 \(final: 464400\)/);
    assert.match(out, /faucet ready: YA \(LIVE\)/);
    assert.match(out, /faucet funding ok: YA/);
    assert.match(out, /saldo faucet: 66\.68 FLOP/);
  });

  it("menampilkan error chain + faucet dan '?' saat data tidak tersedia", () => {
    const out = formatFlopStatus({
      chainError: "RPC HTTP 500",
      faucetError: "timeout",
    });
    assert.match(out, /blok: \?/);
    assert.match(out, /chain error: RPC HTTP 500/);
    assert.match(out, /faucet ready: BELUM/);
    assert.match(out, /faucet error: timeout/);
    assert.doesNotMatch(out, /saldo faucet/);
  });

  it("memakai 10 karakter pertama finalizedHash bila nomor final tidak ada", () => {
    const out = formatFlopStatus({
      block: 100,
      finalizedHash: "0xabcdef1234567890",
      faucetReady: false,
      fundingOk: false,
    });
    assert.match(out, /blok: 100 \(final: 0xabcdef12\)/);
  });
});

describe("formatKgiwaStatus", () => {
  const base = {
    block: 41650000,
    scanFrom: 41640000,
    chunks: 11,
    tradeEvents: 120,
    traders: 15,
    totalVolumeEth: 46.18,
    totalVolumeOnChainEth: 46.18,
    top: [
      { rank: 1, trader: "0x1111111111111111111111111111111111111111", volEth: 10, trades: 40 },
    ],
    address: EOA,
    snapshot: "2026-12-31",
    ethPriceUsd: 3200,
  };

  it("menampilkan rank, volume, dan estimasi poin saat EOA punya Trade", () => {
    const out = formatKgiwaStatus({
      ...base,
      mine: { rank: 41, volEth: 46.18, trades: 200, buyEth: 50, sellEth: 3.82 },
      pointsEstimate: 150000,
    });
    assert.match(out, /event Trade: 120 dari 15 trader/);
    assert.match(out, /total volume launchpad: 46\.1800 ETH \(kontrak totalVolume\(\): 46\.1800 ETH\)/);
    assert.match(out, /#1 0x11111111… 10\.0000 ETH \(40 trade\)/);
    assert.match(out, /rank: 41 \/ 15/);
    assert.match(out, /volume: 46\.1800 ETH \(200 trade; beli 50\.0000 \/ jual 3\.8200 ETH\)/);
    assert.match(out, /poin \(estimasi\): 150\.000 @ ETH \$3\.200/);
    assert.match(out, /snapshot: 2026-12-31/);
  });

  it("menampilkan '-' dan catatan saat EOA belum ada Trade", () => {
    const out = formatKgiwaStatus({
      ...base,
      mine: { rank: null, volEth: 0, trades: 0, note: "belum ada Trade" },
      pointsEstimate: null,
      ethPriceUsd: null,
    });
    assert.match(out, /rank: - \/ 15/);
    assert.match(out, /catatan: belum ada Trade/);
    assert.match(out, /poin \(estimasi\): \? \(harga ETH tidak tersedia\)/);
  });

  it("menampilkan chain error dan '?' saat blok tidak didapat", () => {
    const out = formatKgiwaStatus({
      chainError: "fetch failed",
      address: EOA,
      snapshot: "2026-12-31",
    });
    assert.match(out, /blok: \?/);
    assert.match(out, /chain error: fetch failed/);
    assert.doesNotMatch(out, /event Trade/);
  });
});

describe("formatTzeroStatus", () => {
  const base = {
    season: "Season 0",
    token: "0x15522727F10Ea666Ebb4fD4c23B394580F10FED4",
    launchpad: "0xbce48917C41BB45Ad15f859E4Bf0e4EEa74bAd5c",
    address: EOA,
    minPointsEligible: 500,
    block: 123456,
    ethBalance: 12.5,
    t0Balance: 47501.58,
    t0ValueEth: 0.2348,
    t0TotalSupply: 1000000,
  };

  it("menampilkan saldo, nilai T0, dan status eligible saat poin ada", () => {
    const out = formatTzeroStatus({ ...base, points: 24250 });
    assert.match(out, /ETH 0xb5d93163…: 12\.5000 ETH/);
    assert.match(out, /T0: 47\.501,58 T0/);
    assert.match(out, /nilai T0 \(quote jual router\): 0\.2348 ETH/);
    assert.match(out, /total supply T0: 1\.000\.000 T0/);
    assert.match(out, /poin: 24\.250/);
    assert.match(out, /eligible airdrop \(>= 500 poin\): YA/);
  });

  it("menampilkan 'poin tidak tersedia' saat API poin mati", () => {
    const out = formatTzeroStatus({ ...base, pointsError: "HTTP 500" });
    assert.match(out, /poin: tidak tersedia \(API poin mati sejak 19 Nov 2026; error: HTTP 500\)/);
    assert.match(out, /nilai T0 \(quote jual router\): 0\.2348 ETH/);
  });

  it("menampilkan 'BELUM' eligible saat poin di bawah ambang", () => {
    const out = formatTzeroStatus({ ...base, points: 120 });
    assert.match(out, /eligible airdrop \(>= 500 poin\): BELUM/);
  });
});

describe("formatAuraStatus", () => {
  const base = {
    token: "0x0B779FF5855bc4E6937EbFa64aBE7AB8207f09c3",
    pool: "0x9D001EAa62E3c8A7E3f5a47523Fa7DC3790fcBBB",
    address: EOA,
    minPointsEligible: 10000,
    streakTarget: 7,
    block: 999,
    zkLtcBalance: 0.4774,
    auraBalance: 18965,
  };

  it("menampilkan poin, eligible, streak, dan task saat data lengkap", () => {
    const out = formatAuraStatus({
      ...base,
      points: 34590,
      completedTxns: 100,
      rankPosition: 1885,
      streak: 7,
      loginClaimable: false,
      nextReward: 40,
      nextDay: 1796006400,
      txTask: { completed: true, current: 100, target: 50, points: 500 },
      streakTask: { completed: true, points: 320 },
      tasksDone: 5,
      tasksTotal: 6,
    });
    assert.match(out, /zkLTC 0xb5d93163…: 0\.4774 zkLTC/);
    assert.match(out, /AURA: 18\.965 AURA/);
    assert.match(out, /poin: 34\.590/);
    assert.match(out, /eligible airdrop ZERO \(>= 10000 poin \+ >= 1 tx \+ X terhubung\): YA/);
    assert.match(out, /transaksi selesai \(counter\): 100/);
    assert.match(out, /posisi leaderboard: #1885/);
    assert.match(out, /task 50\+ transaksi: SELESAI \(100\/50, \+500 poin\)/);
    assert.match(out, /streak login harian: 7\/7 hari/);
    assert.match(out, /task streak 7 hari: SELESAI \(\+320 poin\)/);
    assert.match(out, /task selesai: 5\/6/);
  });

  it("menampilkan 'tidak tersedia' tanpa cookie sesi", () => {
    const out = formatAuraStatus({
      ...base,
      pointsError: "tanpa AURA_SESSION_COOKIE (poin/streak butuh sesi login)",
    });
    assert.match(out, /poin: tidak tersedia \(tanpa AURA_SESSION_COOKIE/);
    assert.match(out, /streak: tidak tersedia/);
    // Status on-chain tetap tampil walau poin tidak tersedia.
    assert.match(out, /AURA: 18\.965 AURA/);
  });
});

describe("formatVapiStatus", () => {
  const quests = {
    questFiveDays: {
      name: "Use Router on 5 different days",
      points: 600,
      done: true,
      days: ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"],
    },
    questThreeModels: {
      name: "Try 3 different models",
      points: 300,
      done: true,
      models: ["0g/glm-5.3", "venice/deepseek-v4-flash", "venice/llama-3.2-3b"],
    },
    streakDays: 6,
    streakTarget: 7,
    streakDay7Date: "2026-11-29",
  };

  it("menampilkan endpoint hidup + request hari ini saat log ada", () => {
    const out = formatVapiStatus({
      ...quests,
      date: "2026-11-30",
      routerReachable: true,
      routerHttp: 401,
      todayLog: { found: true, model: "venice/llama-3.2-3b", http: 200, responseId: "chatcmpl-123" },
      keyRevokePending: true,
      dashboardKeysUrl: "https://api.vapinetwork.ai/router/keys",
    });
    assert.match(out, /endpoint Router: hidup \(GET \/v1\/models -> HTTP 401\)/);
    assert.match(out, /request hari ini: ADA \(venice\/llama-3\.2-3b, HTTP 200, id chatcmpl-123\)/);
    assert.match(out, /quest "Use Router on 5 different days": SELESAI 5\/5 hari \(\+600 poin\)/);
    assert.match(out, /quest "Try 3 different models": SELESAI \(\+300 poin\)/);
    assert.match(out, /streak: 6\/7 hari/);
    assert.match(out, /PERHATIAN: revoke Router key di dashboard vAPI masih menunggu aksi Edy/);
  });

  it("menampilkan tidak terjangkau + belum ada request saat log tidak ada", () => {
    const out = formatVapiStatus({
      ...quests,
      date: "2026-11-30",
      routerReachable: false,
      routerError: "timeout",
      todayLog: { found: false },
      keyRevokePending: false,
    });
    assert.match(out, /endpoint Router: TIDAK TERJANGKAU \(timeout\)/);
    assert.match(out, /request hari ini: BELUM ADA/);
    assert.doesNotMatch(out, /PERHATIAN: revoke/);
  });
});

describe("formatFirstprintStatus", () => {
  const base = {
    username: "edenpikaso",
    accountId: "d52ed271-70de-43e8-a5f8-6d03f94bd89a",
    wallet: "F3aX7RiwKesrZvxhvZqkWNepf983kU88U3mHYLXmaJdq",
    points: 550,
    canClaimDaily: false,
    daily: { streak: 4, claimedToday: true, nextDay: 5, next: 150, max: 200 },
    openPredictions: { markets: 14, staked: 1400 },
    marketsPlayed: 14,
    settled: 0,
    wins: 0,
    losses: 0,
    season: {
      season: 2,
      pool: 30000000,
      points: 0,
      calls: 0,
      wins: 0,
      rank: null,
      players: 4940,
      top: 380,
    },
    testFptBalance: 1950,
  };

  it("menampilkan poin, streak, prediksi terbuka, dan saldo TestFPT saat data lengkap", () => {
    const out = formatFirstprintStatus(base);
    assert.match(out, /Firstprint — Season 2 \(pool 30\.000\.000 \$FPT\)/);
    assert.match(out, /akun: edenpikaso \(d52ed271…\)/);
    assert.match(out, /poin \(saldo\): 550/);
    assert.match(out, /streak klaim harian: 4 hari — klaim hari ini SUDAH \(berikutnya hari ke-5: \+150\)/);
    assert.match(out, /klaim harian: tidak tersedia/);
    assert.match(out, /prediksi terbuka: 14 \(stake 1\.400 TestFPT\)/);
    assert.match(out, /prediksi dimainkan: 14 \(selesai: 0, menang: 0, kalah: 0\)/);
    assert.match(out, /poin season: 0 \(peringkat: - \/ 4\.940 pemain, top 380\)/);
    assert.match(out, /saldo TestFPT: 1\.950 \(on-chain, Solana testnet\)/);
    assert.match(out, /wallet: F3aX7R…aJdq/);
  });

  it("menampilkan klaim TERSEDIA saat canClaimDaily benar dan klaim belum diambil", () => {
    const out = formatFirstprintStatus({
      ...base,
      canClaimDaily: true,
      daily: { streak: 4, claimedToday: false, nextDay: 5, next: 150, max: 200 },
    });
    assert.match(out, /streak klaim harian: 4 hari — klaim hari ini BELUM/);
    assert.match(out, /klaim harian: TERSEDIA/);
  });

  it("menampilkan 'tidak tersedia' tanpa sesi dan tanpa baris streak", () => {
    const out = formatFirstprintStatus({
      pointsError:
        "tanpa sesi Firstprint (session.json tidak ada / kosong — login dulu di firstprint.fun)",
    });
    assert.match(out, /poin: tidak tersedia \(tanpa sesi Firstprint/);
    assert.match(out, /klaim harian: tidak tersedia/);
    assert.doesNotMatch(out, /streak klaim harian/);
    assert.doesNotMatch(out, /saldo TestFPT/);
  });

  it("menampilkan error API saat /api/me gagal", () => {
    const out = formatFirstprintStatus({ pointsError: "HTTP 500" });
    assert.match(out, /poin: tidak tersedia \(HTTP 500\)/);
    assert.doesNotMatch(out, /prediksi terbuka/);
  });

  it("menampilkan error saldo TestFPT saat RPC tidak terbaca", () => {
    const out = formatFirstprintStatus({
      ...base,
      testFptBalance: undefined,
      testFptError: "saldo TestFPT tidak terbaca (RPC Solana testnet)",
    });
    assert.match(out, /saldo TestFPT: tidak tersedia \(saldo TestFPT tidak terbaca/);
  });
});

describe("formatSummaryStatus", () => {
  it("menampilkan badge per modul dan daftar perhatian", () => {
    const flopValue = { ok: true, block: 464541, finalized: 464400, faucetReady: true, fundingOk: true };
    const out = formatSummaryStatus({
      date: "2026-12-01",
      modulesTotal: 7,
      modulesRan: 7,
      modulesOk: 4,
      alerts: ["Tzero: nilai T0 0.2348 ETH masih di bawah target jual 1,1 ETH"],
      results: {
        flop: { ok: true, value: flopValue },
        kgiwa: { ok: false, error: "fetch failed" },
        tzero: {
          ok: true,
          value: {
            ok: true,
            season: "Season 0",
            token: "0x15522727F10Ea666Ebb4fD4c23B394580F10FED4",
            launchpad: "0xbce48917C41BB45Ad15f859E4Bf0e4EEa74bAd5c",
            address: EOA,
            minPointsEligible: 500,
            block: 1,
            t0Balance: 47501.58,
            t0ValueEth: 0.2348,
            pointsError: "HTTP 500",
          },
        },
        aura: {
          ok: true,
          value: {
            ok: true,
            token: "0x0B779FF5855bc4E6937EbFa64aBE7AB8207f09c3",
            pool: "0x9D001EAa62E3c8A7E3f5a47523Fa7DC3790fcBBB",
            address: EOA,
            minPointsEligible: 10000,
            streakTarget: 7,
            block: 1,
            pointsError: "tanpa AURA_SESSION_COOKIE",
          },
        },
        vapi: {
          ok: true,
          value: {
            ok: true,
            date: "2026-12-01",
            routerReachable: false,
            routerError: "timeout",
            todayLog: { found: false },
            questFiveDays: {
              name: "Use Router on 5 different days",
              points: 600,
              done: true,
              days: ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"],
            },
            questThreeModels: {
              name: "Try 3 different models",
              points: 300,
              done: true,
              models: ["0g/glm-5.3", "venice/deepseek-v4-flash", "venice/llama-3.2-3b"],
            },
            streakDays: 6,
            streakTarget: 7,
            streakDay7Date: "2026-11-29",
            keyRevokePending: false,
          },
        },
        pexel: {
          ok: true,
          value: {
            ok: true,
            token: "0x3Ba46dBAea8f58cb3bd35B252c3977bC250090c7",
            chain: "bsc",
            pairs: 2,
            priceUsd: 0.00005968,
            priceChange24hPct: -0.2,
            liquidityUsd: 4.7,
            volume24hUsd: 2.65,
            txns24h: { buys: 12, sells: 5, total: 17 },
            mainPair: {
              pairAddress: "0x1111111111111111111111111111111111111111",
              dexId: "uniswap",
              quoteSymbol: "USDT",
              liquidityUsd: 4.25,
            },
            alerts: [],
          },
        },
        firstprint: {
          ok: true,
          value: {
            ok: true,
            username: "edenpikaso",
            accountId: "d52ed271-70de-43e8-a5f8-6d03f94bd89a",
            wallet: "F3aX7RiwKesrZvxhvZqkWNepf983kU88U3mHYLXmaJdq",
            points: 550,
            canClaimDaily: false,
            daily: { streak: 4, claimedToday: true, nextDay: 5, next: 150, max: 200 },
            openPredictions: { markets: 14, staked: 1400 },
            marketsPlayed: 14,
            settled: 0,
            wins: 0,
            losses: 0,
            season: { season: 2, pool: 30000000, points: 0, calls: 0, wins: 0, rank: null, players: 4940, top: 380 },
            testFptBalance: 1950,
          },
        },
      },
    });
    assert.match(out, /Ringkasan misi — 2026-12-01 \(WIB\)/);
    assert.match(out, /modul OK: 4\/7 \(jalan: 7\/7\)/);
    assert.match(out, /── FLOP testnet \[OK\] ──/);
    assert.match(out, /── KGIWA \[GAGAL\] ──/);
    assert.match(out, /error: fetch failed/);
    assert.match(out, /── Tzero \[OK\] ──/);
    assert.match(out, /── Firstprint \[OK\] ──/);
    assert.match(out, /poin \(saldo\): 550/);
    assert.match(out, /Perhatian:\n  - Tzero: nilai T0 0\.2348 ETH masih di bawah target jual 1,1 ETH/);
  });

  it("menampilkan 'tidak ada' saat tidak ada perhatian dan semua modul OK", () => {
    const flopValue = { block: 1, finalized: 1, faucetReady: true, fundingOk: true };
    const out = formatSummaryStatus({
      date: "2026-12-01",
      modulesTotal: 7,
      modulesRan: 7,
      modulesOk: 7,
      alerts: [],
      results: {
        flop: { ok: true, value: flopValue },
        kgiwa: { ok: true, value: { block: 1, address: EOA, snapshot: "2026-12-31" } },
        tzero: {
          ok: true,
          value: {
            season: "Season 0",
            token: "0x0",
            launchpad: "0x0",
            address: EOA,
            minPointsEligible: 500,
            block: 1,
            points: 1000,
          },
        },
        aura: {
          ok: true,
          value: {
            token: "0x0",
            pool: "0x0",
            address: EOA,
            minPointsEligible: 10000,
            streakTarget: 7,
            block: 1,
            points: 20000,
            streak: 7,
          },
        },
        vapi: {
          ok: true,
          value: {
            date: "2026-12-01",
            routerReachable: true,
            routerHttp: 200,
            todayLog: { found: true, model: "venice/llama-3.2-3b", http: 200 },
            questFiveDays: {
              name: "Use Router on 5 different days",
              points: 600,
              done: true,
              days: ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"],
            },
            questThreeModels: {
              name: "Try 3 different models",
              points: 300,
              done: true,
              models: ["0g/glm-5.3", "venice/deepseek-v4-flash", "venice/llama-3.2-3b"],
            },
            streakDays: 6,
            streakTarget: 7,
            streakDay7Date: "2026-11-29",
            keyRevokePending: false,
          },
        },
        pexel: {
          ok: true,
          value: {
            ok: true,
            token: "0x3Ba46dBAea8f58cb3bd35B252c3977bC250090c7",
            chain: "bsc",
            pairs: 2,
            priceUsd: 0.00005968,
            priceChange24hPct: 0,
            liquidityUsd: 4.7,
            volume24hUsd: 2.65,
            txns24h: { buys: 12, sells: 5, total: 17 },
            mainPair: {
              pairAddress: "0x1111111111111111111111111111111111111111",
              dexId: "uniswap",
              quoteSymbol: "USDT",
              liquidityUsd: 4.25,
            },
            alerts: [],
          },
        },
        firstprint: {
          ok: true,
          value: {
            ok: true,
            username: "edenpikaso",
            points: 550,
            canClaimDaily: false,
            daily: { streak: 4, claimedToday: true, nextDay: 5, next: 150, max: 200 },
            openPredictions: { markets: 14, staked: 1400 },
            marketsPlayed: 14,
            settled: 0,
            wins: 0,
            losses: 0,
            season: { season: 2, pool: 30000000, points: 0, calls: 0, wins: 0, rank: null, players: 4940, top: 380 },
            testFptBalance: 1950,
          },
        },
      },
    });
    assert.match(out, /modul OK: 7\/7/);
    assert.match(out, /── Firstprint \[OK\] ──/);
    assert.match(out, /Perhatian: tidak ada — semua modul OK dan tidak ada aksi tertunda\./);
  });

  it("menampilkan badge TIMEOUT untuk modul yang kehabisan waktu", () => {
    const out = formatSummaryStatus({
      date: "2026-12-03",
      modulesTotal: 7,
      modulesRan: 6,
      modulesOk: 6,
      alerts: ["FLOP testnet: timeout — modul tidak merespons dalam 90 dtk"],
      results: {
        flop: { ok: false, timeout: true, error: "timeout" },
        kgiwa: { ok: true, value: { block: 1, address: EOA, snapshot: "2026-12-31" } },
        tzero: { ok: true, value: { season: "Season 0", token: "0x0", launchpad: "0x0", address: EOA, minPointsEligible: 500, block: 1, points: 1000 } },
        aura: { ok: true, value: { token: "0x0", pool: "0x0", address: EOA, minPointsEligible: 10000, streakTarget: 7, block: 1, points: 20000, streak: 7 } },
        vapi: { ok: true, value: { date: "2026-12-03", routerReachable: true, routerHttp: 200, todayLog: { found: true, model: "venice/llama-3.2-3b", http: 200 }, questFiveDays: { name: "Use Router on 5 different days", points: 600, done: true, days: ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"] }, questThreeModels: { name: "Try 3 different models", points: 300, done: true, models: ["0g/glm-5.3", "venice/deepseek-v4-flash", "venice/llama-3.2-3b"] }, streakDays: 6, streakTarget: 7, streakDay7Date: "2026-11-29", keyRevokePending: false } },
        pexel: { ok: true, value: { ok: true, token: "0x3Ba46dBAea8f58cb3bd35B252c3977bC250090c7", chain: "bsc", pairs: 2, priceUsd: 0.00005968, priceChange24hPct: 0, liquidityUsd: 4.7, volume24hUsd: 2.65, txns24h: { buys: 12, sells: 5, total: 17 }, mainPair: { pairAddress: "0x1111111111111111111111111111111111111111", dexId: "uniswap", quoteSymbol: "USDT", liquidityUsd: 4.25 }, alerts: [] } },
        firstprint: { ok: true, value: { ok: true, username: "edenpikaso", points: 550, canClaimDaily: false, daily: { streak: 4, claimedToday: true, nextDay: 5, next: 150, max: 200 }, openPredictions: { markets: 14, staked: 1400 }, marketsPlayed: 14, settled: 0, wins: 0, losses: 0, season: { season: 2, pool: 30000000, points: 0, calls: 0, wins: 0, rank: null, players: 4940, top: 380 }, testFptBalance: 1950 } },
      },
    });
    assert.match(out, /── FLOP testnet \[TIMEOUT\] ──/);
    assert.match(out, /error: timeout/);
    assert.match(out, /FLOP testnet: timeout — modul tidak merespons dalam 90 dtk/);
    assert.match(out, /modul OK: 6\/7 \(jalan: 6\/7\)/);
  });
});

describe("formatPexelStatus", () => {
  const base = {
    ok: true,
    token: "0x3Ba46dBAea8f58cb3bd35B252c3977bC250090c7",
    chain: "bsc",
    pairs: 2,
    priceUsd: 0.00005968,
    priceChange24hPct: -0.2,
    liquidityUsd: 4.7,
    volume24hUsd: 2.65,
    txns24h: { buys: 12, sells: 5, total: 17 },
    mainPair: {
      pairAddress: "0x1a3e111111111111111111111111111111111111",
      dexId: "uniswap",
      quoteSymbol: "USDT",
      liquidityUsd: 4.25,
    },
    alerts: [],
  };

  it("menampilkan harga, likuiditas, volume, dan transaksi saat data lengkap tanpa alert", () => {
    const out = formatPexelStatus(base);
    assert.match(out, /PEXEL \(PEX\) — watch-only, BSC/);
    assert.match(out, /harga: \$0\.00005968 \(-0\.20% 24j\)/);
    assert.match(out, /likuiditas total: \$4\.70 \(2 pair\)/);
    assert.match(out, /pair utama: uniswap \/ USDT \(0x1a3e…1111\) — likuiditas \$4\.25/);
    assert.match(out, /volume 24j: \$2\.65/);
    assert.match(out, /transaksi 24j: 17 \(12 beli \/ 5 jual\)/);
    assert.match(out, /alert: tidak ada — di bawah semua ambang/);
    assert.match(out, /likuiditas sangat kecil — harga tampil tidak bisa dipercaya/);
  });

  it("menampilkan ALERT saat ambang likuiditas dan volume terlampaui", () => {
    const out = formatPexelStatus({
      ...base,
      liquidityUsd: 1500,
      volume24hUsd: 1200,
      priceChange24hPct: 60,
      alerts: [
        "likuiditas $1500.00 ≥ $1000",
        "harga bergerak 60.0% dalam 24j (ambang ±50%)",
        "volume 24j $1200.00 ≥ $1000",
      ],
    });
    assert.match(out, /ALERT:/);
    assert.match(out, /likuiditas \$1500\.00 ≥ \$1000/);
    assert.match(out, /harga bergerak 60\.0% dalam 24j/);
    assert.match(out, /volume 24j \$1200\.00 ≥ \$1000/);
    assert.doesNotMatch(out, /likuiditas sangat kecil/);
  });

  it("menampilkan API error dan '?' saat DexScreener tidak terjangkau", () => {
    const out = formatPexelStatus({
      token: base.token,
      chain: "bsc",
      ok: false,
      pairs: 0,
      apiError: "DexScreener HTTP 429",
    });
    assert.match(out, /API error: DexScreener HTTP 429/);
    assert.match(out, /harga: \? \(tidak tersedia\)/);
    assert.match(out, /likuiditas total: \$\? \(0 pair\)/);
    assert.doesNotMatch(out, /ALERT:/);
  });

  it("menampilkan 'timeout' saat request DexScreener kehabisan waktu", () => {
    const out = formatPexelStatus({
      token: base.token,
      chain: "bsc",
      ok: false,
      pairs: 0,
      apiError: "timeout",
    });
    assert.match(out, /API error: timeout/);
    assert.match(out, /harga: \? \(tidak tersedia\)/);
  });
});

describe("runWithTimeout", () => {
  it("meneruskan hasil promise yang selesai sebelum batas waktu", async () => {
    const out = await runWithTimeout(Promise.resolve("ok"), 1000);
    assert.equal(out, "ok");
  });

  it("menolak dengan error 'timeout' saat promise menggantung melewati batas", async () => {
    const hanging = new Promise(() => {});
    await assert.rejects(() => runWithTimeout(hanging, 10), /timeout/);
  });
});

describe("collectAlerts (timeout)", () => {
  it("menambahkan alert timeout untuk modul yang kehabisan waktu", () => {
    const alerts = collectAlerts({
      flop: { ok: false, timeout: true, error: "timeout" },
      kgiwa: { ok: true, value: { block: 1, mine: { rank: null } } },
    });
    assert.match(
      alerts.join("\n"),
      /FLOP testnet: timeout — modul tidak merespons dalam 90 dtk/,
    );
  });

  it("tidak menambahkan alert timeout untuk modul yang gagal karena sebab lain", () => {
    const alerts = collectAlerts({
      flop: { ok: false, timeout: false, error: "fetch failed" },
      kgiwa: { ok: true, value: { block: 1, mine: { rank: null } } },
    });
    assert.equal(alerts.filter((a) => a.includes("timeout")).length, 0);
  });
});
