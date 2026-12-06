// Uji asap CLI: bantuan dan perintah tak dikenal harus jalan dan keluar 0
// tanpa menyentuh jaringan (tidak ada perintah modul yang dijalankan).
// Jalankan: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const run = promisify(execFile);
const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "index.js");

describe("CLI", () => {
  it("tanpa argumen menampilkan bantuan dan keluar 0", async () => {
    const { stdout } = await run(process.execPath, [CLI]);
    assert.match(stdout, /mission-tracker v0\.1\.0/);
    assert.match(stdout, /Perintah:/);
    assert.match(stdout, /summary/);
    assert.match(stdout, /firstprint/);
  });

  it("perintah 'help' menampilkan bantuan dan keluar 0", async () => {
    const { stdout } = await run(process.execPath, [CLI, "help"]);
    assert.match(stdout, /Pemakaian: node src\/index\.js <perintah>/);
  });

  it("perintah tak dikenal menampilkan bantuan (bukan crash)", async () => {
    const { stdout } = await run(process.execPath, [CLI, "tidak-ada"]);
    assert.match(stdout, /mission-tracker v0\.1\.0/);
  });
});
