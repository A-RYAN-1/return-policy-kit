import { RULES } from "./shop.js";
import { ReturnRules } from "./return-rules.js";

/** The shop's two public reads. The page registers them for its own assistant, the bridge for other sites. */
export function registerReads(actions, sharing = {}) {
  actions.register({
    name: "get_site_state",
    description: "Read the shop's return policy: each category with its return window in days, note and rules, the item conditions, the defect rules, where refunds go and who pays return postage. Call it before explaining the policy in general. It has nothing about any shopper or order.",
    effect: "read",
    ...sharing,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => RULES.state(),
  });
  actions.register({
    name: "check_return",
    description: `Apply the shop's rules to one item. Give the category id, the whole days since ${RULES.since} and the condition. Returns eligible, the outcome (full_refund, refund_with_fee, exchange_only or none), the reason, the fee percent, the days left, refund_to (original_payment, store_credit or null) and postage_paid_by (shop, shopper or null). Call it for any 'can I return this' question; never work out eligibility yourself.`,
    effect: "read",
    ...sharing,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["category", RULES.daysField, "condition"],
      properties: {
        category: { type: "string", enum: Object.keys(RULES.policy.categories), description: "Category id from website_get_site_state." },
        [RULES.daysField]: { type: "integer", minimum: 0, maximum: 3650, description: `Whole days since ${RULES.since}.` },
        condition: { type: "string", enum: ReturnRules.CONDITIONS, description: "The item's condition." },
      },
    },
    execute: (a) => RULES.check(a.category, a[RULES.daysField], a.condition),
  });
}
