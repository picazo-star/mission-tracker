// Status BuzzChain testnet (Ethereum Sepolia, chain 11155111) — misi
// mulai 20 Nov 2026: NFT validator #2842 ter-stake di Vault (1 NFT =
// 1 seat), reward $BUZZ dari "Proof of Engagement" (post X menyebut
// @buzzchain_io). Rutinitas harian: cek pending, klaim hanya bila
// >= 1 BUZZ. Sequencer macet di blok 698 sejak 27 Nov 2026 (cek
// 16 Des) dan belum ada pengumuman snapshot/BGE.
// Modul ini read-only via RPC Sepolia publik: stakerOf seat, pending
// reward, saldo BUZZ EOA, total seat ter-stake, dan blok sequencer
// terakhir. Tidak mengklaim reward, tidak memakai private key.

export const BUZZCHAIN_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
export const BUZZCHAIN_VAULT = "0x5263121Df28F91EC3c2773814a7c798c0849E148";
export const BUZZCHAIN_TOKEN = "0xc8bdca3cFD13BcB2b1E5C4Aa3bc35C7196009e2b";
export const BUZZCHAIN_SEQUENCER = "0x44e6c7bC1146259Ff63a9b514B42C86F272631a2";
export const BUZZCHAIN_SEAT_ID = 2842;
const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";
// Ambang klaim rutinitas harian: pending di bawah ini tidak diklaim
// (menghindari klaim debu yang membuang gas Sepolia).
export const BUZZCHAIN_CLAIM_MIN_BUZZ = 1;

// Selector fungsi (keccak256 tanda tangan, 4 byte pertama).
const SEL = {
  stakerOf: "0xac86e186", // stakerOf(uint256)
  pendingRewards: "0x7dcb2abf", // pendingRewards(uint256)
  totalStaked: "0x817b1cd2", // totalStaked()
  queuedRewards: "0x63d38c3b", // queuedRewards()
  balanceOf: "0x70a08231", // balanceOf(address)
  latestBlock: "0x07e2da96", // latestBlock()
};

function pad32(hexNoPrefix) {
  return hexNoPrefix.padStart(64, "0");
}

// Hasil eth_call uint256 (hex 32 byte) -> BigInt, null bila tidak valid.
export function decodeUint256(hex) {
  if (typeof hex !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hex)) return null;
  try {
    return BigInt(hex);
  } catch {
    return null;
  }
}

// Hasil eth_call address (hex 32 byte, alamat di 20 byte terakhir)
// -> alamat checksum-agnostik huruf kecil, null bila tidak valid.
export function decodeAddress(hex) {
  if (typeof hex !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hex)) return null;
  return "0x" + hex.slice(-40).toLowerCase();
}

// Wei (BigInt, 18 desimal) -> BUZZ desimal untuk tampilan.
export function weiToBuzz(wei) {
  return typeof wei === "bigint" ? Number(wei) / 1e18 : null;
}

async function rpc(fetchFn, method, params) {
  const res = await fetchFn(BUZZCHAIN_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message ?? JSON.stringify(data.error));
  return data.result;
}

function ethCall(fetchFn, to, data) {
  return rpc(fetchFn, "eth_call", [{ to, data }, "latest"]);
}

export async function buzzchainStatus(fetchFn = fetch) {
  try {
    const seatArg = pad32(BUZZCHAIN_SEAT_ID.toString(16));
    const [stakerHex, pendingHex, totalHex, queuedHex, balanceHex, latestHex] =
      await Promise.all([
        ethCall(fetchFn, BUZZCHAIN_VAULT, SEL.stakerOf + seatArg),
        ethCall(fetchFn, BUZZCHAIN_VAULT, SEL.pendingRewards + seatArg),
        ethCall(fetchFn, BUZZCHAIN_VAULT, SEL.totalStaked),
        ethCall(fetchFn, BUZZCHAIN_VAULT, SEL.queuedRewards),
        ethCall(fetchFn, BUZZCHAIN_TOKEN, SEL.balanceOf + pad32(EOA.slice(2).toLowerCase())),
        ethCall(fetchFn, BUZZCHAIN_SEQUENCER, SEL.latestBlock),
      ]);
    const staker = decodeAddress(stakerHex);
    const pendingBuzz = weiToBuzz(decodeUint256(pendingHex));
    const totalStaked = decodeUint256(totalHex);
    const queuedBuzz = weiToBuzz(decodeUint256(queuedHex));
    const balanceBuzz = weiToBuzz(decodeUint256(balanceHex));
    // latestBlock() -> (uint64 number, bytes32 hash, uint64 timestamp):
    // nomor blok ada di kata 32-byte pertama.
    const sequencerBlock =
      typeof latestHex === "string" && latestHex.length >= 66
        ? decodeUint256(latestHex.slice(0, 66))
        : null;
    const stillStaked = staker !== null && staker === EOA.toLowerCase();
    return {
      seatId: BUZZCHAIN_SEAT_ID,
      staker,
      stillStaked,
      pendingBuzz,
      claimable: pendingBuzz !== null && pendingBuzz >= BUZZCHAIN_CLAIM_MIN_BUZZ,
      balanceBuzz,
      totalStaked: totalStaked === null ? null : Number(totalStaked),
      queuedBuzz,
      sequencerBlock: sequencerBlock === null ? null : Number(sequencerBlock),
      // OK = RPC menjawab dan seat masih ter-stake atas nama EOA.
      ok: stillStaked && pendingBuzz !== null,
    };
  } catch (e) {
    return {
      seatId: BUZZCHAIN_SEAT_ID,
      staker: null,
      stillStaked: false,
      pendingBuzz: null,
      claimable: false,
      balanceBuzz: null,
      totalStaked: null,
      queuedBuzz: null,
      sequencerBlock: null,
      rpcError: e.message ?? String(e),
      ok: false,
    };
  }
}

export function formatBuzzchainStatus(s) {
  const lines = ["BuzzChain testnet (Sepolia, $BUZZ)"];
  if (s.rpcError) {
    lines.push(`  RPC Sepolia tidak terjangkau (${s.rpcError})`);
    return lines.join("\n");
  }
  lines.push(
    s.stillStaked
      ? `  seat #${s.seatId} ter-stake atas nama EOA, total seat ${s.totalStaked ?? "?"}`
      : `  seat #${s.seatId} TIDAK ter-stake atas nama EOA (stakerOf=${s.staker ?? "?"}) — jangan re-stake otomatis`,
  );
  lines.push(
    `  pending ${s.pendingBuzz === null ? "?" : s.pendingBuzz.toFixed(5)} BUZZ` +
      (s.claimable
        ? ` — >= ${BUZZCHAIN_CLAIM_MIN_BUZZ} BUZZ, SIAP KLAIM`
        : ` — di bawah ambang klaim ${BUZZCHAIN_CLAIM_MIN_BUZZ} BUZZ`),
  );
  lines.push(
    `  saldo BUZZ EOA ${s.balanceBuzz === null ? "?" : s.balanceBuzz.toFixed(5)}, queued ${s.queuedBuzz === null ? "?" : s.queuedBuzz.toFixed(5)} BUZZ`,
  );
  lines.push(
    `  blok sequencer terakhir ${s.sequencerBlock ?? "?"} (macet di 698 sejak 27 Nov 2026; snapshot/BGE belum diumumkan, cek 16 Des)`,
  );
  return lines.join("\n");
}
