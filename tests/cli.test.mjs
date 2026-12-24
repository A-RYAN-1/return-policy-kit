import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../bin/cli.mjs", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

test("init writes a starter that passes check and is not a demo, and never overwrites a policy", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "kit-")), file = path.join(folder, "my-shop.yml");
  try {
    assert.equal(run("init", file).status, 0);
    assert.match(run("check", file).stdout, /all 3 examples/);
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /demo/);
    fs.writeFileSync(file, "mine");
    const again = run("init", file);
    assert.equal(again.status, 1);
    assert.match(again.stderr, /already exists/);
    assert.equal(fs.readFileSync(file, "utf8"), "mine");
  } finally { fs.rmSync(folder, { recursive: true }); }
});
