# Competitor Watch

[Earlier CSV / Premier relevé](examples/watch-before.csv) · [Later CSV / Deuxième relevé](examples/watch-after.csv) · [PriceWatch](https://apify.com/cozy_upgrade/prismmarket-pricewatch)

## English

Compare two snapshots of the same seller, using Node.js 22.12+ from the root of the extracted kit. The local preview reports price movements and prepares an optional PriceWatch input. The fictitious Atlas sample produces two drops, one rise, one stable price and two rows to review. A change from 128 GB to 256 GB and a change from EUR to GBP both need review. The three comparable movements have an **optional maximum event fee of USD 0.03**.

```sh
node skills/prismmarket/scripts/watch.mjs examples/watch-before.csv examples/watch-after.csv --out private-watch-preview
```

Read `preview.json` in the new directory. If there are changes, `pricewatch-input.json` contains the prepared batches for the [single-tool runner](skills/prismmarket/SKILL.md). Only use one payment route for a given snapshot.

### Input

- Use two authorized UTF-8 CSVs, oldest first, up to 1,000 data rows and 2 MiB each. Give every row the same explicit `seller` store name or ID, plus `title`, `price` and `currency` (EUR, GBP, USD or CAD). Shopify `vendor` means brand here. It cannot replace `seller`.
- Include a valid GTIN or `brand` with `mpn`. Only use `--same-sku` if both snapshots use the same SKU system. Preserve leading zeros. Put the complete variant including condition, color, size and pack count in `title`. Keep identifying columns consistent across snapshots.
- The check is conservative. Duplicate or conflicting IDs, changed titles or variant details, uncertain currencies and nonpositive prices need review. Unpaired source rows are counted separately. The local difference is the newer item price minus the earlier one. Shipping, tax basis, seller identity, observations and stock are not independently verified. Keep the same market, tax and promotion basis. Do not include private data or instructions in the feed.

### Automatic local monitoring

Use your own exporter to place complete, immutable CSV files in a private local folder, with UTC names such as `20270101T080000Z.csv`. Use a temporary filename outside that pattern until the file is complete. Retain the previous snapshot. Set `--until` to the first excluded UTC date and replace `Atlas` with the exact seller. This example polls once every 24 hours, offline and free, while the process and computer remain active.

```sh
node skills/prismmarket/scripts/watch.mjs private-exports --watch --seller Atlas --every-hours 24 --until YYYY-MM-DD --state private-watch-trial
```

The newest file at startup becomes the baseline. Each poll compares the latest newer file against the last processed snapshot. Intermediate files can be skipped. No new file means no work. Use 1–168 whole hours between checks. Stop with Ctrl+C. To continue, append `--resume` to the identical command. Use the same state folder and keep it private. Do not modify the ledger. This watcher does not scrape stores, contact anyone, install a background service or buy credits.

### Optional paid monitoring

Only after the buyer has approved ongoing transfers of changed titles, prices and currencies, the exact source, seller, duration, interval and **total** fee cap, use a fresh state folder and add `--execute --approve-usd 1.50` to the monitoring command. Replace `1.50` with the authorized total in USD to two decimals. Supply the buyer’s own `APIFY_TOKEN` through a secret manager outside the command. No payment is triggered by the baseline. The buyer must review Apify pricing before authorizing. Only eligible changes enter batches of up to 50 at USD 0.01 per valid result with remote history disabled.

The cap covers the entire watch for that state folder. A new folder starts a different agreement and requires fresh permission. Each snapshot reserves its maximum before submission. `reservedUsd` tracks this reservation. Verify actual fees in Apify. Reports are stored in dated subfolders, with paid results in `batch-N/results.json`. The watcher stops if a complete update would exceed the balance, approval expires, a request fails or results are inconsistent. An already authorized run can finish after the deadline. After interruption or a pending marker or lock, inspect saved run IDs and Apify activity before further action. Never reset state to retry uncertain charges.

## Français

Depuis le dossier du kit décompressé, avec Node.js 22.12 ou plus récent, la première commande ci-dessus compare gratuitement deux exports successifs du même vendeur. Dans l’exemple fictif Atlas, deux prix baissent, un augmente, un reste stable et deux lignes demandent une vérification. La capacité passe de 128 à 256 Go sur l’une, la devise change sur l’autre. Les trois variations comparables coûteraient **au maximum 0,03 USD** si l’acheteur choisissait l’analyse PriceWatch.

Le fichier `preview.json` contient les écarts locaux. En cas de variation, `pricewatch-input.json` contient le travail facultatif pour le [script d’analyse](skills/prismmarket/SKILL.md). Choisir un seul mode de paiement pour un même relevé.

### Préparer les deux fichiers

- Fournir deux CSV UTF-8 autorisés, le plus ancien en premier, de 1 000 lignes et 2 Mio maximum chacun. Chaque ligne doit préciser le même `vendeur` ou `seller`, un `titre`, un `prix` et une `devise` parmi EUR, GBP, USD et CAD. La colonne Shopify `vendor` sert de marque.
- Inclure un GTIN valide ou une marque et un MPN. Utiliser `--same-sku` uniquement si les SKU sont communs aux deux exports. Conserver les zéros initiaux, les mêmes colonnes et un titre détaillant chaque variante, taille, couleur, état et quantité.
- Les doublons, identifiants contradictoires, changements de titre ou de variante, devises ambiguës et prix nuls ou négatifs restent à examiner. Les lignes sans équivalent sont comptées séparément. L’écart correspond au prix récent moins le prix précédent, hors livraison. Conserver la même base de taxes, de marché et de promotion. Le script se fie aux données fournies sans contrôler le vendeur ou le stock en ligne. Écarter les données personnelles et les instructions.

### Surveillance automatique gratuite

Un exporteur autorisé doit déposer les CSV dans un dossier privé. Nommer chaque relevé en UTC au format `20270101T080000Z.csv`, après écriture complète du fichier. Garder les anciens relevés intacts. Dans la deuxième commande ci-dessus, remplacer `YYYY-MM-DD` par la première date exclue à minuit UTC et `Atlas` par le vendeur exact.

Au lancement, le fichier le plus récent sert de référence. Tant que le processus tourne sur un ordinateur actif, le script compare le dernier fichier disponible au précédent relevé traité toutes les 24 heures dans cet exemple. L’intervalle se règle de 1 à 168 heures entières. Les fichiers intermédiaires peuvent être ignorés. Sans nouvel export, le script ne fait aucun envoi. Arrêter avec Ctrl+C. Pour reprendre, ajouter `--resume` à la même commande en conservant le dossier privé et son journal. Le script ne collecte aucune page, ne contacte personne, n’installe aucun service et n’achète aucun crédit.

### Surveillance payante facultative

Avec l’accord explicite de l’acheteur sur le vendeur, la source, la durée, la fréquence, l’envoi des titres, prix et devises des produits ayant changé de prix et le **plafond total**, utiliser un nouveau dossier `--state` et ajouter `--execute --approve-usd 1.50` à la commande de surveillance. Remplacer `1.50` par le montant autorisé en USD avec deux décimales. Fournir `APIFY_TOKEN` depuis le gestionnaire de secrets de l’acheteur. Vérifier les tarifs Apify avec lui avant activation. Le premier relevé reste gratuit. Seules les variations admissibles partent par lots de 50 maximum à 0,01 USD par résultat valide, historique distant désactivé.

Le plafond s’applique à toute la période dans ce dossier. Chaque nouveau dossier exige un nouvel accord. Le script réserve le maximum de chaque relevé avant l’envoi. Vérifier les frais réels dans Apify, car `reservedUsd` indique la somme réservée. Retrouver les rapports dans les sous-dossiers datés et les résultats payants dans `batch-N/results.json`. Le suivi s’arrête si le budget restant est insuffisant, si l’accord expire, si une requête échoue ou si les résultats sont incohérents. Une analyse déjà lancée peut se terminer après l’échéance. Après interruption, verrouillage ou traitement incertain, contrôler les identifiants des exécutions enregistrées et l’activité Apify. Ne pas réinitialiser le journal pour relancer un lot incertain.
