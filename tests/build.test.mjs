import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "../lib/build.mjs";
import { ScriptedModel } from "./fixtures/scripted_model.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rpk-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const example = (name) => fileURLToPath(new URL(`../examples/${name}.yml`, import.meta.url));
const load = (dir, file) => import(pathToFileURL(path.join(dir, file)).href);

for (const [name, network, category] of [["northgate", "northgate_returns", "apparel"], ["alder-pine", "alder_pine_returns", "bedding"]]) {
  const out = path.join(tmp, name);
  test(`${name}: two agents answer from the shared rules`, async () => {
    assert.equal(build(example(name), out).network, network);
    const { AgentNetwork, validateNetwork } = await load(out, "runtime/kernel.js");
    const { ActionRegistry } = await load(out, "runtime/actions.js");
    const { TraceBus } = await load(out, "runtime/trace.js");
    const { runAgent } = await load(out, "runtime/runner.js");
    const { registerActions } = await load(out, "bridge/bridge-actions.js");
    const manifest = JSON.parse(fs.readFileSync(path.join(out, "agent-manifest.json"), "utf8"));
    const net = new AgentNetwork(JSON.parse(fs.readFileSync(path.join(out, `${network}.network.json`), "utf8")), network);
    assert.deepEqual(validateNetwork(net).errors, []);
    const actions = new ActionRegistry();
    registerActions({ register: (d) => actions.register({ base: "https://shop.example", network }, d) });
    const llm = new ScriptedModel([
      { tool: "eligibility_checker", arguments: { request: "x" } },
      { tool: "website_check_return", arguments: { category, days_since_delivery: 5, condition: "unused" } },
      { text: "checked" }, { text: "done" },
    ]);
    const result = await runAgent({ network: net, manifest, actions, baseOrigin: "https://shop.example", displayOrigin: "shop.example", llm, trace: new TraceBus(), slyData: {}, isTop: false, frontMan: net.findFrontMan(), mock: true, history: [] }, net.findFrontMan(), "Can it go back?", null, []);
    assert.equal(result.text, "done");
    const [receipt] = llm.toolResults(2);
    assert.equal(receipt.status, "succeeded");
    assert.equal(receipt.result.outcome, "full_refund");
  });
  test(`${name}: the site's own tests pass and no placeholder is left`, () => {
    execFileSync(process.execPath, ["--test", path.join(out, "tests/examples.test.mjs")], { env: { ...process.env, NODE_TEST_CONTEXT: "" }, stdio: "pipe" });
    for (const f of fs.readdirSync(out, { recursive: true, withFileTypes: true })) {
      if (f.isFile() && !f.parentPath.includes("runtime")) assert.doesNotMatch(fs.readFileSync(path.join(f.parentPath, f.name), "utf8"), /\{\{[A-Z_]+\}\}/, f.name);
    }
  });
}
test("a folder with someone else's files is left alone", () => {
  const dir = path.join(tmp, "mine");
  fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, "index.html"), "mine");
  assert.throws(() => build(example("northgate"), dir), /did not make/);
  assert.equal(fs.readFileSync(path.join(dir, "index.html"), "utf8"), "mine");
});
test("the command line answers, and fails with a reason", () => {
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL("../bin/cli.mjs", import.meta.url)), ...a], { encoding: "utf8" });
  assert.equal(JSON.parse(run("ask", example("alder-pine"), "furniture", "3", "opened").stdout).fee_percent, 20);
  const bad = run("ask", example("alder-pine"), "boats", "3", "opened");
  assert.equal(bad.status, 1); assert.match(bad.stderr, /Unknown category/);
  assert.equal(run("build").status, 1);
});
