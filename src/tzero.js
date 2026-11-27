// Status Tzero — launchpad testnet di Base Sepolia (chain 84532).
// Membaca saldo T0 + nilai tukarnya ke ETH langsung dari kontrak (read-only,
// tanpa private key) via eth_call RPC, dan mencoba API poin resmi.
// Catatan 27 Nov 2026: API poin https://testnet.tzer0.fun/api/points/<wallet>
// sudah mati sejak 19 Nov 2026 — poin dilaporkan sebagai "tidak tersedia"
// bila endpoint itu gagal, tanpa menggagalkan status on-chain.
// Siklus harian: beli Fuel 1 ETH + Crew 0,01 ETH, tahan >= 60 menit sampai
// poin terhitung, lalu jual T0 kembali ke ETH (recycle).

const RPC_URL = "https://sepolia.base.org";
const CHAIN_ID = 84532;
const T0 = "0x15522727F10Ea666Ebb4fD4c23B394580F10FED4";
const ROUTER = "0x21BbD201c69d0091707d0367D3AD6875cEc150e1";
const LAUNCHPAD = "0xbce48917C41BB45Ad15f859E4Bf0e4EEa74bAd5c";
const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";
const POINTS_API = "https://testnet.tzer0.fun/api/points";
const SEASON = "Season 0";
const MIN_POINTS_ELIGIBLE = 500;

const BALANCE_OF_SELECTOR = "0x70a08231"; // balanceOf(address)
const TOTAL_SUPPLY_SELECTOR = "0x18160ddd"; // totalSupply()
const QUOTE_SELECTOR = "0x65bf85f9"; // quoteTokensForNative(address,uint256)
const RPC_TIMEOUT_MS = 30000;
const POINTS_TIMEOUT_MS = 15000;

function padAddress(addr) {
  return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

function padUint256(n) {
  return n.toString(16).padStart(64, "0");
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

// Coba API poin resmi; kembalikan { points } atau { error } — tidak pernah throw.
async function fetchPoints(address) {
  try {
    const res = await fetch(`${POINTS_API}/${address}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(POINTS_TIMEOUT_MS),
    });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    const data = await res.json();
    const points =
      data?.points ?? data?.totalPoints ?? data?.data?.points ?? null;
    if (typeof points !== "number")
      return { error: "respons tanpa angka poin", raw: data };
    return { points };
  } catch (e) {
    return { error: e.name === "TimeoutError" ? "timeout" : e.message };
  }
}

export async function tzeroStatus(address = EOA) {
  const out = {
    chain: "base_sepolia",
    chainId: CHAIN_ID,
    token: T0,
    router: ROUTER,
    launchpad: LAUNCHPAD,
    address: address.toLowerCase(),
    season: SEASON,
    minPointsEligible: MIN_POINTS_ELIGIBLE,
    ok: false,
  };
  try {
    out.block = parseInt(await rpc("eth_blockNumber"), 16);
  } catch (e) {
    out.chainError = e.message;
  }
  if (Number.isInteger(out.block)) {
    try {
      const ethWei = BigInt(await rpc("eth_getBalance", [out.address, "latest"]));
      out.ethBalance = Number(ethWei) / 1e18;
    } catch (e) {
      out.ethBalanceError = e.message;
    }
    try {
      const rawBal = await ethCall(
        T0,
        BALANCE_OF_SELECTOR + padAddress(out.address),
      );
      out.t0BalanceWei = BigInt(rawBal);
      out.t0Balance = Number(out.t0BalanceWei) / 1e18;
      // Nilai T0 dalam ETH menurut router launchpad (quote jual saat ini).
      const rawQuote = await ethCall(
        ROUTER,
        QUOTE_SELECTOR + padAddress(T0) + padUint256(out.t0BalanceWei),
      );
      out.t0ValueEth = Number(BigInt(rawQuote)) / 1e18;
    } catch (e) {
      out.t0Error = e.message;
    }
    try {
      const rawSupply = await ethCall(T0, TOTAL_SUPPLY_SELECTOR);
      out.t0TotalSupply = Number(BigInt(rawSupply)) / 1e18;
    } catch (e) {
      out.t0SupplyError = e.message;
    }
  }
  const points = await fetchPoints(out.address);
  if (typeof points.points === "number") out.points = points.points;
  else out.pointsError = points.error;
  out.ok =
    Number.isInteger(out.block) &&
    typeof out.t0Balance === "number" &&
    typeof out.t0ValueEth === "number";
  return out;
}

export function formatTzeroStatus(s) {
  const lines = ["Tzero (Base Sepolia, chain 84532) — " + s.season];
  lines.push(`  blok: ${s.block ?? "?"}`);
  if (s.chainError) lines.push(`  chain error: ${s.chainError}`);
  if (typeof s.ethBalance === "number")
    lines.push(`  ETH ${s.address.slice(0, 10)}…: ${s.ethBalance.toFixed(4)} ETH`);
  if (s.ethBalanceError) lines.push(`  ETH error: ${s.ethBalanceError}`);
  if (typeof s.t0Balance === "number") {
    lines.push(`  T0: ${s.t0Balance.toLocaleString("id-ID", { maximumFractionDigits: 4 })} T0`);
    lines.push(
      `  nilai T0 (quote jual router): ${s.t0ValueEth.toFixed(4)} ETH`,
    );
    if (typeof s.t0TotalSupply === "number")
      lines.push(
        `  total supply T0: ${s.t0TotalSupply.toLocaleString("id-ID", { maximumFractionDigits: 0 })} T0`,
      );
  }
  if (s.t0Error) lines.push(`  T0 error: ${s.t0Error}`);
  if (s.t0SupplyError) lines.push(`  T0 supply error: ${s.t0SupplyError}`);
  if (typeof s.points === "number") {
    lines.push(`  poin: ${s.points.toLocaleString("id-ID")}`);
    lines.push(
      `  eligible airdrop (>= ${s.minPointsEligible} poin): ${s.points >= s.minPointsEligible ? "YA" : "BELUM"}`,
    );
  } else {
    lines.push(
      `  poin: tidak tersedia (API poin mati sejak 19 Nov 2026; error: ${s.pointsError})`,
    );
  }
  lines.push(`  token T0: ${s.token}`);
  lines.push(`  launchpad: ${s.launchpad}`);
  return lines.join("\n");
}
