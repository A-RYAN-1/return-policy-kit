/** Applies one shop's return policy. The page, the assistant and the shared read all use this file. */
export class ReturnRules {
  static CONDITIONS = ["unused", "opened", "worn", "defective"];

  /** :param policy: the parsed policy file, already checked by the kit. */
  constructor(policy) {
    this.policy = policy;
    this.since = policy.window_starts;
    this.daysField = `days_since_${this.since}`;
  }

  /** :return: {ok, category, eligible, outcome, reason, fee_percent, days_left, refund_to, postage_paid_by},
   *   or {ok: false, reason} on bad input. days_left is null when no window applies. */
  check(category, days, condition) {
    const { categories, defects } = this.policy;
    if (!Object.hasOwn(categories, category)) return { ok: false, reason: `Unknown category "${category}". Use one of: ${Object.keys(categories).join(", ")}.` };
    if (!ReturnRules.CONDITIONS.includes(condition)) return { ok: false, reason: `Unknown condition "${condition}". Use one of: ${ReturnRules.CONDITIONS.join(", ")}.` };
    if (!Number.isInteger(days) || days < 0 || days > 3650) return { ok: false, reason: `days must be a whole number of days since ${this.since}, 0 or more.` };
    const cat = categories[category];
    const label = cat.label.toLowerCase();
    const no = (reason, left = null) => this.answer(category, { outcome: "none", reason }, left);
    if (cat.never_returnable) return no(cat.reason || `${cat.label} are never returnable.`);
    if (condition === "defective") {
      const left = defects.window_days - days;
      if (left < 0) return no(`The ${defects.window_days}-day defect window ended ${-left} day(s) ago.`, 0);
      return this.answer(category, { outcome: "full_refund", reason: `Defective items are refunded in full within ${defects.window_days} days of ${this.since}.`, refund_to: defects.refund_to, postage_paid_by: defects.postage_paid_by }, left);
    }
    if (cat.window_days === 0) return no(cat.reason || `${cat.label} are final sale; only defective items are covered.`);
    const left = cat.window_days - days;
    if (left < 0) return no(`The ${cat.window_days}-day return window for ${label} ended ${-left} day(s) ago.`, 0);
    const own = cat.conditions?.[condition];
    const rule = own && days <= (own.within_days ?? Infinity) ? own : this.policy.conditions?.[condition];
    if (!rule) return this.answer(category, { outcome: "full_refund", reason: `Full refund within ${cat.window_days} days of ${this.since}.` }, left);
    return this.answer(category, { ...rule, reason: rule.reason || ReturnRules.reason(rule, condition, cat.label) }, Math.min(left, (rule.within_days ?? Infinity) - days));
  }

  answer(category, rule, left) {
    const eligible = rule.outcome !== "none";
    const refunds = rule.outcome === "full_refund" || rule.outcome === "refund_with_fee";
    return {
      ok: true, category, eligible, outcome: rule.outcome, reason: rule.reason, fee_percent: rule.fee_percent || 0, days_left: left,
      refund_to: refunds ? rule.refund_to || this.policy.refund_to : null,
      postage_paid_by: eligible ? rule.postage_paid_by || this.policy.postage_paid_by : null,
    };
  }

  /** The sentence used when the policy file gives none. */
  static reason(rule, condition, label) {
    const what = `${condition[0].toUpperCase()}${condition.slice(1)} ${label.toLowerCase()}`;
    return {
      none: `${what} cannot be returned.`,
      exchange_only: `${what} can be exchanged, not refunded.`,
      refund_with_fee: `${what}: refund minus a ${rule.fee_percent} percent restocking fee.`,
      full_refund: `${what}: full refund.`,
    }[rule.outcome];
  }

  /** The whole policy as plain data, for the page and for general questions. */
  state() {
    const { shop, demo, categories, conditions, defects, refund_to, postage_paid_by } = this.policy;
    return {
      shop: demo ? `${shop} (a fictional shop for a demo)` : shop,
      windowStarts: this.since,
      categories: Object.entries(categories).map(([id, c]) => ({ id, label: c.label, windowDays: c.window_days, note: c.note || "", neverReturnable: Boolean(c.never_returnable), conditionRules: c.conditions || {} })),
      conditions: ReturnRules.CONDITIONS, conditionRules: conditions || {}, defects, refundTo: refund_to, postagePaidBy: postage_paid_by,
    };
  }
}
