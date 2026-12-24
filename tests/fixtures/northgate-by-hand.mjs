// Northgate Outfitters: an invented shop used for the Refund Desk demo. All facts here are made up.
/**
 * The shop's return policy as data and one rule function, so the page, the assistant and
 * the shared bridge read use the same rules.
 */
export class SiteData {
  /** Product categories and their return terms. */
  static CATEGORIES = {
    apparel: { label: "Apparel", windowDays: 30, note: "Tags attached, unwashed, unworn." },
    footwear: { label: "Footwear", windowDays: 30, note: "Unworn, in the original box. Indoor try-on only." },
    electronics: { label: "Electronics", windowDays: 15, note: "Sealed gets a full refund. Opened carries a 15 percent restocking fee." },
    outdoor_gear: { label: "Outdoor gear", windowDays: 45, note: "Unused, with all parts." },
    sale_items: { label: "Sale items", windowDays: 0, note: "Final sale. Only defective items are covered." },
    gift_cards: { label: "Gift cards", windowDays: 0, note: "Never returnable." },
  };

  /** Conditions the shopper reports for the item. */
  static CONDITIONS = ["unused", "opened", "worn", "defective"];

  /** Window for a defective item in any category except gift cards, in days. */
  static DEFECT_WINDOW_DAYS = 60;

  /** Restocking fee for an opened electronics item, as a share of the price. */
  static RESTOCK_PERCENT = 15;

  /** Where the money goes and who pays return postage, in words for the page and the general policy read. */
  static REFUND_NOTE = "Refunds go back to the original payment method, except opened electronics, which are refunded as store credit.";
  static POSTAGE_NOTE = "You pay return postage, unless the item is defective. Then we pay it.";

  /** Ask the shop's rules whether an item can go back.
   * :param category: A key of CATEGORIES.
   * :param days: Whole days since the item was delivered.
   * :param condition: One of CONDITIONS.
   * :return: {ok, eligible, outcome, reason, fee_percent, days_left, refund_to, postage_paid_by} or {ok:false, reason} on bad input.
   *   refund_to is original_payment, store_credit or null; postage_paid_by is shop, shopper or null. */
  static check(category, days, condition) {
    const cat = SiteData.CATEGORIES[category];
    if (!cat) return { ok: false, reason: `Unknown category "${category}". Use one of: ${Object.keys(SiteData.CATEGORIES).join(", ")}.` };
    if (!SiteData.CONDITIONS.includes(condition)) return { ok: false, reason: `Unknown condition "${condition}". Use one of: ${SiteData.CONDITIONS.join(", ")}.` };
    if (!Number.isInteger(days) || days < 0 || days > 3650) return { ok: false, reason: "days must be a whole number of days since delivery, 0 or more." };
    const out = (eligible, outcome, reason, fee = 0, left = null) => ({
      ok: true, category, eligible, outcome, reason, fee_percent: fee, days_left: left,
      refund_to: { full_refund: "original_payment", refund_with_fee: "store_credit" }[outcome] || null,
      postage_paid_by: !eligible ? null : condition === "defective" ? "shop" : "shopper",
    });
    if (category === "gift_cards") return out(false, "none", "Gift cards are never returnable.");
    if (condition === "defective") {
      const left = SiteData.DEFECT_WINDOW_DAYS - days;
      return left >= 0
        ? out(true, "full_refund", `Defective items are refunded in full within ${SiteData.DEFECT_WINDOW_DAYS} days of delivery.`, 0, left)
        : out(false, "none", `The ${SiteData.DEFECT_WINDOW_DAYS}-day defect window ended ${-left} day(s) ago.`, 0, 0);
    }
    if (category === "sale_items") return out(false, "none", "Sale items are final sale; only defective items are covered.");
    const left = cat.windowDays - days;
    if (left < 0) return out(false, "none", `The ${cat.windowDays}-day return window for ${cat.label.toLowerCase()} ended ${-left} day(s) ago.`, 0, 0);
    if (condition === "worn") {
      return category === "footwear" && days <= 7
        ? out(true, "exchange_only", "Footwear worn outdoors within 7 days can be exchanged, not refunded.", 0, 7 - days)
        : out(false, "none", "Worn items cannot be returned.", 0, left);
    }
    if (condition === "opened") {
      if (category === "electronics") return out(true, "refund_with_fee", `Opened electronics are refunded minus a ${SiteData.RESTOCK_PERCENT} percent restocking fee.`, SiteData.RESTOCK_PERCENT, left);
      if (category === "apparel" || category === "footwear") return out(false, "none", "Opened or used apparel and footwear cannot be returned.", 0, left);
    }
    return out(true, "full_refund", `Full refund within ${cat.windowDays} days of delivery.`, 0, left);
  }
}
