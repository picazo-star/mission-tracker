// Status Aura Launch — launchpad mechatronics/RWA di LitVM testnet (chain 4441).
// Membaca saldo zkLTC + AURA langsung dari RPC (read-only, tanpa private key)
// via eth_call, dan poin/streak dari API resmi beta.auralaunch.org.
// API poin/streak BUTUH session cookie: isi env AURA_SESSION_COOKIE dengan
// nilai cookie sesi (jangan pernah commit cookie ke repo). Tanpa cookie,
// poin + streak dilaporkan "tidak tersedia" dan status on-chain tetap jalan.
// Catatan 28 Nov 2026: /api/incentives/me -> me[0].points, me[0].completed_txns
// (counter transaksi; +15 poin/stake 5 AURA) dan daftar tasks; /api/auth/me ->
// profile.daily_login.streak (login harian +40, target streak 7 hari).
// Eligible airdrop ZERO: >= 10.000 poin + >= 1 tx dApp + X terhubung.
// Poin TIDAK 1:1 ke AURA; token AURA belum live. Faucet AURA cooldown 6 jam.

const RPC_URL = "https://rpc.testnet.liteforge.zeeve.net/";
const CHAIN_ID = 4441;
const AURA = "0x0B779FF5855bc4E6937EbFa64aBE7AB8207f09c3";
const AURA_POOL = "0x9D001EAa62E3c8A7E3f5a47523Fa7DC3790fcBBB";
const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";
const API_BASE = "https://beta.auralaunch.org";
const MIN_POINTS_ELIGIBLE = 10000;
const STREAK_TARGET = 7;
const TX_TASK_TARGET = 50;
const STAKE_POINTS_EACH = 15;

const BALANCE_OF_SELECTOR = "0x70a08231"; // balanceOf(address)
const RPC_TIMEOUT_MS = 30000;
const API_TIMEOUT_MS = 15000;

function padAddress(addr) {
  return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

async function rpc(method, params = []) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`RPC ${data.error.message}`);
  return data.result;
}

async function ethCall(to, data) {
  return rpc("eth_call", [{ to, data }, "latest"]);
}

// GET API Aura dengan cookie sesi; kembalikan { data } atau { error } — tidak pernah throw.
async function auraApi(path, cookie) {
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

export async function auraStatus(address = EOA) {
  const out = {
    chain: "litvm_testnet",
    chainId: CHAIN_ID,
    token: AURA,
    pool: AURA_POOL,
    address: address.toLowerCase(),
    minPointsEligible: MIN_POINTS_ELIGIBLE,
    streakTarget: STREAK_TARGET,
    ok: false,
  };
  try {
    out.block = parseInt(await rpc("eth_blockNumber"), 16);
  } catch (e) {
    out.chainError = e.message;
  }
  if (Number.isInteger(out.block)) {
    try {
      const zkWei = BigInt(await rpc("eth_getBalance", [out.address, "latest"]));
      out.zkLtcBalance = Number(zkWei) / 1e18;
    } catch (e) {
      out.zkLtcError = e.message;
    }
    try {
      const rawBal = await ethCall(
        AURA,
        BALANCE_OF_SELECTOR + padAddress(out.address),
      );
      out.auraBalance = Number(BigInt(rawBal)) / 1e18;
    } catch (e) {
      out.auraError = e.message;
    }
  }
  const cookie = (process.env.AURA_SESSION_COOKIE || "").trim();
  if (!cookie) {
    out.pointsError = "tanpa AURA_SESSION_COOKIE (poin/streak butuh sesi login)";
  } else {
    const me = await auraApi("/api/incentives/me", cookie);
    if (me.data) {
      const row = me.data.me?.[0];
      if (row && typeof row.points === "number") {
        out.points = row.points;
        out.completedTxns = row.completed_txns;
        out.rankPosition = row.position ?? null;
      } else {
        out.pointsError = "respons /api/incentives/me tanpa angka poin";
      }
      const tasks = me.data.tasks;
      if (Array.isArray(tasks)) {
        const txTask = tasks.find((t) => t.task_id === "complete_50_plus_transactions");
        if (txTask) {
          out.txTask = {
            completed: !!txTask.completed,
            current: txTask.progress?.current ?? out.completedTxns ?? null,
            target: txTask.progress?.target ?? TX_TASK_TARGET,
            points: txTask.points,
          };
        }
        const streakTask = tasks.find((t) => t.task_id === "complete_7_day_streak");
        if (streakTask) {
          out.streakTask = {
            completed: !!streakTask.completed,
            points: streakTask.points,
          };
        }
        out.tasksDone = tasks.filter((t) => t.completed).length;
        out.tasksTotal = tasks.length;
      }
    } else {
      out.pointsError = me.error;
    }
    const auth = await auraApi("/api/auth/me", cookie);
    if (auth.data) {
      const dl = auth.data.profile?.daily_login;
      if (dl && typeof dl.streak === "number") {
        out.streak = dl.streak;
        out.loginClaimable = !!dl.is_claimable;
        out.nextReward = dl.next_reward ?? null;
        out.nextDay = dl.next_day ?? null;
      } else {
        out.streakError = "respons /api/auth/me tanpa daily_login.streak";
      }
      if (typeof auth.data.profile?.points === "number")
        out.pointsAuth = auth.data.profile.points;
    } else {
      out.streakError = auth.error;
    }
  }
  out.ok =
    Number.isInteger(out.block) &&
    typeof out.zkLtcBalance === "number" &&
    typeof out.auraBalance === "number";
  return out;
}

export function formatAuraStatus(s) {
  const lines = ["Aura Launch (LitVM testnet, chain 4441)"];
  lines.push(`  blok: ${s.block ?? "?"}`);
  if (s.chainError) lines.push(`  chain error: ${s.chainError}`);
  if (typeof s.zkLtcBalance === "number")
    lines.push(`  zkLTC ${s.address.slice(0, 10)}…: ${s.zkLtcBalance.toFixed(4)} zkLTC`);
  if (s.zkLtcError) lines.push(`  zkLTC error: ${s.zkLtcError}`);
  if (typeof s.auraBalance === "number")
    lines.push(`  AURA: ${s.auraBalance.toLocaleString("id-ID", { maximumFractionDigits: 4 })} AURA`);
  if (s.auraError) lines.push(`  AURA error: ${s.auraError}`);
  if (typeof s.points === "number") {
    lines.push(`  poin: ${s.points.toLocaleString("id-ID")}`);
    lines.push(
      `  eligible airdrop ZERO (>= ${s.minPointsEligible} poin + >= 1 tx + X terhubung): ${s.points >= s.minPointsEligible ? "YA" : "BELUM"}`,
    );
    if (typeof s.completedTxns === "number")
      lines.push(
        `  transaksi selesai (counter): ${s.completedTxns.toLocaleString("id-ID")} (+${STAKE_POINTS_EACH} poin/stake 5 AURA)`,
      );
    if (s.rankPosition !== null && s.rankPosition !== undefined)
      lines.push(`  posisi leaderboard: #${s.rankPosition}`);
  } else {
    lines.push(`  poin: tidak tersedia (${s.pointsError})`);
  }
  if (s.txTask) {
    lines.push(
      `  task 50+ transaksi: ${s.txTask.completed ? "SELESAI" : "belum"} (${s.txTask.current ?? "?"}/${s.txTask.target}, +${s.txTask.points} poin)`,
    );
  }
  if (typeof s.streak === "number") {
    lines.push(
      `  streak login harian: ${s.streak}/${s.streakTarget} hari${s.loginClaimable ? " — klaim hari ini TERSEDIA" : ""}`,
    );
    if (typeof s.nextReward === "number") {
      // next_day dari API adalah Unix timestamp (detik), bukan nomor hari.
      const nextDate = s.nextDay
        ? new Date(s.nextDay * 1000).toLocaleDateString("id-ID", {
            timeZone: "Asia/Jakarta",
          })
        : "?";
      lines.push(
        `  reward login berikutnya: +${s.nextReward} poin (klaim berikutnya ${nextDate})`,
      );
    }
  } else {
    lines.push(`  streak: tidak tersedia${s.streakError ? ` (${s.streakError})` : ""}`);
  }
  if (s.streakTask) {
    lines.push(
      `  task streak 7 hari: ${s.streakTask.completed ? "SELESAI" : "belum"} (+${s.streakTask.points} poin)`,
    );
  }
  if (typeof s.tasksDone === "number")
    lines.push(`  task selesai: ${s.tasksDone}/${s.tasksTotal}`);
  lines.push(`  token AURA: ${s.token}`);
  lines.push(`  pool stake: ${s.pool}`);
  return lines.join("\n");
}
