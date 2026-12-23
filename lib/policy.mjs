import { parse } from "yaml";

/** Reads and checks a policy file. Every problem is reported at once, in words a shop owner can act on. */
export class Policy {
  static OUTCOMES = ["full_refund", "refund_with_fee", "exchange_only", "none"];
  static REFUND = ["original_payment", "store_credit"];
  static PAYS = ["shop", "shopper"];
  static TOP = ["id", "shop", "demo", "color", "window_starts", "refund_to", "postage_paid_by", "defects", "conditions", "categories", "examples"];
  static CATEGORY = ["label", "window_days", "note", "reason", "never_returnable", "conditions"];
  static RULE = ["outcome", "fee_percent", "within_days", "refund_to", "postage_paid_by", "reason"];
  static DEFECTS = ["window_days", "refund_to", "postage_paid_by"];

  /** :return: the policy with defaults filled in. :raises Error: listing every problem. */
  static read(text) {
    const p = parse(text);
    const problems = Policy.problems(p);
    if (problems.length) throw new Error(`The policy file has ${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
    return { demo: false, color: "#1f4d3a", window_starts: "delivery", ...p };
  }

  static problems(p) {
    const out = [];
    const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
    if (!isMap(p)) return ["It must be a list of settings such as `shop: My Shop`."];
    const keys = (v, allowed, at) => { for (const k of Object.keys(v)) if (!allowed.includes(k)) out.push(`${at}${k} is not a setting. Use: ${allowed.join(", ")}.`); };
    const oneOf = (v, allowed, at, required) => { if (v === undefined ? required : !allowed.includes(v)) out.push(`${at} must be one of: ${allowed.join(", ")}.`); };
    const days = (v, at, required = true) => { if (v === undefined ? required : !(Number.isInteger(v) && v >= 0 && v <= 3650)) out.push(`${at} must be a whole number of days, 0 to 3650.`); };
    // These go into the agents' instructions and the page, so markup and template characters are refused.
    const words = (v, at, required, max = 200) => { if (v === undefined ? required : !(typeof v === "string" && v.trim() && v.length <= max && !/["\\{}<>\n\r]/.test(v))) out.push(`${at} must be 1 to ${max} characters on one line, without " \\ { } < or >.`); };
    const rule = (r, at) => {
      if (!isMap(r)) return out.push(`${at} must have an outcome.`);
      keys(r, Policy.RULE, `${at}.`);
      oneOf(r.outcome, Policy.OUTCOMES, `${at}.outcome`, true);
      const fee = Number.isFinite(r.fee_percent) && r.fee_percent > 0 && r.fee_percent <= 100;
      if (r.outcome === "refund_with_fee" ? !fee : r.fee_percent !== undefined) out.push(`${at}.fee_percent must be above 0 and up to 100, and only with the outcome refund_with_fee.`);
      days(r.within_days, `${at}.within_days`, false);
      oneOf(r.refund_to, Policy.REFUND, `${at}.refund_to`);
      oneOf(r.postage_paid_by, Policy.PAYS, `${at}.postage_paid_by`);
      words(r.reason, `${at}.reason`);
    };
    const rules = (v, at) => {
      if (v === undefined) return;
      if (!isMap(v)) return out.push(`${at} must list conditions.`);
      for (const [name, r] of Object.entries(v)) {
        if (["opened", "worn", "unused"].includes(name)) rule(r, `${at}.${name}`);
        else out.push(`${at}.${name} is not a condition here. Use unused, opened or worn. Defective items follow the defects section.`);
      }
    };
    keys(p, Policy.TOP, "");
    if (typeof p.id !== "string" || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(p.id) || p.id.length > 40) out.push("id must be lowercase words joined by dashes, such as alder-pine.");
    words(p.shop, "shop", true, 60);
    if (p.demo !== undefined && typeof p.demo !== "boolean") out.push("demo must be true or false.");
    if (p.color !== undefined && !/^#[0-9a-f]{6}$/i.test(p.color)) out.push('color must look like "#1f4d3a", in quotes.');
    oneOf(p.window_starts, ["delivery", "order"], "window_starts");
    oneOf(p.refund_to, Policy.REFUND, "refund_to", true);
    oneOf(p.postage_paid_by, Policy.PAYS, "postage_paid_by", true);
    if (isMap(p.defects)) {
      keys(p.defects, Policy.DEFECTS, "defects.");
      days(p.defects.window_days, "defects.window_days");
      oneOf(p.defects.refund_to, Policy.REFUND, "defects.refund_to");
      oneOf(p.defects.postage_paid_by, Policy.PAYS, "defects.postage_paid_by");
    } else out.push("defects must say what happens to defective items, starting with window_days.");
    rules(p.conditions, "conditions");
    for (const [name, r] of Object.entries(isMap(p.conditions) ? p.conditions : {})) if (r?.within_days !== undefined) out.push(`conditions.${name}.within_days only works inside a category.`);
    if (!isMap(p.categories) || !Object.keys(p.categories).length) return [...out, "categories must list at least one category."];
    for (const [id, c] of Object.entries(p.categories)) {
      const at = `categories.${id}`;
      if (!/^[a-z][a-z0-9_]*$/.test(id)) out.push(`${at}: use lowercase letters, digits and _ in the name.`);
      if (!isMap(c)) { out.push(`${at} must have a label and window_days.`); continue; }
      keys(c, Policy.CATEGORY, `${at}.`);
      words(c.label, `${at}.label`, true, 40);
      if (!c.never_returnable) days(c.window_days, `${at}.window_days`);
      words(c.note, `${at}.note`);
      words(c.reason, `${at}.reason`);
      rules(c.conditions, `${at}.conditions`);
    }
    if (!Array.isArray(p.examples) || p.examples.length < 3) out.push("examples must list at least 3 answers you expect, so the kit can prove it read your policy the way you meant it.");
    return out;
  }

  /** The examples the rules answer differently from what the shop expects. */
  static wrongExamples(policy, rules) {
    return policy.examples.flatMap(({ category, days, condition, expect }, i) => {
      const at = `examples ${i + 1} (${category}, ${days} days, ${condition})`;
      if (!expect || !Object.keys(expect).length) return [`${at}: expect is empty.`];
      const got = rules.check(category, days, condition);
      return Object.entries(expect).filter(([k, v]) => got[k] !== v).map(([k, v]) => `${at}: you expect ${k} ${v}, the policy gives ${got[k]}. ${got.reason}`);
    });
  }
}
