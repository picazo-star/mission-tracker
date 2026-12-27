// Tes modul RaveNet: ringkasan state runner sintetis (bukan state asli).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  summarizeRavenetState,
  ravenetStatus,
  formatRavenetStatus,
} from "../src/ravenet.js";

const NOW = new Date("2026-12-27T03:00:00Z"); // 10:00 WIB
const HASH = `0x${"a".repeat(64)}`;

const STATE = {
  day: "2026-12-27",
  txs: {
    "swap:base-sepolia": HASH,
    "swap:ethereum-sepolia": HASH,
    "swap:arbitrum-sepolia": HASH,
    "vault:base-sepolia": HASH,
    "vault:ethereum-sepolia": HASH,
    "bridge:base-sepolia->ethereum-sepolia": HASH,
    "selftx:arbitrum-sepolia": HASH,
  },
  recorded: {},
  tasks: {},
};

describe("summarizeRavenetState", () => {
  it("menghitung tx per aksi/jaringan dan tx belum tercatat", () => {
    const s = summarizeRavenetState(STATE);
    assert.equal(s.txCount, 7);
    assert.equal(s.complete, true);
    assert.deepEqual(s.byAction, { swap: 3, vault: 2, bridge: 1, selftx: 1 });
    assert.deepEqual(s.networks, [
      "arbitrum-sepolia",
      "base-sepolia",
      "ethereum-sepolia",
    ]);
    assert.equal(s.recorded, 0);
    assert.equal(s.unrecorded, 7);
  });

  it("hash rusak tidak dihitung; recorded mengurangi yang menunggu", () => {
    const s = summarizeRavenetState({
      ...STATE,
      txs: { ...STATE.txs, "swap:optimism-sepolia": "bukan-hash" },
      recorded: { "swap:base-sepolia": true },
      tasks: { "x-follow-official": true },
    });
    assert.equal(s.txCount, 7);
    assert.equal(s.recorded, 1);
    assert.equal(s.unrecorded, 6);
    assert.equal(s.tasksDone, 1);
    assert.equal(summarizeRavenetState(null), null);
    assert.equal(summarizeRavenetState({ day: "2026-12-27" }), null);
  });
});

describe("ravenetStatus + formatRavenetStatus", () => {
  it("membaca state terbaru dari direktori dan memformatnya", () => {
    const dir = mkdtempSync(join(tmpdir(), "ravenet-"));
    writeFileSync(
      join(dir, "state-2026-12-26.json"),
      JSON.stringify({ ...STATE, day: "2026-12-26" }),
    );
    writeFileSync(join(dir, "state-2026-12-27.json"), JSON.stringify(STATE));
    writeFileSync(join(dir, "session.json"), "{}"); // bukan state harian
    const s = ravenetStatus(dir, NOW);
    assert.equal(s.ok, true);
    assert.equal(s.latest.ranToday, true);
    assert.equal(s.latest.file, "state-2026-12-27.json");
    const out = formatRavenetStatus(s);
    assert.match(out, /tx on-chain 7\/7 \(lengkap\)/);
    assert.match(out, /7 tx BELUM tercatat, menunggu record\+verify\+claim Edy/);
  });

  it("state basi dan direktori kosong dilaporkan apa adanya", () => {
    const dir = mkdtempSync(join(tmpdir(), "ravenet-"));
    writeFileSync(
      join(dir, "state-2026-12-24.json"),
      JSON.stringify({ ...STATE, day: "2026-12-24" }),
    );
    const stale = ravenetStatus(dir, NOW);
    assert.equal(stale.ok, false);
    assert.equal(stale.latest.stale, true);
    assert.match(formatRavenetStatus(stale), /BASI/);

    const empty = ravenetStatus(mkdtempSync(join(tmpdir(), "ravenet-")), NOW);
    assert.equal(empty.ok, false);
    assert.match(formatRavenetStatus(empty), /tidak terbaca/);
  });
});
