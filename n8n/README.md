# PrismMarket for n8n · PrismMarket pour n8n

| Import one JSON file · Importez un fichier JSON | Sample output · Résultat de démonstration |
|---|---|
| [DealTruth](./dealtruth.json) | A €399 phone requires a trade-in. The second offer totals €433 delivered. · Le téléphone à 399 € exige une reprise. La seconde offre revient à 433 € livrée. |
| [PriceWatch](./pricewatch.json) | A 10% price drop is out of stock. The other supplier meets the $38 target. · Le produit en baisse de 10 % est indisponible. Le second fournisseur atteint le seuil de 38 $. |
| [ProductMatch](./productmatch.json) | One matching pair, then a 128 GB vs 256 GB mismatch. · Une paire concordante puis un conflit entre 128 Go et 256 Go. |

## English

1. In a new n8n workflow, choose **Import JSON** or **Import from File** and select one file. Use n8n with HTTP Request 4.4 support and JavaScript Code nodes. No extra nodes are needed.
2. Leave **Paid Apify run** disabled and select **Execute workflow**. **Review results** shows saved fictional rows with `mode = demo`. This sends nothing to Apify.
3. Replace **Batch input → JSON** in fixed mode with one [structured batch](https://prismmarket.f-rbond.chatgpt.site/csv/). Use 1–50 offers or preselected pairs. Keep PriceWatch history off. Run again with HTTP disabled. Custom input returns an estimate only.
4. For a live run, verify the Actor price. In **Paid Apify run**, select **Generic Credential Type → Bearer Auth**. Store your [Apify token](https://console.apify.com/settings/integrations) only in the n8n credential, without the Bearer prefix. Enable the HTTP node and execute manually once. Disable it again to return to preview.

The Apify cap per execution is **$0.01 × input rows**, up to **$0.50**. The two-row example caps at **$0.02**. At the standard rate, warnings and review decisions count as successful results. Failed rows do not trigger the result charge. Check any separate n8n fees. If the connection fails, inspect Apify Runs before starting another paid run.

For further automation, require `mode = live` and `result.ok = true` before using `route`. No workflow places an order, sends a notification or modifies a catalog. None runs on a schedule.

## Français

1. Dans un nouveau workflow n8n, ouvrez **Import JSON** ou **Import from File** et choisissez un fichier. Il faut une version compatible avec HTTP Request 4.4 et les nœuds Code JavaScript. Aucune extension à installer.
2. Laissez **Paid Apify run** désactivé et cliquez sur **Execute workflow**. **Review results** affiche deux résultats fictifs enregistrés avec `mode = demo`. Aucune donnée ne part vers Apify.
3. Dans **Batch input → JSON**, en mode fixe, remplacez l’exemple par un [lot préparé à partir du CSV](https://prismmarket.f-rbond.chatgpt.site/fr/csv/). Utilisez 1 à 50 offres ou paires déjà constituées. Laissez l’historique PriceWatch désactivé. Relancez sans activer HTTP pour obtenir une estimation sur vos données.
4. Pour une analyse réelle, vérifiez le tarif. Dans **Paid Apify run**, sélectionnez **Generic Credential Type → Bearer Auth**. Saisissez votre [jeton Apify](https://console.apify.com/settings/integrations) uniquement dans l’identifiant n8n, sans le préfixe Bearer. Activez le nœud HTTP et lancez une seule exécution manuelle. Désactivez-le ensuite pour revenir à l’aperçu.

Le plafond Apify par exécution est de **0,01 $ × nombre de lignes**, jusqu’à **0,50 $**. Pour les deux exemples du lot, il est de **0,02 $**. Au tarif standard, les avertissements et les cas à examiner sont facturés. Les lignes en erreur ne déclenchent pas de frais de résultat. Vérifiez séparément le coût de n8n. En cas de coupure, consultez vos exécutions Apify avant de relancer.

Avant toute action en aval, filtrez sur `mode = live` et `result.ok = true`, puis sur le champ `route`. Aucun achat, envoi de message, changement de catalogue ou lancement planifié.

## Documentation

[n8n import](https://docs.n8n.io/workflows/export-import/) · [Manual Trigger](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.manualworkflowtrigger/) · [HTTP Request](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/) · [Bearer Auth](https://docs.n8n.io/integrations/builtin/credentials/httprequest/) · [Apify API and run limits](https://docs.apify.com/api/v2/actor-run-sync-get-dataset-items-post)
