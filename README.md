# PrismMarket · shopping checks for agents

Use PrismMarket for product matching across store and supplier CSV files, Shopify variant checks and price comparison from Google Shopping exports. Spot trade-in requirements before comparing offers. For price monitoring, supply a target price. For price tracking, compare a new observation with a previous one. The tools work with structured French and English data.

[Website](https://prismmarket.f-rbond.chatgpt.site/) · [CSV converter](https://prismmarket.f-rbond.chatgpt.site/csv/) · [Français](https://prismmarket.f-rbond.chatgpt.site/fr/integrations/) · [MCP configuration](./mcp.json)

| Task | Apify Actor | Free example input | n8n template |
| --- | --- | --- | --- |
| Compare model numbers, capacity, color and packs | [ProductMatch](https://apify.com/cozy_upgrade/prismmarket-productmatch) | [Product pairs](examples/productmatch.json) | [JSON](n8n/productmatch.json) |
| Check the conditions behind an advertised price | [DealTruth](https://apify.com/cozy_upgrade/prismmarket-dealtruth) | [Offer terms](examples/dealtruth.json) | [JSON](n8n/dealtruth.json) |
| Check price changes, stock and target prices | [PriceWatch](https://apify.com/cozy_upgrade/prismmarket-pricewatch) | [Price observations](examples/pricewatch.json) | [JSON](n8n/pricewatch.json) |

## Agent Quick Start

[Free offline quote](START.md) · [Quick Check](https://prismmarket.f-rbond.chatgpt.site/catalog/#quick) · [Google Merchant Center](MERCHANT.md) · [Competitor Watch](WATCH.md) · [n8n Autopilot](AUTOPILOT.md) · [Download workflow](n8n/autopilot.json)

Run this command from the extracted kit with Node.js 22.12+. It estimates the first five fictional pairs without a token or network access. Add two catalog paths or one exported job for your own data. Keep runs offline until the buyer approves the exact data and cap. Five valid ProductMatch results cost at most USD 0.05.

```sh
node skills/prismmarket/scripts/start.mjs
```

[Guide en français](https://prismmarket.f-rbond.chatgpt.site/fr/start/) · [Suivre les changements de prix](https://prismmarket.f-rbond.chatgpt.site/fr/watch/). Les démonstrations restent gratuites. Réservez les analyses payantes aux données réelles autorisées.

## Catalog Autopilot for CSV and Shopify

[Try the free demo](https://prismmarket.f-rbond.chatgpt.site/catalog/) · [Catalog guide](CATALOG.md) · [Install in VS Code or Cursor](https://prismmarket.f-rbond.chatgpt.site/catalog/#connect)

From the [extracted kit](https://prismmarket.f-rbond.chatgpt.site/downloads/prismmarket-agents.zip), use Node.js 22.12+ to pair two catalogs offline. No token is required.

```sh
node skills/prismmarket/scripts/catalog.mjs examples/store.csv examples/supplier.csv --out private-preview-01
```

The examples produce 150 candidates. Review `pairs.csv` and `unmatched.csv` in the new folder before paying for any checks. The browser demo shows saved results for these fictional products. For your own files, include `title` and either `gtin` or both `brand` and `mpn`. Use `--same-sku` only if both catalogs share SKU codes.

For Shopify, follow the [setup guide](SHOPIFY.md) and import the [n8n workflow](n8n/shopify.json). Keep both HTTP nodes disabled for the free demo.

## Shopping Autopilot for Google Shopping

[Try the free local preview](https://prismmarket.f-rbond.chatgpt.site/shopping/) or [open the automation guide](SHOPPING.md). Import an existing JSON export, check the exact variant, remove conditional prices and compare in-stock offers within a delivered budget. Use [four fictional offers](examples/shopping.json) for a free offline quote. The optional Apify workflow needs a buyer-approved maximum of USD 0.03 per accepted offer. It never orders products or buys credits.

```sh
node skills/prismmarket/scripts/shopping.mjs examples/shopping.json --target "Prism P8 noir 128 Go neuf" --currency EUR --limit 450
```

[Essayer Shopping Autopilot en français](https://prismmarket.f-rbond.chatgpt.site/fr/shopping/).

## Free preview

Extract the [download](https://prismmarket.f-rbond.chatgpt.site/downloads/prismmarket-agents.zip) and use Node 22+ in the extracted folder. No dependency installation, API key or wallet is needed for either check.

```sh
node skills/prismmarket/scripts/run.mjs examples/productmatch.json
node payments/preflight.mjs --tool productmatch --rows 3 --budget-usd 0.03
```

The first command validates a file offline. The second checks public Apify price and permission metadata and the AGI payment directory. It makes no purchase. For an existing catalog, download the correct template in the [CSV converter](https://prismmarket.f-rbond.chatgpt.site/csv/), enter up to 1,000 rows and export your JSON. ProductMatch expects preselected pairs.

## Connect an agent

Review the [skill](skills/prismmarket/SKILL.md) and its scripts before installing them. Place the entire `skills/prismmarket` directory in your client's skills folder or use a compatible Agent Skills installer. The [machine-readable catalog](https://prismmarket.f-rbond.chatgpt.site/catalog.json) includes a sample input and expected output for each use case.

```sh
npx skills add https://prismmarket.f-rbond.chatgpt.site --skill prismmarket
```

For MCP, use the URL from [mcp.json](mcp.json) with Streamable HTTP and sign in with your own Apify account. To use n8n, download the corresponding JSON and [follow the import steps](n8n/README.md). Demo mode is free and uses fictional results.

## Paid runs with an explicit cap

A valid result costs **USD 0.01** via Apify, including warnings and review decisions. Error rows are excluded. A 150-pair file needs three runs capped at USD 0.50 each. No purchases of retail products are made. Check your own client and workflow hosting costs separately.

Use a buyer-controlled account or an existing [Apify AGI prepaid token](payments/AGENTS.md). Funding is separate, subject to a USD 1 minimum, 14-day expiration, no refund of unused credit, and possible payment fees. Keep the token in a secret manager as `APIFY_TOKEN`. Never commit it, paste it into chat or put it in a workflow JSON.

For a real analysis, obtain consent for the exact data and total first. Use the exact quoted amount, a fresh output directory and a file of authorized data. For example, 150 rows require `node skills/prismmarket/scripts/run.mjs catalog.json --execute --approve-usd 1.50 --out private-run-01`. The script rechecks the price before each batch and passes the per-run limit to Apify. It records run IDs, writes the results, and stops on an uncertain or incomplete run. Inspect Apify before considering another request. A second run can cost money again.

## En français

### Catalog Autopilot pour CSV et Shopify

[Essayer la démo gratuite](https://prismmarket.f-rbond.chatgpt.site/fr/catalog/) · [Guide du catalogue](CATALOG.md) · [Installer dans VS Code ou Cursor](https://prismmarket.f-rbond.chatgpt.site/catalog/#connect)

Depuis le [kit décompressé](https://prismmarket.f-rbond.chatgpt.site/downloads/prismmarket-agents.zip), utilisez Node.js 22.12 ou supérieur pour rapprocher les deux catalogues hors ligne, sans jeton.

```sh
node skills/prismmarket/scripts/catalog.mjs examples/store.csv examples/supplier.csv --out apercu-prive-01
```

Les exemples donnent 150 paires candidates. Examinez `pairs.csv` et `unmatched.csv` dans le nouveau dossier avant toute analyse payante. La démo en ligne affiche les résultats enregistrés pour ces produits fictifs. Dans vos CSV, renseignez `title` avec `gtin` ou avec `brand` et `mpn`. Ajoutez `--same-sku` seulement si les catalogues partagent les mêmes codes SKU.

Pour Shopify, suivez le [guide de configuration](SHOPIFY.md) et importez le [modèle n8n](n8n/shopify.json). Laissez les deux nœuds HTTP désactivés pour la démo gratuite.

### Autres analyses

[Préparez vos lots](https://prismmarket.f-rbond.chatgpt.site/fr/csv/) gratuitement et vérifiez le tarif. L’acheteur choisit un seul outil, fournit ses propres accès et autorise le montant avant l’analyse. Les [modèles n8n](n8n/README.md) sont en mode démonstration par défaut. Les [instructions de paiement](payments/AGENTS.md) expliquent les conditions du prépaiement. Ne partagez jamais votre clé avec le vendeur.

