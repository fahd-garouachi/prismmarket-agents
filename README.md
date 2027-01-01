# PrismMarket · shopping checks for agents

Compare two supplier listings, spot a trade-in requirement behind a discount, or find a price drop. Works on structured French and English product data. Use one tool per job.

[Website](https://prismmarket.f-rbond.chatgpt.site/) · [CSV converter](https://prismmarket.f-rbond.chatgpt.site/csv/) · [Français](https://prismmarket.f-rbond.chatgpt.site/fr/integrations/) · [MCP configuration](./mcp.json)

| Task | Apify Actor | Free example input | n8n template |
| --- | --- | --- | --- |
| Compare model numbers, capacity, color and packs | [ProductMatch](https://apify.com/cozy_upgrade/prismmarket-productmatch) | [Product pairs](examples/productmatch.json) | [JSON](n8n/productmatch.json) |
| Check the conditions behind an advertised price | [DealTruth](https://apify.com/cozy_upgrade/prismmarket-dealtruth) | [Offer terms](examples/dealtruth.json) | [JSON](n8n/dealtruth.json) |
| Check price changes, stock and target prices | [PriceWatch](https://apify.com/cozy_upgrade/prismmarket-pricewatch) | [Price observations](examples/pricewatch.json) | [JSON](n8n/pricewatch.json) |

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

[Préparez vos lots](https://prismmarket.f-rbond.chatgpt.site/fr/csv/) gratuitement et vérifiez le tarif. L’acheteur choisit un seul outil, fournit ses propres accès et autorise le montant avant l’analyse. Les trois [modèles n8n](n8n/README.md) sont en mode démonstration par défaut. Les [instructions de paiement](payments/AGENTS.md) expliquent les conditions du prépaiement. Ne partagez jamais votre clé avec le vendeur.

