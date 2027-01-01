# PrismMarket Autopilot for n8n

[Download the workflow / Télécharger le modèle](https://prismmarket.f-rbond.chatgpt.site/downloads/n8n/autopilot.json) · [Shopping Autopilot](https://prismmarket.f-rbond.chatgpt.site/shopping/) · [Version française](https://prismmarket.f-rbond.chatgpt.site/fr/shopping/)

## English

Compare 1–50 offers for **one target product**. ProductMatch checks the variant. DealTruth checks conditions and delivered prices only for matches. PriceWatch compares item prices only for offers with confirmed stock, explicit terms, known shipping and a delivered total within budget. Unknowns require review. The workflow never orders products, updates a store or contacts anyone.

### Start offline

1. Import `autopilot.json` into a new n8n workflow. Keep **Claim one approval** and the three **Paid** nodes disabled. Execute **Try offline** and inspect **Return report**. The saved four-offer demo retains Mira at EUR 433 delivered and shows a EUR 40 item-price drop. It submits zero checks.
2. Export `shopping-job.json` from Shopping Autopilot. In **Demo or preview**, set `mode` to `preview` and replace the entire `job` object with the exported JSON. Execute again for a free local quote. Another [n8n workflow](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.executeworkflowtrigger/) can also send one item with these same fields after each new export. Use **Execute Sub-workflow** once for all items with one input item, and wait for completion.
3. For an eligible offer, provide `terms`, `availability` and `shipping`. Set zero only for confirmed free delivery. Only supply `previousPrice` for the same store, variant and currency. Prices must be numbers with up to two decimals. The job includes a single currency (EUR, GBP, USD or CAD). Exclude links, personal information, credentials and duplicates. Use one job per target. Larger exports need separate quotes.

### Enable a paid run only with buyer approval

Use a private n8n project with Code, HTTP Request 4.4 and Data Table 1.1 support. Limit callers to your trusted parent workflow. Keep execution logs private. External n8n costs may apply.

- Review the data and Apify rates. At USD 0.01 per valid check, including warnings and reviews, `maxUsd` is USD 0.03 per offer, at most USD 1.50 for 50. The four demo offers have a maximum of USD 0.12. A live run with the same decisions would use 4 + 3 + 1 checks, estimated USD 0.08. Empty stages cost nothing. Confirm actual charges in Apify.
- In the same project create a private [Data Table](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.datatable/) named `PrismApprovals`. Keep its automatic numeric `id`. Add the five **String** columns below. Restrict writes to the buyer or a trusted approval process.
- Confirm **Claim one approval** matches **all** conditions on `id` and `state`. It updates only `state` and `claimedBy`. Configure the buyer’s restricted Apify Bearer Auth credential on all three paid nodes. Restrict it to `api.apify.com`. Never put tokens in JSON. Enable these four nodes, save and publish the sub-workflow in the private project.
- Obtain consent for this exact job and cap. Enter one new row. Only after approval, let a trusted production parent send one item such as `{"mode":"live","approvalId":17}` with the actual numeric row ID. Feed no raw merchant data into a live request. The workflow reads the approved job from the table. Use a single serial caller and one unique row per export. Disable retries in the parent and child.

| String column | Value / Valeur |
| --- | --- |
| `jobJson` | Exact `jobJson` string from preview / Texte exact du devis |
| `capUsd` | Exact `maxUsd` as text, e.g. `0.12` / Plafond exact avec point et deux décimales |
| `expiresUtc` | Future UTC timestamp in `YYYY-MM-DDTHH:mm:ssZ` / Échéance future en UTC |
| `claimedBy` | Leave empty / Laisser vide |
| `state` | Set `approved` last, after consent / Inscrire `approved` en dernier après accord |

The claim changes `approved` to `claimed` **before** the first paid request. Reusing the same row in a fresh execution is rejected. The workflow checks the execution ID, cap, expiry, response order and completeness. Expiry stops new calls only. A timeout may leave a billable run in progress. Never retry from a failed node, edit or recycle a ticket, use parallel callers or pin data in live mode. Inspect Apify Runs and reconcile any partial charges before considering another approval. Two separately approved rows can bill twice. There is no unlimited recurring permission.

## Français

Comparez 1 à 50 offres pour **un seul produit cible**. ProductMatch vérifie les variantes. DealTruth contrôle les conditions des offres correspondantes. PriceWatch ne reçoit que les offres en stock avec conditions explicites, frais de port connus et prix livré dans le budget. Le rapport sépare les offres retenues, exclues et à revoir. Aucune commande, modification de boutique ou prise de contact.

### Essai gratuit

1. Importez `autopilot.json` dans un workflow n8n vide. Laissez **Claim one approval** et les trois nœuds **Paid** désactivés. Exécutez **Try offline** puis ouvrez **Return report**. La démo enregistrée retient Mira à 433 € livrée, avec une baisse de 40 € hors port. Aucun appel Apify.
2. Exportez `shopping-job.json` depuis Shopping Autopilot. Dans **Demo or preview**, passez `mode` à `preview` et remplacez l’objet `job` complet par le JSON exporté. Relancez pour obtenir le devis local. Pour automatiser les devis, un workflow parent peut envoyer ces mêmes champs à chaque nouvel export via **Execute Sub-workflow**. Envoyez un seul élément par exécution, en mode **Run once with all items** avec attente de la réponse.
3. Précisez `terms`, `availability` et `shipping`. Indiquez zéro uniquement pour une livraison gratuite confirmée. Utilisez `previousPrice` pour la même boutique, variante et devise. Les montants sont numériques avec deux décimales au plus. Une seule devise par export parmi EUR, GBP, USD et CAD. Retirez les liens, données personnelles, secrets et doublons. Séparez les exports trop grands et les différentes cibles.

### Exécution payante facultative sur le compte de l’acheteur

Utilisez un projet n8n privé compatible Code, HTTP Request 4.4 et Data Table 1.1. Limitez les appels au workflow parent de confiance et protégez les journaux. n8n peut avoir ses propres frais.

- Vérifiez les données et le tarif Apify. À 0,01 USD par contrôle valide, avertissements inclus, chaque offre coûte au maximum 0,03 USD, soit jusqu’à 1,50 USD pour 50 offres. Les quatre offres fictives représentent un plafond de 0,12 USD. À décisions identiques, les huit contrôles valides coûteraient 0,08 USD. Vérifiez le montant réel sur Apify.
- Dans le projet, créez la table privée `PrismApprovals` avec ses cinq colonnes de type **String** indiquées plus haut et l’identifiant numérique automatique `id`. Seuls l’acheteur ou son système d’approbation autorisé doivent pouvoir y écrire.
- Dans **Claim one approval**, vérifiez que les critères `id` et `state` doivent tous deux correspondre et que seules les colonnes `state` et `claimedBy` sont mises à jour. Configurez sur les trois nœuds payants l’identifiant Apify **Bearer Auth** de l’acheteur, restreint à `api.apify.com`. Aucun jeton dans le JSON. Activez les quatre nœuds, enregistrez puis publiez le sous-workflow dans ce projet privé.
- Après accord sur le contenu et le plafond exact, ajoutez une seule ligne par export. Un parent de confiance en production transmet alors un seul objet, par exemple `{"mode":"live","approvalId":17}` en remplaçant 17 par le numéro de ligne. Les données proviennent de la ligne approuvée. Utilisez un seul appelant en série. Désactivez toute relance automatique.

La réservation passe l’état à `claimed` avant le premier appel. Une nouvelle exécution avec la même ligne est refusée. L’expiration empêche les nouveaux appels. Une analyse en cours peut encore être facturée après une erreur ou une expiration. Ne relancez jamais un nœud en échec. Aucun appel parallèle, recyclage de ligne ou épinglage de données en mode réel. Vérifiez d’abord les exécutions et débits Apify. Deux lignes approuvées séparément peuvent entraîner deux facturations. Chaque export a son propre plafond et sa propre échéance.

