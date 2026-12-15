// Status Lightchain AI testnet (chain 8200, token LCAI) — misi mulai
// 14 Des 2026: faucet 2 LCAI/24 jam, kontrak kecil ter-deploy, deposit
// prepaid 0,1 LCAI, inferensi Developer API (gemma4:e2b + llama3-8b).
// Tidak ada quest/poin/snapshot resmi (dicek 14 Des) — rutinitas harian
// hanya 1 inferensi + 1 interaksi kontrak + klaim faucet sampai snapshot.
// Modul ini read-only via RPC publik: chainId, blok terakhir, saldo +
// nonce EOA, dan keberadaan kode kontrak + eth_call kosong (return 42).
// Tidak mengirim transaksi, tidak memakai private key / API key.

export const LIGHTCHAIN_RPC = "https://rpc.testnet.lightchain.ai";
export const LIGHTCHAIN_CHAIN_ID = 8200;
const EOA = "0xb5d931634cEB47Bbf983f01a3F4bD75D081AB32b";
export const LIGHTCHAIN_CONTRACT = "0xB767448Dfab1720D1b84297A6660a0B85aae4a1F";
// Ambang saldo rendah: di bawah ini faucet harian (2 LCAI) perlu diklaim
// sebelum rutinitas inferensi/kontrak kehabisan gas.
export const LIGHTCHAIN_LOW_BALANCE_LCAI = 0.5;

// Hex quantity RPC ("0x...") -> BigInt, null bila tidak valid.
export function hexToBigInt(v) {
  if (typeof v !== "string" || !/^0x[0-9a-fA-F]+$/.test(v)) return null;
  try {
    return BigInt(v);
  } catch {
    return null;
  }
}

// Wei (BigInt) -> LCAI desimal untuk tampilan.
export function weiToLcai(wei) {
  return typeof wei === "bigint" ? Number(wei) / 1e18 : null;
}

async function rpc(fetchFn, method, params) {
  const res = await fetchFn(LIGHTCHAIN_RPC, {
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

export async function lightchainStatus(fetchFn = fetch) {
  try {
    const [chainIdHex, blockHex, balanceHex, nonceHex, code, callRet] =
      await Promise.all([
        rpc(fetchFn, "eth_chainId", []),
        rpc(fetchFn, "eth_blockNumber", []),
        rpc(fetchFn, "eth_getBalance", [EOA, "latest"]),
        rpc(fetchFn, "eth_getTransactionCount", [EOA, "latest"]),
        rpc(fetchFn, "eth_getCode", [LIGHTCHAIN_CONTRACT, "latest"]),
        rpc(fetchFn, "eth_call", [{ to: LIGHTCHAIN_CONTRACT, data: "0x" }, "latest"]),
      ]);
    const chainId = hexToBigInt(chainIdHex);
    const balanceWei = hexToBigInt(balanceHex);
    const balanceLcai = weiToLcai(balanceWei);
    const callValue = hexToBigInt(callRet);
    const contractAlive =
      typeof code === "string" && code !== "0x" && code.length > 2;
    return {
      chainId: chainId === null ? null : Number(chainId),
      chainOk: chainId !== null && Number(chainId) === LIGHTCHAIN_CHAIN_ID,
      blockNumber: (() => {
        const b = hexToBigInt(blockHex);
        return b === null ? null : Number(b);
      })(),
      balanceLcai,
      lowBalance:
        balanceLcai !== null && balanceLcai < LIGHTCHAIN_LOW_BALANCE_LCAI,
      nonce: (() => {
        const n = hexToBigInt(nonceHex);
        return n === null ? null : Number(n);
      })(),
      contractAlive,
      callReturns: callValue === null ? null : Number(callValue),
      // OK = RPC menjawab di chain yang benar dan kontrak masih hidup.
      ok: chainId !== null && Number(chainId) === LIGHTCHAIN_CHAIN_ID && contractAlive,
    };
  } catch (e) {
    return {
      chainId: null,
      chainOk: false,
      blockNumber: null,
      balanceLcai: null,
      lowBalance: false,
      nonce: null,
      contractAlive: false,
      callReturns: null,
      rpcError: e.message ?? String(e),
      ok: false,
    };
  }
}

export function formatLightchainStatus(s) {
  const lines = ["Lightchain AI testnet (chain 8200, LCAI)"];
  if (s.rpcError) {
    lines.push(`  RPC tidak terjangkau (${s.rpcError})`);
    return lines.join("\n");
  }
  lines.push(
    `  chain ${s.chainId ?? "?"}${s.chainOk ? "" : " — BUKAN 8200!"}, blok ${s.blockNumber ?? "?"}`,
  );
  lines.push(
    `  saldo EOA ${s.balanceLcai === null ? "?" : s.balanceLcai.toFixed(6)} LCAI, nonce ${s.nonce ?? "?"}` +
      (s.lowBalance
        ? ` — RENDAH (< ${LIGHTCHAIN_LOW_BALANCE_LCAI} LCAI), klaim faucet 2 LCAI`
        : ""),
  );
  lines.push(
    s.contractAlive
      ? `  kontrak ${LIGHTCHAIN_CONTRACT} hidup, eth_call return ${s.callReturns ?? "?"}`
      : `  kontrak ${LIGHTCHAIN_CONTRACT} TIDAK ADA KODE — chain mungkin di-reset`,
  );
  lines.push("  poin/quest resmi: tidak ada (cek 14 Des 2026); rutinitas harian saja");
  return lines.join("\n");
}
