import { RULES } from "./js/shop.js";

const REFUND = { original_payment: "the original payment method", store_credit: "store credit" };
const PAYS = { shop: "us", shopper: "you" };

/** Draws the policy table and the quick checker from the shop's policy. */
export class App {
  static row(cells) {
    const tr = document.createElement("tr");
    for (const text of cells) {
      const td = document.createElement("td");
      td.textContent = text;
      tr.append(td);
    }
    return tr;
  }

  static init() {
    const { categories, defects, refund_to, postage_paid_by } = RULES.policy;
    const window = (c) => (c.never_returnable ? "never" : c.window_days ? `${c.window_days} days` : "final sale");
    document.querySelector("#policy-rows").append(...Object.values(categories).map((c) => App.row([c.label, window(c), c.note || ""])));
    document.querySelector("#terms").textContent = `Unless a line above or the checker says otherwise, refunds go to ${REFUND[refund_to]} and return postage is paid by ${PAYS[postage_paid_by]}. Defective items are refunded in full for ${defects.window_days} days after ${RULES.since}, with postage paid by ${PAYS[defects.postage_paid_by || postage_paid_by]}.`;
    const form = document.querySelector("#check-form");
    form.elements.category.append(...Object.entries(categories).map(([id, c]) => new Option(c.label, id)));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const r = RULES.check(form.elements.category.value, Number(form.elements.days.value), form.elements.condition.value);
      document.querySelector("#check-result").textContent = r.ok ? App.sentence(r) : r.reason;
    });
  }

  static sentence(r) {
    return [`${r.eligible ? "Eligible" : "Not eligible"}: ${r.reason}`,
      r.fee_percent ? `Fee ${r.fee_percent} percent.` : "", r.refund_to ? `Refund to ${REFUND[r.refund_to]}.` : "",
      r.postage_paid_by ? `Return postage paid by ${PAYS[r.postage_paid_by]}.` : ""].filter(Boolean).join(" ");
  }
}
if (typeof document !== "undefined") App.init();
