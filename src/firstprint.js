// Status Firstprint — pasar prediksi Season 2 (pool 30.000.000 $FPT).
// Poin (saldo), streak klaim harian, dan statistik prediksi diambil dari
// API resmi firstprint.fun dengan cookie sesi dari
// ~/workspace/firstprint/session.json (akun aktif edenpikaso, id
// d52ed271-70de-43e8-a5f8-6d03f94bd89a; jangan pernah commit/print cookie).
// Tanpa file sesi, poin/streak dilaporkan "tidak tersedia".
// Saldo TestFPT on-chain dibaca via Solana testnet RPC (getTokenAccountsByOwner,
// mint Token-2022) — read-only, tanpa private key.
// Catatan poin: angka "poin" di /api/me adalah SALDO poin saat ini — stake
// prediksi mengurangi saldo (mis. 5 stake x 100 = -500); poin season baru
// masuk saat prediksi settle (benar +20, benar sendirian +30, salah +10,
// early call +5). Klaim harian: streak +25 di hari ke-7, maks 200/hari.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const API_BASE = "https://firstprint.fun";
const SESSION_PATH = join(homedir(), "workspace", "firstprint", "session.json");
const SOLANA_RPC = "https://api.testnet.solana.com";
const TESTFPT_MINT = "HoLmTUvpiz5SnSkja1uKVV9ekNyvVKVfnfxjoaLnWQAB";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const API_TIMEOUT_MS = 15000;
const RPC_TIMEOUT_MS = 15000;

// GET API Firstprint dengan cookie sesi; kembalikan { data } atau { error } — tidak pernah throw.
async function fpApi(path, cookie) {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: "application/json", Cookie: cookie },
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    return { data: await res.json() };
  } catch (e) {
    return { error: e.name === "TimeoutError" ? "timeout" : e.message };
  }
}

// Saldo TestFPT wallet di Solana testnet (Token-2022, fallback program SPL).
// Kembalikan angka atau null bila tidak bisa dibaca — tidak pernah throw.
async function testFptBalance(wallet) {
  for (const programId of [TOKEN_2022_PROGRAM, SPL_TOKEN_PROGRAM]) {
    try {
      const res = await fetch(SOLANA_RPC, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getTokenAccountsByOwner",
          params: [
            wallet,
            { mint: TESTFPT_MINT },
            { encoding: "jsonParsed", programId },
          ],
        }),
        signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data.error) continue;
      const accounts = data.result?.value;
      if (!Array.isArray(accounts)) continue;
      let total = 0;
      for (const a of accounts) {
        const amt = a?.account?.data?.parsed?.info?.tokenAmount?.uiAmount;
        if (typeof amt === "number") total += amt;
      }
      return total;
    } catch {
      // Coba program berikutnya; bila keduanya gagal, pemanggil mencatat error.
    }
  }
  return null;
}

export async function firstprintStatus() {
  const out = {
    api: API_BASE,
    mint: TESTFPT_MINT,
    ok: false,
  };
  let cookie = null;
  try {
    const s = JSON.parse(readFileSync(SESSION_PATH, "utf8"));
    cookie = s?.cookies?.[0] ?? null;
  } catch (e) {
    out.sessionError = e.code === "ENOENT" ? "file session.json tidak ada" : e.message;
  }
  if (!cookie) {
    out.pointsError =
      "tanpa sesi Firstprint (session.json tidak ada / kosong — login dulu di firstprint.fun)";
    return out;
  }
  const me = await fpApi("/api/me", cookie);
  if (!me.data) {
    out.pointsError = me.error;
    return out;
  }
  out.accountId = me.data.id ?? null;
  out.username = me.data.username ?? null;
  out.wallet = me.data.wallets?.[0]?.address ?? null;
  if (typeof me.data.points === "number") out.points = me.data.points;
  out.canClaimDaily = !!me.data.canClaimDaily;
  const d = me.data.daily;
  if (d && typeof d.streak === "number") {
    out.daily = {
      streak: d.streak,
      claimedToday: !!d.claimedToday,
      nextDay: d.nextDay ?? null,
      next: d.next ?? null,
      max: d.max ?? null,
    };
  }
  if (out.username) {
    const u = await fpApi(`/api/users/${encodeURIComponent(out.username)}`, cookie);
    const stats = u.data?.stats;
    if (stats) {
      out.marketsPlayed = stats.marketsPlayed ?? null;
      out.settled = stats.settled ?? null;
      out.wins = stats.wins ?? null;
      out.losses = stats.losses ?? null;
      if (stats.open) {
        out.openPredictions = {
          markets: stats.open.markets ?? null,
          staked: stats.open.staked ?? null,
        };
      }
      if (stats.season) {
        out.season = {
          season: stats.season.season ?? null,
          pool: stats.season.pool ?? null,
          points: stats.season.points ?? null,
          calls: stats.season.calls ?? null,
          wins: stats.season.wins ?? null,
          rank: stats.season.rank ?? null,
          players: stats.season.players ?? null,
          top: stats.season.top ?? null,
        };
      }
    } else if (u.error) {
      out.statsError = u.error;
    }
  }
  if (out.wallet) {
    const bal = await testFptBalance(out.wallet);
    if (typeof bal === "number") out.testFptBalance = bal;
    else out.testFptError = "saldo TestFPT tidak terbaca (RPC Solana testnet)";
  }
  out.ok = typeof out.points === "number";
  return out;
}

export function formatFirstprintStatus(s) {
  const lines = ["Firstprint — Season 2 (pool 30.000.000 $FPT)"];
  if (s.username) lines.push(`  akun: ${s.username}${s.accountId ? ` (${s.accountId.slice(0, 8)}…)` : ""}`);
  if (typeof s.points === "number") {
    lines.push(`  poin (saldo): ${s.points.toLocaleString("id-ID")}`);
  } else {
    lines.push(`  poin: tidak tersedia (${s.pointsError ?? "?"})`);
  }
  if (s.daily) {
    lines.push(
      `  streak klaim harian: ${s.daily.streak} hari — klaim hari ini ${s.daily.claimedToday ? "SUDAH" : "BELUM"}` +
        (s.daily.nextDay && typeof s.daily.next === "number"
          ? ` (berikutnya hari ke-${s.daily.nextDay}: +${s.daily.next})`
          : ""),
    );
  } else if (typeof s.points === "number") {
    lines.push("  streak klaim harian: tidak tersedia");
  }
  lines.push(
    `  klaim harian: ${s.canClaimDaily ? "TERSEDIA" : "tidak tersedia"}`,
  );
  if (s.openPredictions) {
    lines.push(
      `  prediksi terbuka: ${s.openPredictions.markets ?? "?"} (stake ${s.openPredictions.staked?.toLocaleString("id-ID") ?? "?"} TestFPT)`,
    );
  }
  if (typeof s.marketsPlayed === "number") {
    lines.push(
      `  prediksi dimainkan: ${s.marketsPlayed} (selesai: ${s.settled ?? "?"}, menang: ${s.wins ?? "?"}, kalah: ${s.losses ?? "?"})`,
    );
  }
  if (s.season) {
    lines.push(
      `  poin season: ${s.season.points?.toLocaleString("id-ID") ?? "?"} (peringkat: ${s.season.rank === null || s.season.rank === undefined ? "-" : `#${s.season.rank}`} / ${s.season.players?.toLocaleString("id-ID") ?? "?"} pemain, top ${s.season.top ?? "?"})`,
    );
  }
  if (typeof s.testFptBalance === "number") {
    lines.push(`  saldo TestFPT: ${s.testFptBalance.toLocaleString("id-ID")} (on-chain, Solana testnet)`);
  } else if (s.testFptError) {
    lines.push(`  saldo TestFPT: tidak tersedia (${s.testFptError})`);
  }
  if (s.statsError) lines.push(`  statistik: tidak tersedia (${s.statsError})`);
  if (s.wallet) lines.push(`  wallet: ${s.wallet.slice(0, 6)}…${s.wallet.slice(-4)}`);
  return lines.join("\n");
}
