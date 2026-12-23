import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ReturnRules } from "../template/js/return-rules.js";
import { Policy } from "./policy.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const VENDOR = path.join(ROOT, "vendor/agentify-website");
const MARK = ".return-policy-kit";

/** The policy file, checked against its own examples. :raises Error: with every problem. */
export function load(file) {
  const policy = Policy.read(fs.readFileSync(file, "utf8"));
  const rules = new ReturnRules(policy);
  const wrong = Policy.wrongExamples(policy, rules);
  if (wrong.length) throw new Error(`The policy does not give the answers you expect:\n- ${wrong.join("\n- ")}`);
  return { policy, rules };
}

function tokens(policy) {
  const labels = Object.values(policy.categories).map((c) => c.label.toLowerCase());
  const opened = Object.values(policy.categories).find((c) => c.conditions?.opened)?.label.toLowerCase() || labels[0];
  return {
    SHOP: policy.shop, NETWORK: `${policy.id.replaceAll("-", "_")}_returns`, WORKER: `${policy.id}-returns`, COLOR: policy.color, SINCE: policy.window_starts,
    TAG: policy.demo ? "demo shop, not real" : "returns", CATEGORY_LIST: labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}` : labels[0],
    QUERY_ONE: `Can I return ${labels[0]} 12 days after ${policy.window_starts}, unused?`, QUERY_TWO: `I opened something from ${opened} 10 days after ${policy.window_starts}. What happens?`,
  };
}

const escapeHtml = (s) => s.replaceAll("&", "&amp;").replaceAll("'", "&#39;");

/** Write a complete site folder. :return: {out, network, worker}. */
export function build(file, out) {
  const { policy } = load(file);
  const t = tokens(policy);
  if (fs.existsSync(out) && fs.readdirSync(out).length && !fs.existsSync(path.join(out, MARK))) {
    throw new Error(`${out} has files this kit did not make. Choose an empty folder.`);
  }
  const { examples, ...published } = policy;
  const put = (name, text) => { const to = path.join(out, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text); };
  const from = path.join(ROOT, "template");
  for (const entry of fs.readdirSync(from, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const source = path.join(entry.parentPath, entry.name);
    const name = path.relative(from, source);
    const text = fs.readFileSync(source, "utf8").replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
      if (!Object.hasOwn(t, key)) throw new Error(`Template ${name} uses unknown {{${key}}}.`);
      return name.endsWith(".html") ? escapeHtml(t[key]) : t[key];
    });
    put(name === "network.hocon" ? `${t.NETWORK}.hocon` : name, text);
  }
  put("js/policy.js", `// Made by return-policy-kit from the shop's policy file. Change that file, not this one.\nexport const POLICY = ${JSON.stringify(published, null, 2)};\n`);
  put("tests/examples.test.mjs", `import assert from "node:assert/strict";\nimport test from "node:test";\nimport { RULES } from "../js/shop.js";\n\n// The answers the shop wrote in its policy file.\nfor (const { category, days, condition, expect } of ${JSON.stringify(examples, null, 2)}) {\n  test(\`\${category}, \${days} days, \${condition}\`, () => {\n    const got = RULES.check(category, days, condition);\n    for (const [key, value] of Object.entries(expect)) assert.equal(got[key], value, key);\n  });\n}\n`);
  put(MARK, "Made by return-policy-kit. Building again overwrites the files here.\n");
  fs.cpSync(path.join(VENDOR, "runtime"), path.join(out, "runtime"), { recursive: true });
  const site = path.resolve(out);
  execFileSync(process.execPath, [path.join(VENDOR, "scripts/build_network.mjs"), path.join(site, `${t.NETWORK}.hocon`), "--manifest", path.join(site, "agent-manifest.json")], { stdio: ["ignore", "pipe", "pipe"] });
  return { out, network: t.NETWORK, worker: t.WORKER };
}
