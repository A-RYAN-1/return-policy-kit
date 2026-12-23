import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../lib/build.mjs";
import { ReturnRules } from "../template/js/return-rules.js";
import { SiteData } from "./fixtures/northgate-by-hand.mjs";

const read = (name) => load(new URL(`../examples/${name}.yml`, import.meta.url)).rules;

test("the policy file answers exactly like the shop written by hand, for every item, day and condition", () => {
  const rules = read("northgate");
  let compared = 0;
  for (const category of [...Object.keys(SiteData.CATEGORIES), "boats"]) {
    for (const condition of [...SiteData.CONDITIONS, "shiny"]) {
      for (let days = -1; days <= 100; days++) {
        const { reason, ...got } = rules.check(category, days, condition);
        const { reason: byHand, ...want } = SiteData.check(category, days, condition);
        assert.deepEqual(got, want, `${category} ${condition} ${days}`);
        if (want.ok) assert.equal(reason, byHand);
        compared += 1;
      }
    }
  }
  assert.equal(compared, 3570);
});
test("the second shop differs where its policy does", () => {
  const rules = read("alder-pine");
  const terms = (...a) => { const r = rules.check(...a); return [r.outcome, r.fee_percent, r.refund_to, r.postage_paid_by]; };
  assert.deepEqual(terms("furniture", 14, "opened"), ["refund_with_fee", 20, "original_payment", "shopper"]);
  assert.deepEqual(terms("kitchenware", 30, "opened"), ["full_refund", 0, "store_credit", "shop"]);
  assert.deepEqual(terms("lighting", 30, "worn"), ["none", 0, null, null]);
  assert.deepEqual(terms("clearance", 90, "defective"), ["full_refund", 0, "original_payment", "shop"]);
  assert.deepEqual(terms("clearance", 91, "defective"), ["none", 0, null, null]);
  assert.deepEqual(terms("made_to_order", 1, "defective"), ["none", 0, null, null]);
});
test("a window can count from the order date, and the question then asks for that", () => {
  const rules = new ReturnRules({ ...read("northgate").policy, window_starts: "order" });
  assert.equal(rules.daysField, "days_since_order");
  assert.match(rules.check("apparel", 5, "unused").reason, /30 days of order/);
});
