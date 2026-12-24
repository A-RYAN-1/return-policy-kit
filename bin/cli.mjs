#!/usr/bin/env node
import { constants, copyFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { build, load } from "../lib/build.mjs";

const USAGE = `return-policy-kit: publish a returns agent from one policy file

  return-policy-kit init <policy.yml>                                write a starter policy to change
  return-policy-kit check <policy.yml>                               read the policy and test its examples
  return-policy-kit ask <policy.yml> <category> <days> <condition>   see the answer a shopper gets
  return-policy-kit build <policy.yml> [--out <folder>]              write the site (default dist/<id>)`;

try {
  const { positionals: [command, file, ...rest], values } = parseArgs({ allowPositionals: true, options: { out: { type: "string" }, help: { type: "boolean", short: "h" } } });
  if (values.help || !command) console.log(USAGE);
  else if (!["init", "check", "ask", "build"].includes(command) || !file) throw new Error(USAGE);
  else if (command === "init") {
    try {
      copyFileSync(new URL("../examples/starter.yml", import.meta.url), file, constants.COPYFILE_EXCL);
    } catch (error) {
      throw error.code === "EEXIST" ? new Error(`${file} already exists. Nothing was changed.`) : error;
    }
    console.log(`Wrote ${file}. Change it to your rules, then run: check ${file}`);
  } else {
    const { policy, rules } = load(file);
    if (command === "check") console.log(`${policy.shop}: ${Object.keys(policy.categories).length} categories, all ${policy.examples.length} examples give the answers you expect.`);
    if (command === "ask") {
      const answer = rules.check(rest[0], Number(rest[1] || NaN), rest[2]);
      if (!answer.ok) throw new Error(answer.reason);
      console.log(JSON.stringify(answer, null, 2));
    }
    if (command === "build") {
      const site = build(file, values.out || `dist/${policy.id}`);
      console.log(`Wrote ${site.out}\nNetwork: ${site.network}\nPublish the folder on any https host, for example: cd ${site.out} && npx wrangler deploy\nOther sites then call https://<your site>/${site.network}`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
