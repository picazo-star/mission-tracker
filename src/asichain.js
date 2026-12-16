// Status ASI Chain testnet (blockDAG non-EVM, token ASI 18 desimal) —
// misi mulai 14 Des 2026: faucet 100 ASI tanpa cooldown (hanya bila saldo
// di bawah ceiling 1.500 ASI), kontrak counter Rholang EdyCounter
// ter-deploy + final, rutinitas harian 1 deploy counter. Tidak ada
// quest/poin/snapshot resmi (cek 14 Des) — bahasa resmi hanya "potential
// future incentives", mainnet target paruh kedua 2027.
// Modul ini read-only via API faucet publik: saldo wallet + konfigurasi
// faucet (jumlah klaim, ceiling kelayakan). Tidak mengklaim faucet,
// tidak mengirim deploy, tidak memakai private key.

export const ASICHAIN_FAUCET_API = "https://faucet.testnet.asichain.io/api";
const WALLET = "1111zTzsukHsr7Qg9C3TPLTcPpZAmGmQFPp2a4bChkkWDyZ3n4nvp";
// Ambang saldo rendah: di bawah ini top-up faucet (100 ASI, tanpa
// cooldown) perlu diklaim sebelum rutinitas deploy harian kehabisan phlo.
export const ASICHAIN_LOW_BALANCE_ASI = 10;

// Atomic (string desimal / BigInt, 18 desimal) -> ASI desimal, null bila
// tidak valid.
export function atomicToAsi(v) {
  if (typeof v === "bigint") return Number(v) / 1e18;
  if (typeof v !== "string" || !/^\d+$/.test(v)) return null;
  try {
    return Number(BigInt(v)) / 1e18;
  } catch {
    return null;
  }
}

async function getJson(fetchFn, path) {
  const res = await fetchFn(`${ASICHAIN_FAUCET_API}${path}`, {
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function asichainStatus(fetchFn = fetch) {
  try {
    const [bal, cfg] = await Promise.all([
      getJson(fetchFn, `/balance/${WALLET}`),
      getJson(fetchFn, "/config"),
    ]);
    const balanceAsi = atomicToAsi(bal?.balance);
    const faucetAmountAsi = atomicToAsi(cfg?.faucet_amount);
    const ceilingAsi = atomicToAsi(cfg?.eligibility_ceiling);
    return {
      balanceAsi,
      lowBalance:
        balanceAsi !== null && balanceAsi < ASICHAIN_LOW_BALANCE_ASI,
      faucetAmountAsi,
      ceilingAsi,
      // Masih boleh klaim faucet = saldo di bawah ceiling kelayakan.
      faucetEligible:
        balanceAsi !== null && ceilingAsi !== null && balanceAsi < ceilingAsi,
      // OK = API faucet menjawab dan saldo terbaca.
      ok: balanceAsi !== null,
    };
  } catch (e) {
    return {
      balanceAsi: null,
      lowBalance: false,
      faucetAmountAsi: null,
      ceilingAsi: null,
      faucetEligible: false,
      apiError: e.message ?? String(e),
      ok: false,
    };
  }
}

export function formatAsichainStatus(s) {
  const lines = ["ASI Chain testnet (blockDAG, ASI)"];
  if (s.apiError) {
    lines.push(`  API faucet tidak terjangkau (${s.apiError})`);
    return lines.join("\n");
  }
  lines.push(
    `  saldo wallet ${s.balanceAsi === null ? "?" : s.balanceAsi.toFixed(6)} ASI` +
      (s.lowBalance
        ? ` — RENDAH (< ${ASICHAIN_LOW_BALANCE_ASI} ASI), klaim faucet ${s.faucetAmountAsi ?? 100} ASI`
        : ""),
  );
  lines.push(
    s.faucetEligible
      ? `  faucet: ${s.faucetAmountAsi ?? "?"} ASI/klaim tanpa cooldown, layak klaim (saldo < ceiling ${s.ceilingAsi ?? "?"} ASI)`
      : `  faucet: tidak layak klaim (saldo >= ceiling ${s.ceilingAsi ?? "?"} ASI)`,
  );
  lines.push("  poin/quest resmi: tidak ada (cek 14 Des 2026); rutinitas harian saja");
  return lines.join("\n");
}
