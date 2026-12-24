# return-policy-kit

Write your shop's return policy in one file. Get a returns agent that any open agentic website can ask, in the shopper's own browser, without learning who is asking.

**Live, both built by this kit from the files in `examples/`:** [Northgate Outfitters](https://northgate-returns.a-ryan-1.workers.dev) and [Alder & Pine](https://alder-pine-returns.a-ryan-1.workers.dev). Both shops are invented. [Refund Desk](https://refund-desk.a-ryan-1.workers.dev) is a site that asks both.

![The returns page the kit builds for Alder & Pine: the policy table and one checked item](docs/alder-pine.png)

## Publish your shop's returns agent

You need Node 22 or newer.

1. `npm install`
2. Copy `examples/alder-pine.yml` and change it to your rules.
3. `node bin/cli.mjs check my-shop.yml` reads it and names every mistake.
4. `node bin/cli.mjs build my-shop.yml` writes a complete site to `dist/<id>`.
5. Put that folder on any https host that can send the headers in `_headers`. On Cloudflare: `cd dist/<id> && npx wrangler deploy`.

To see one answer: `node bin/cli.mjs ask my-shop.yml furniture 14 opened`.

## The policy file

```yaml
id: alder-pine
shop: Alder & Pine
window_starts: delivery        # delivery or order
refund_to: original_payment    # original_payment or store_credit
postage_paid_by: shop          # shop or shopper
defects: { window_days: 90 }
categories:
  furniture:
    label: Furniture
    window_days: 14
    conditions:
      opened: { outcome: refund_with_fee, fee_percent: 20, postage_paid_by: shopper }
examples:                      # answers you expect; the build stops if the policy gives others
  - { category: furniture, days: 14, condition: opened, expect: { fee_percent: 20, days_left: 0 } }
```

- `window_days: 0` means final sale: only defective items go back. `never_returnable: true` covers those too.
- An outcome is `full_refund`, `refund_with_fee`, `exchange_only` or `none`. `within_days` limits a rule to the first days, as for worn footwear in `examples/northgate.yml`; `days_left` then counts to the end of those days.
- A rule in a category beats the shop-wide `conditions`, which beat the shop-wide `refund_to` and `postage_paid_by`.

## What it builds

| Part | What it does |
|---|---|
| Two agents | one talks to the visitor, one applies the rules through a tool |
| `check_return`, a shared read | code decides the outcome, fee, days left, refund type and postage; the AI model only words the answer |
| Returns page | the policy table, a checker that needs no AI, and the shop's own assistant |
| Your examples as tests | `node --test "tests/*.test.mjs"` inside the built folder |

The policy text goes into the agents' instructions, so quotes, braces, tags and line breaks in it are refused.

## Limits

- Conditions are fixed: unused, opened, worn, defective.
- One policy per shop: no per-country rules, sale dates or loyalty tiers.
- It answers questions. It does not start a return or issue a refund.
- An AI model can still word an answer badly. A site that asks should check figures against `check_return`, as Refund Desk does.

## Tests

`npm test`. One test compares the Northgate policy file with the same shop written by hand, over 3,570 combinations of item, day and condition.

`vendor/agentify-website/` is the official browser runtime and build script from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), Apache-2.0, unchanged (`vendor/UPSTREAM-LICENSE-Apache-2.0.txt`).

Last updated: 2026-12-24
