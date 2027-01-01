# Catalog Autopilot

[Open Catalog Autopilot](https://prismmarket.f-rbond.chatgpt.site/catalog/) · [Ouvrir en français](https://prismmarket.f-rbond.chatgpt.site/fr/catalog/)

## English

Try the free browser demo. It shows saved results for **150 fictional pairs** with 120 matches, 15 different variants and 15 requiring review. Your own CSV preview only identifies candidates. It sends nothing to Apify.

Use UTF-8 CSV files up to 1,000 data rows and 2 MiB each. Include `title` and either `gtin` or both `brand` and `mpn`. Keep codes as text to preserve leading zeros. Enable `--same-sku` only if both catalogs share the same SKU system. Optional `price` and `currency` stay local. Use `--currency EUR` only if every missing currency is EUR.

### Choose one route

Extract the [kit](https://prismmarket.f-rbond.chatgpt.site/downloads/prismmarket-agents.zip) and run commands from its root with Node.js 22.12+. Both previews are free, offline and require no token.

**A. Two CSV files and a complete report.** Try the supplied examples, then substitute your own paths. Use a new private folder each time.

```sh
node skills/prismmarket/scripts/catalog.mjs examples/store.csv examples/supplier.csv --out private-preview-01
```

Check `pairs.csv` for candidates and `unmatched.csv` for missing, duplicate or conflicting identifiers. The folder includes `report.json` and `productmatch-input.json`. After a paid check, `store_minus_supplier` is available only for a `match` with two known prices in the same currency. This gap excludes other costs.

**B. Browser export and raw results.** Save the exported `productmatch-input.json` in the kit root and check it locally.

```sh
node skills/prismmarket/scripts/run.mjs productmatch-input.json
```

After a paid check, read `results.json` by batch and index. This route has no local prices or merged CSV.

### Optional paid check

Stop if no pairs qualify. Review the titles, GTINs and MPNs that will go to Apify. Obtain the buyer’s consent for the data and exact `maxUsd`. Valid results cost USD 0.01 each, including `different` and `review`. For 150 pairs the maximum is USD 1.50 across three batches of 50. Check actual charges in Apify.

Set the buyer’s `APIFY_TOKEN` through a secret manager. **Run only your chosen route once** with the same authorized inputs. Replace any previous `--out` option with the following flags, using the exact quoted amount with two decimals.

```text
--execute --approve-usd 1.50 --out private-live-01
```

If interrupted, check saved run IDs and Apify Runs before retrying. Review exceptions before changing a catalog. Neither route writes to your store or supplier.

[Shopify](SHOPIFY.md) · [n8n workflow](n8n/shopify.json)

## Français

[Essayer la démo gratuite](https://prismmarket.f-rbond.chatgpt.site/fr/catalog/). Elle affiche les résultats enregistrés pour **150 paires fictives**, dont 120 concordances, 15 variantes différentes et 15 cas à vérifier. L’aperçu de vos propres fichiers repère les paires candidates sans envoi à Apify.

Préparez deux CSV UTF-8 de 1 000 lignes de données et 2 Mio maximum chacun. Indiquez `title` avec `gtin` ou avec `brand` et `mpn`. Gardez les codes au format texte pour conserver les zéros initiaux. Activez `--same-sku` uniquement si les deux catalogues utilisent les mêmes références SKU. Les champs facultatifs `price` et `currency` restent locaux. Utilisez `--currency EUR` uniquement si toutes les devises manquantes sont en euros.

### Choisir un seul parcours

Décompressez le [kit](https://prismmarket.f-rbond.chatgpt.site/downloads/prismmarket-agents.zip) et lancez les commandes depuis sa racine avec Node.js 22.12 ou supérieur. Les deux aperçus fonctionnent gratuitement hors ligne, sans jeton.

**A. Deux CSV avec rapport complet.** Testez les exemples puis remplacez les chemins par ceux de vos fichiers. Choisissez un nouveau dossier privé à chaque fois.

```sh
node skills/prismmarket/scripts/catalog.mjs examples/store.csv examples/supplier.csv --out private-preview-01
```

Consultez les candidats dans `pairs.csv` et les identifiants absents, dupliqués ou contradictoires dans `unmatched.csv`. Le dossier contient aussi `report.json` et `productmatch-input.json`. Après analyse payante, `store_minus_supplier` indique le prix boutique moins le prix fournisseur uniquement pour un résultat `match` avec deux prix connus dans la même devise. Cet écart exclut les autres coûts.

**B. Export du navigateur avec résultats bruts.** Enregistrez `productmatch-input.json` à la racine du kit et vérifiez le devis hors ligne.

```sh
node skills/prismmarket/scripts/run.mjs productmatch-input.json
```

Après analyse payante, consultez `results.json` par lot et par index. Ce parcours ne fournit ni prix locaux ni CSV fusionné.

### Analyse payante facultative

Arrêtez-vous si aucune paire ne convient. Vérifiez les titres, GTIN et codes fabricant envoyés à Apify. Obtenez l’accord de l’acheteur sur ces données et sur le plafond exact `maxUsd`. Chaque résultat valide coûte 0,01 USD, y compris `different` et `review`. Pour 150 paires, le plafond est de 1,50 USD en trois lots de 50. Vérifiez la facturation réelle sur Apify.

Définissez `APIFY_TOKEN` avec le jeton de l’acheteur via un gestionnaire de secrets. **Relancez une seule fois le parcours choisi** avec les mêmes données autorisées. Remplacez toute option `--out` précédente par les options ci-dessous en indiquant le montant exact du devis avec deux décimales.

```text
--execute --approve-usd 1.50 --out private-live-01
```

En cas d’interruption, vérifiez les identifiants enregistrés et les exécutions dans Apify avant toute nouvelle tentative. Examinez les exceptions avant de modifier le catalogue. Les deux parcours laissent la boutique et les données du fournisseur intactes.

[Shopify](SHOPIFY.md) · [Modèle n8n](n8n/shopify.json)
