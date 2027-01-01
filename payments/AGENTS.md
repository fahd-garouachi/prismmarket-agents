# PrismMarket buyer guide

Use the free metadata check to estimate Apify charges before running any tool. It needs Node.js 22, no dependencies, no login and no wallet. It cannot authorize spending, sign a transaction, buy credit, create a token or run an Actor.

## Résumé français

Chaque résultat valide coûte 0,01 USD, y compris les résultats qui signalent un doute. Une ligne en erreur ne déclenche pas ce tarif. Un lot de 50 lignes coûte donc au plus 0,50 USD par outil au tarif vérifié. Le script [preflight.mjs](./preflight.mjs) consulte gratuitement les prix et les permissions publiques. Il ne lance aucune analyse payante.

Un acheteur disposant déjà de crédits Apify peut utiliser son propre compte. Sans compte, le prépaiement [Apify AGI](https://docs.apify.com/agents/payments) commence à 1 USD, expire après 14 jours et ne rembourse pas le crédit inutilisé. Trois tests d’une ligne coûtent au plus 0,03 USD au tarif annoncé. Le reste du crédit demeure chez Apify. Confirmer séparément le plafond des analyses, le montant du prépaiement et les frais éventuels. Seul un portefeuille de l’acheteur déjà autorisé pour cette opération peut régler la dépense.

## Choose the smallest useful request

| Tool | One billable result | Public input examples |
| --- | --- | --- |
| [DealTruth](https://apify.com/cozy_upgrade/prismmarket-dealtruth) | Check one offer for purchase conditions, delivery and budget | [Offer examples](https://prismmarket.f-rbond.chatgpt.site/dealtruth/) |
| [PriceWatch](https://apify.com/cozy_upgrade/prismmarket-pricewatch) | Compare one price observation with a prior price or target | [Price examples](https://prismmarket.f-rbond.chatgpt.site/pricewatch/) |
| [ProductMatch](https://apify.com/cozy_upgrade/prismmarket-productmatch) | Compare one pair of product listings | [Pair examples](https://prismmarket.f-rbond.chatgpt.site/productmatch/) |

Use 1–50 entries in `items` per Actor. A row with `ok: true` triggers one `valid-result` event at USD 0.01, including warnings, unknown findings and review decisions. A row with `ok: false` triggers no event. Repeated runs can incur new charges. Provide only public product URLs you may access or structured listings you may share. Exclude personal data and private links.

## Check prices for free

Run these examples from the folder containing [preflight.mjs](./preflight.mjs). The first checks one row for each of the three Actors. The second checks a single batch of 20 product pairs.

```sh
node preflight.mjs
node preflight.mjs --tool productmatch --rows 20 --budget-usd 0.20
```

- `--tool` accepts `dealtruth`, `pricewatch`, `productmatch` or `all` (default). `--rows` applies to each selected Actor and defaults to 1.
- `--budget-usd` optionally checks the total event budget across the selected runs. Use a decimal point and at most two decimals. A local estimate cannot enforce a limit on another application.
- The only requests are anonymous GETs to the [AGI protocol directory](https://agi.apify.com/protocols) and [public Actor metadata](https://docs.apify.com/api/v2/actor-get). The tool checks identities, publication, limited permissions, the flat tariff and the absence of additional event or platform usage charges. A missing search listing does not block [direct access](https://docs.apify.com/actors/publishing/listing).
- Read JSON on standard output. Exit 0 means the selected checks passed. Exit 1 means stop and review the error. A pricing change, unrecognized tariff structure or unavailable API needs review. `authorizedToSpend` is always false.
- `runs[].maxTotalChargeUsd` is the proposed cap for each run. `estimatedMaxRunChargesUsd` adds these caps. The tool quotes USD amounts as decimal strings. Refresh immediately before spending. A check does not reserve a price or guarantee success.

## Preview prepaid funding without paying

Skip this step if the buyer already has a usable Apify account or prepaid balance. The following example previews the AGI minimum for three one-row runs. No payment endpoint is contacted.

```sh
node preflight.mjs --tool all --rows 1 --budget-usd 0.03 --protocol x402 --prepaid-usd 1.00
```

The JSON field `fundingPreview.challengeTemplate` describes a potential payment challenge. The approved **run budget** and the **wallet purchase** are separate limits. In this example, a USD 1.00 credit purchase leaves USD 0.97 after three USD 0.01 results. The purchase and the three event charges draw on the same credit. Taxes and wallet or network fees can increase the buyer’s cash outlay. AGI prepaid credit expires after 14 days and any unused balance is non-refundable.

Only a buyer-controlled wallet with prior authorization for the exact provider, payment method, network, amount and fee ceiling may proceed. The flags and the returned template are estimates. Check all terms against [Apify AGI’s current instructions](https://agi.apify.com/AGENTS.md) and its [OpenAPI document](https://agi.apify.com/openapi.json). If the quote exceeds authorization, the buyer has no matching wallet policy, or a previous payment is unresolved, stop. Never initiate another payment to resolve an ambiguous response.

| Prepaid protocol | Supported buyer method |
| --- | --- |
| [x402](https://docs.apify.com/integrations/x402) | One-time stablecoin payment on Base or Solana |
| [MPP](https://docs.apify.com/integrations/mpp) | Stablecoins on Tempo or Solana |
| [Skyfire](https://docs.apify.com/integrations/skyfire) | A funded buyer wallet with a one-time PAY token |

Protocol discovery indicates availability at Apify. Eligibility and supported assets depend on the buyer’s wallet. This preview covers prepaid wallet funding only. Apify also documents a separate x402 payment channel on Base for individual runs. Its deposit requirements and one-time result pickup differ from prepaid credit. This tool does not quote or use that route.

## Hand off to an authorized client

1. Use the buyer’s own Apify authorization. An eligible [prepaid token](https://docs.apify.com/agents/payments) can authenticate to the Apify API or [Apify MCP](https://docs.apify.com/mcp). Keep tokens in the buyer’s secure credential store. Never share them with PrismMarket, paste them in chat, add them to a URL or include them in Actor input.
2. Compare the selected Actor ID and the actual row count with the estimate. Enforce each approved cap via the [Run Actor API](https://docs.apify.com/api/v2/actors-runs-post) query parameter `maxTotalChargeUsd`. With MCP `call-actor`, use `callOptions.maxTotalChargeUsd`. If a client cannot enforce the limit, use a compatible client. Do not retry an uncertain run or enable repeat runs without a separate budget.
3. Keep the run ID. Check the existing run status and read its default dataset on success. Inspect `ok` and `status` for each returned index. Missing rows may indicate an exhausted cap or a failed run. A PriceWatch observation is a single comparison. Supply previous values explicitly when carrying history across different buyer accounts.

Apify describes agent payments as experimental. A successful preflight establishes neither payment nor a completed sale.
