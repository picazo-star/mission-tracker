// Cache pemindaian KGIWA — agregasi event Trade per trader disimpan lokal
// (file JSON di .cache/, di-gitignore) supaya pemindaian berikutnya hanya
// memindai blok baru sejak blok terakhir yang tersimpan. Tanpa cache, setiap
// run `kgiwa` memindai ulang seluruh riwayat dari SCAN_START_BLOCK — per
// 3 Des 2026 sudah 129 chunk (~101 dtk) dan terus membesar seiring tinggi
// chain, sampai melebihi guard 90 dtk di `summary` (TIMEOUT).
// Cache menyimpan volume sebagai string desimal (BigInt tidak bisa JSON).
// Cache yang rusak / versi lama / launchpad berbeda / blok di luar rentang
// dianggap tidak ada -> pemindaian penuh, lalu cache ditulis ulang.
// Cache bersifat lokal per mesin dan tidak pernah di-push ke repo.
// Validasi ulang berkala (5 Des 2026): cache yang lebih tua dari
// CACHE_MAX_AGE_MS dianggap kedaluwarsa — pemindaian penuh berikutnya
// memvalidasi ulang agregasi dari awal, supaya drift cache vs rantai
// (mis. reorg / event yang terlewat) tidak menumpuk tanpa terdeteksi.

import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Cache v2 (11 Des 2026): tambah `feeVol` per trader — kata ke-3 event Trade
// (~1% dari ethAmount) dilacak untuk rekonsiliasi volume (lihat kgiwa.js).
// Cache v1 tidak punya feeVol sehingga dianggap tidak valid -> pemindaian
// penuh sekali, lalu cache ditulis ulang sebagai v2.
export const CACHE_VERSION = 2;

// Umur maksimum cache sebelum wajib divalidasi ulang dengan pemindaian
// penuh: 7 hari. Alasan: reorg di GIWA Sepolia tidak mungkin sedalam itu,
// tapi agregasi yang hanya menumpuk inkremental tidak pernah memeriksa
// ulang blok lama — tanpa batas umur, satu event yang terlewat (mis. RPC
// error di tengah batch) akan salah selamanya.
export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Lokasi default: <repo>/.cache/kgiwa-scan.json (relatif terhadap modul ini).
export const DEFAULT_CACHE_PATH = fileURLToPath(
  new URL("../.cache/kgiwa-scan.json", import.meta.url),
);

// Bentuk cache:
// {
//   version: 1,
//   launchpad: "0x...",
//   updatedAt: "2026-12-05T02:00:00.000Z", // ISO; kapan cache terakhir ditulis
//   scannedToBlock: 41650000,      // blok terakhir yang sudah diagregasi
//   tradeEvents: 12345,            // jumlah event Trade yang sudah diagregasi
//   traders: {
//     "0xabc...": { vol: "123", trades: 4, buyVol: "100", sellVol: "23", feeVol: "1" }
//   }
// }
// Cache v1 lama tanpa `updatedAt` tetap dibaca: umurnya diambil dari mtime
// file saat dimuat (lihat loadCache).

function isValidCacheShape(c) {
  return (
    c !== null &&
    typeof c === "object" &&
    c.version === CACHE_VERSION &&
    typeof c.launchpad === "string" &&
    Number.isInteger(c.scannedToBlock) &&
    Number.isInteger(c.tradeEvents) &&
    c.tradeEvents >= 0 &&
    c.traders !== null &&
    typeof c.traders === "object"
  );
}

// Muat cache; kembalikan null bila file tidak ada, rusak, atau tidak valid.
// Tidak pernah throw: pemanggil selalu jatuh ke pemindaian penuh.
// Cache tanpa `updatedAt` (format lama) mendapat stempel dari mtime file,
// supaya umurnya tetap bisa dihitung oleh isCacheStale.
export async function loadCache(path = DEFAULT_CACHE_PATH) {
  try {
    const raw = await readFile(path, "utf8");
    const parsed = JSON.parse(raw);
    if (!isValidCacheShape(parsed)) return null;
    if (typeof parsed.updatedAt !== "string") {
      try {
        const st = await stat(path);
        parsed.updatedAt = new Date(st.mtimeMs).toISOString();
      } catch {
        // Tanpa stempel waktu, umur tidak diketahui -> dianggap kedaluwarsa.
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

// Umur cache dalam milidetik; null bila stempel waktu tidak ada / tidak valid.
export function cacheAgeMs(cache, nowMs = Date.now()) {
  if (!cache || typeof cache.updatedAt !== "string") return null;
  const t = Date.parse(cache.updatedAt);
  if (Number.isNaN(t)) return null;
  return nowMs - t;
}

// Apakah cache sudah kedaluwarsa dan wajib divalidasi ulang dengan
// pemindaian penuh. Fail-closed: umur yang tidak diketahui dianggap
// kedaluwarsa — lebih baik satu pemindaian penuh yang lambat daripada
// agregasi yang salah selamanya.
export function isCacheStale(
  cache,
  nowMs = Date.now(),
  maxAgeMs = CACHE_MAX_AGE_MS,
) {
  const age = cacheAgeMs(cache, nowMs);
  return age === null || age > maxAgeMs;
}

// Simpan cache; buat direktori induk bila belum ada.
export async function saveCache(cache, path = DEFAULT_CACHE_PATH) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(cache, null, 2) + "\n", "utf8");
}

// Map trader -> { vol, trades, buyVol, sellVol, feeVol } (BigInt) ke objek JSON.
export function serializeVols(vols) {
  const out = {};
  for (const [trader, e] of vols) {
    out[trader] = {
      vol: e.vol.toString(),
      trades: e.trades,
      buyVol: e.buyVol.toString(),
      sellVol: e.sellVol.toString(),
      feeVol: (e.feeVol ?? 0n).toString(),
    };
  }
  return out;
}

// Objek JSON cache -> Map trader -> { vol, trades, buyVol, sellVol, feeVol } (BigInt).
// Entri yang rusak dilewati (bukan gagal total) supaya satu trader korup
// tidak membatalkan seluruh cache. Entri tanpa feeVol (cache lama) dibaca
// sebagai feeVol 0.
export function deserializeVols(traders) {
  const vols = new Map();
  for (const [trader, e] of Object.entries(traders ?? {})) {
    try {
      const vol = BigInt(e.vol);
      const buyVol = BigInt(e.buyVol);
      const sellVol = BigInt(e.sellVol);
      const feeVol = e.feeVol === undefined ? 0n : BigInt(e.feeVol);
      if (!Number.isInteger(e.trades) || e.trades < 0) continue;
      vols.set(trader.toLowerCase(), { vol, trades: e.trades, buyVol, sellVol, feeVol });
    } catch {
      continue;
    }
  }
  return vols;
}

// Gabungkan agregasi segar ke agregasi dasar (mutasi `base`, kembalikan base).
export function mergeVols(base, fresh) {
  for (const [trader, e] of fresh) {
    const cur = base.get(trader) || { vol: 0n, trades: 0, buyVol: 0n, sellVol: 0n, feeVol: 0n };
    cur.vol += e.vol;
    cur.trades += e.trades;
    cur.buyVol += e.buyVol;
    cur.sellVol += e.sellVol;
    cur.feeVol += e.feeVol ?? 0n;
    base.set(trader, cur);
  }
  return base;
}

// Bangun objek cache dari hasil agregasi penuh.
export function buildCache(launchpad, scannedToBlock, tradeEvents, vols) {
  return {
    version: CACHE_VERSION,
    launchpad: launchpad.toLowerCase(),
    updatedAt: new Date().toISOString(),
    scannedToBlock,
    tradeEvents,
    traders: serializeVols(vols),
  };
}
