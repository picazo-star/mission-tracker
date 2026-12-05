// Status KGIWA — launchpad token di GIWA Sepolia (chain 91342).
// Rank/volume dihitung dari SEMUA event Trade kontrak launchpad (read-only,
// tanpa private key) via eth_getLogs RPC, diparalel per 10.000 blok.
// Catatan 26 Nov 2026: API logs Blockscout explorer GIWA sedang rusak
// (v1 HTTP 503, v2 halaman ke-2 HTTP 500), jadi RPC adalah jalur utama.
// Awal pemindaian 41.640.000: probe hari ini menunjukkan tidak ada event
// Trade pada/sampai blok 41.648.000; Trade pertama ~blok 41.649.000.
// Poin = estimasi volume ETH x harga ETH/USD (CoinGecko); situs KGIWA tidak
// mempublikasikan rumus poin, jadi angka poin di sini selalu berlabel estimasi.
// Pemindaian inkremental (4 Des 2026): agregasi per trader di-cache di
// .cache/kgiwa-scan.json (lihat kgiwa-cache.js) — run berikutnya hanya
// memindai blok baru sejak blok terakhir yang tersimpan, supaya waktu
// pemindaian tidak membesar bersama tinggi chain. Hapus file cache itu
// untuk memaksa pemindaian penuh dari awal.
// Validasi ulang berkala (5 Des 2026): cache yang lebih tua dari 7 hari
// (CACHE_MAX_AGE_MS) otomatis divalidasi ulang dengan pemindaian penuh,
// dan hasil penuh dibandingkan dengan agregasi cache lama — selisihnya
// dilaporkan sebagai drift, supaya event yang terlewat / reorg ketahuan.
// `opts.forceFull` (CLI: `kgiwa --full`) memaksa pemindaian penuh kapan pun.

import {
  CACHE_MAX_AGE_MS,
  cacheAgeMs,
  isCacheStale,
  loadCache,
  saveCache,
  buildCache,
  deserializeVols,
  mergeVols,
} from "./kgiwa-cache.js";

const RPC_URL = "https://sepolia-rpc.giwa.io";
const LAUNCHPAD = "0xa3990EEaf5079D99f28d1cf008eA84b8EEeCa506";
const TRADE_TOPIC0 =
  "0x9adcf0ad0cda63c4d50f26a48925cf6405df27d422a39c456b5f03f661c82982";
const TOTAL_VOLUME_SELECTOR = "0x5f81a57c"; // totalVolume() — cross-check on-chain
const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";
const SNAPSHOT_DATE = "2026-12-31";
const SCAN_START_BLOCK = 41640000;
const CHUNK_BLOCKS = 10000; // batas eth_getLogs RPC publik GIWA
const CONCURRENCY = 8;
// Batas waktu tiap request RPC / harga: tanpa ini, satu request yang
// menggantung menahan seluruh pemindaian log (dan `summary`).
const RPC_TIMEOUT_MS = 30000;
const PRICE_TIMEOUT_MS = 10000;

function hex(n) {
  return "0x" + n.toString(16);
}

async function rpc(method, params = []) {
  let res;
  try {
    res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
    });
  } catch (e) {
    if (e.name === "TimeoutError") throw new Error("timeout");
    throw e;
  }
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`RPC ${data.error.message}`);
  return data.result;
}

async function ethPriceUsd() {
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd",
      { signal: AbortSignal.timeout(PRICE_TIMEOUT_MS) },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const p = data?.ethereum?.usd;
    return typeof p === "number" && p > 0 ? p : null;
  } catch {
    return null;
  }
}

// Agregasi event Trade: trader -> { volWei, trades, buyWei, sellWei }.
async function aggregateTrades(fromBlock, toBlock) {
  const ranges = [];
  for (let from = fromBlock; from <= toBlock; from += CHUNK_BLOCKS) {
    ranges.push([from, Math.min(from + CHUNK_BLOCKS - 1, toBlock)]);
  }
  const vols = new Map();
  let events = 0;
  for (let i = 0; i < ranges.length; i += CONCURRENCY) {
    const batch = ranges.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(([from, to]) =>
        rpc("eth_getLogs", [
          {
            address: LAUNCHPAD,
            topics: [TRADE_TOPIC0],
            fromBlock: hex(from),
            toBlock: hex(to),
          },
        ]),
      ),
    );
    for (const logs of results) {
      events += logs.length;
      for (const l of logs) {
        // topics: [0]=Trade, [1]=token, [2]=trader; data: isBuy, ethAmount, ...
        const trader = ("0x" + l.topics[2].slice(26)).toLowerCase();
        const data = l.data.slice(2);
        const isBuy = BigInt("0x" + data.slice(0, 64)) === 1n;
        const ethAmount = BigInt("0x" + data.slice(64, 128));
        const e = vols.get(trader) || {
          vol: 0n,
          trades: 0,
          buyVol: 0n,
          sellVol: 0n,
        };
        e.vol += ethAmount;
        e.trades += 1;
        if (isBuy) e.buyVol += ethAmount;
        else e.sellVol += ethAmount;
        vols.set(trader, e);
      }
    }
  }
  return { vols, events, chunks: ranges.length };
}

export async function kgiwaStatus(address = EOA, opts = {}) {
  const forceFull = opts.forceFull === true;
  const out = {
    chain: "giwa_sepolia",
    chainId: 91342,
    launchpad: LAUNCHPAD,
    address: address.toLowerCase(),
    snapshot: SNAPSHOT_DATE,
    ok: false,
  };
  try {
    out.block = parseInt(await rpc("eth_blockNumber"), 16);
  } catch (e) {
    out.chainError = e.message;
  }
  if (Number.isInteger(out.block)) {
    try {
      // Pemindaian inkremental: bila cache valid dan mencakup blok yang
      // sudah lewat, hanya blok baru yang dipindai via RPC; agregasi lama
      // digabung dari cache. Tanpa cache (atau cache rusak/launchpad beda)
      // jatuh ke pemindaian penuh dari SCAN_START_BLOCK.
      const cached = await loadCache();
      const sameLaunchpad =
        cached !== null &&
        cached.launchpad.toLowerCase() === LAUNCHPAD.toLowerCase();
      const cacheUsable =
        sameLaunchpad &&
        cached.scannedToBlock >= SCAN_START_BLOCK &&
        cached.scannedToBlock < out.block;
      const cacheCurrent =
        sameLaunchpad && cached.scannedToBlock >= out.block;
      // Validasi ulang berkala: cache yang kedaluwarsa (atau --full) tidak
      // dipakai sebagai dasar — pemindaian penuh dari awal, lalu hasilnya
      // dibandingkan dengan agregasi cache lama untuk mendeteksi drift.
      const cacheStale = sameLaunchpad && isCacheStale(cached);
      const forceRescan = forceFull || cacheStale;
      let vols;
      let chunks = 0;
      let newEvents = 0;
      if (cacheCurrent && !forceRescan) {
        // Tidak ada blok baru sejak cache terakhir — tidak perlu RPC log.
        out.scanMode = "incremental";
        out.cachedToBlock = cached.scannedToBlock;
        vols = deserializeVols(cached.traders);
        out.tradeEvents = cached.tradeEvents;
      } else {
        const incremental = cacheUsable && !forceRescan;
        const scanFrom = incremental
          ? cached.scannedToBlock + 1
          : SCAN_START_BLOCK;
        if (incremental) {
          const fresh = await aggregateTrades(scanFrom, out.block);
          chunks = fresh.chunks;
          newEvents = fresh.events;
          out.scanMode = "incremental";
          out.cachedToBlock = cached.scannedToBlock;
          vols = mergeVols(deserializeVols(cached.traders), fresh.vols);
          out.tradeEvents = cached.tradeEvents + fresh.events;
        } else {
          out.scanMode = "full";
          if (cached !== null && !forceRescan && !cacheStale)
            out.cacheError = "cache tidak valid — pemindaian penuh";
          if (forceFull) out.forcedFull = true;
          if (cacheStale) {
            const ageDays = cacheAgeMs(cached);
            out.cacheStale = true;
            out.cacheAgeDays =
              ageDays === null ? null : ageDays / 86400000;
            out.cacheMaxAgeDays = CACHE_MAX_AGE_MS / 86400000;
          }
          // Drift: pindai ulang rentang yang sudah dicakup cache secara
          // terpisah, lalu bandingkan dengan agregasi cache lama pada
          // blok yang sama — selisih menandakan event terlewat / reorg.
          // Rentang baru (di luar cache) dipindai terpisah supaya tidak
          // ikut terhitung sebagai drift.
          const driftTo = Math.min(cached?.scannedToBlock ?? 0, out.block);
          if (cacheStale && driftTo >= SCAN_START_BLOCK) {
            const oldRange = await aggregateTrades(SCAN_START_BLOCK, driftTo);
            const newRange =
              driftTo < out.block
                ? await aggregateTrades(driftTo + 1, out.block)
                : { vols: new Map(), events: 0, chunks: 0 };
            chunks = oldRange.chunks + newRange.chunks;
            newEvents = newRange.events;
            vols = mergeVols(oldRange.vols, newRange.vols);
            out.tradeEvents = oldRange.events + newRange.events;
            const oldVols = deserializeVols(cached.traders);
            const oldVolEth =
              Number([...oldVols.values()].reduce((s, r) => s + r.vol, 0n)) /
              1e18;
            const oldRangeVolEth =
              Number(
                [...oldRange.vols.values()].reduce((s, r) => s + r.vol, 0n),
              ) / 1e18;
            out.cacheDrift = {
              events: oldRange.events - cached.tradeEvents,
              volumeEth: oldRangeVolEth - oldVolEth,
            };
          } else {
            const fresh = await aggregateTrades(scanFrom, out.block);
            chunks = fresh.chunks;
            newEvents = fresh.events;
            vols = fresh.vols;
            out.tradeEvents = fresh.events;
          }
        }
        // Simpan cache hasil gabungan supaya run berikutnya inkremental.
        // Disimpan di sini (sebelum fetch harga) agar kegagalan harga
        // tidak membuang hasil pemindaian yang mahal.
        try {
          await saveCache(
            buildCache(LAUNCHPAD, out.block, out.tradeEvents, vols),
          );
        } catch (e) {
          out.cacheError = `gagal menyimpan cache: ${e.message}`;
        }
      }
      out.newEvents = newEvents;
      out.traders = vols.size;
      out.chunks = chunks;
      out.scanFrom = SCAN_START_BLOCK;
      const ranked = [...vols.entries()]
        .map(([trader, e]) => ({ trader, ...e }))
        .sort((a, b) => (b.vol > a.vol ? 1 : -1));
      out.totalVolumeEth =
        Number(ranked.reduce((s, r) => s + r.vol, 0n)) / 1e18;
      out.top = ranked.slice(0, 5).map((r, i) => ({
        rank: i + 1,
        trader: r.trader,
        volEth: Number(r.vol) / 1e18,
        trades: r.trades,
      }));
      const idx = ranked.findIndex((r) => r.trader === out.address);
      if (idx >= 0) {
        const mine = ranked[idx];
        out.mine = {
          rank: idx + 1,
          volEth: Number(mine.vol) / 1e18,
          trades: mine.trades,
          buyEth: Number(mine.buyVol) / 1e18,
          sellEth: Number(mine.sellVol) / 1e18,
        };
      } else {
        out.mine = {
          rank: null,
          volEth: 0,
          trades: 0,
          note: "belum ada Trade",
        };
      }
      // Cross-check: totalVolume() view kontrak vs jumlah agregasi log.
      try {
        const raw = await rpc("eth_call", [
          { to: LAUNCHPAD, data: TOTAL_VOLUME_SELECTOR },
          "latest",
        ]);
        out.totalVolumeOnChainEth = Number(BigInt(raw)) / 1e18;
      } catch (e) {
        out.totalVolumeError = e.message;
      }
      const price = await ethPriceUsd();
      out.ethPriceUsd = price;
      // Estimasi poin mengikuti pola yang teramati: poin ~= volume ETH x harga ETH/USD.
      out.pointsEstimate =
        price !== null ? Math.round(out.mine.volEth * price) : null;
    } catch (e) {
      out.logsError = e.message;
    }
  }
  out.ok =
    Number.isInteger(out.block) &&
    Number.isInteger(out.tradeEvents) &&
    out.mine !== undefined;
  return out;
}

export function formatKgiwaStatus(s) {
  const lines = ["KGIWA (GIWA Sepolia, chain 91342)"];
  lines.push(`  blok: ${s.block ?? "?"}`);
  if (s.chainError) lines.push(`  chain error: ${s.chainError}`);
  if (Number.isInteger(s.tradeEvents)) {
    lines.push(
      `  event Trade: ${s.tradeEvents} dari ${s.traders ?? "?"} trader (blok ${s.scanFrom}–${s.block}, ${s.chunks} chunk baru)`,
    );
    if (s.scanMode === "incremental") {
      lines.push(
        `  scan: inkremental — cache s.d. blok ${s.cachedToBlock}, ${s.newEvents ?? 0} event baru`,
      );
    } else if (s.scanMode === "full") {
      let note = `  scan: penuh — ${s.chunks ?? 0} chunk`;
      if (s.forcedFull) note += " (dipaksa --full)";
      else if (s.cacheStale)
        note += ` (cache kedaluwarsa ${s.cacheAgeDays !== null && s.cacheAgeDays !== undefined ? s.cacheAgeDays.toFixed(1) : "?"} hari > maks ${s.cacheMaxAgeDays ?? "?"} hari — validasi ulang)`;
      lines.push(note);
      if (s.cacheDrift) {
        const d = s.cacheDrift;
        const ev = d.events > 0 ? `+${d.events}` : `${d.events}`;
        const vol =
          d.volumeEth > 0
            ? `+${d.volumeEth.toFixed(4)}`
            : d.volumeEth.toFixed(4);
        lines.push(
          `  drift cache vs rantai: ${ev} event, ${vol} ETH` +
            (d.events === 0 && d.volumeEth === 0
              ? " (cache cocok dengan rantai)"
              : " — agregasi lama diperbaiki"),
        );
      }
    }
    lines.push(
      `  total volume launchpad: ${s.totalVolumeEth.toFixed(4)} ETH` +
        (s.totalVolumeOnChainEth !== undefined
          ? ` (kontrak totalVolume(): ${s.totalVolumeOnChainEth.toFixed(4)} ETH)`
          : ""),
    );
  }
  if (s.cacheError) lines.push(`  cache: ${s.cacheError}`);
  if (s.totalVolumeError)
    lines.push(`  totalVolume error: ${s.totalVolumeError}`);
  if (s.top?.length) {
    lines.push("  top 5:");
    for (const t of s.top)
      lines.push(
        `    #${t.rank} ${t.trader.slice(0, 10)}… ${t.volEth.toFixed(4)} ETH (${t.trades} trade)`,
      );
  }
  const m = s.mine;
  if (m) {
    lines.push(`  EOA ${s.address.slice(0, 10)}…:`);
    lines.push(`    rank: ${m.rank ?? "-"} / ${s.traders ?? "?"}`);
    lines.push(
      `    volume: ${m.volEth.toFixed(4)} ETH (${m.trades} trade; beli ${m.buyEth?.toFixed(4) ?? "?"} / jual ${m.sellEth?.toFixed(4) ?? "?"} ETH)`,
    );
    lines.push(
      `    poin (estimasi): ${s.pointsEstimate !== null && s.pointsEstimate !== undefined ? s.pointsEstimate.toLocaleString("id-ID") : "?"}${s.ethPriceUsd ? ` @ ETH $${s.ethPriceUsd.toLocaleString("id-ID")}` : " (harga ETH tidak tersedia)"}`,
    );
    if (m.note) lines.push(`    catatan: ${m.note}`);
  }
  lines.push(`  snapshot: ${s.snapshot}`);
  if (s.logsError) lines.push(`  logs error: ${s.logsError}`);
  return lines.join("\n");
}
