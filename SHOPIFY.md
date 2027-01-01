# Shopify variant review for n8n · Contrôle des variantes Shopify

[Download the workflow / Télécharger le modèle](https://prismmarket.f-rbond.chatgpt.site/downloads/n8n/shopify.json)

## English

Match one Shopify selection against 1–50 supplier rows. Inspect possible conflicts before a catalog update. The template runs manually and never changes Shopify, orders a product or messages a customer. Use n8n with JavaScript Code nodes and [HTTP Request 4.4 support](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/).

### Try the local demo

1. In a new workflow, [import the JSON file](https://docs.n8n.io/workflows/export-import/). Keep both HTTP nodes disabled. Select **Execute workflow**.
2. Open **Review decisions**. Three fictional variants yield two pairs. The P9 barcode points to 128 GB and 256 GB models, so it needs review. The P8 is a candidate. The headset has no usable barcode. The initial result uses saved demo values and spends USD 0.
3. In **Store and supplier**, edit the fixed JSON. Supply only authorized catalog data. Keep barcodes as strings with leading zeroes. If the demo pairs change, the workflow gives an estimate instead of reusing unrelated sample results.

### Read your own shop

- Set `mode` to `"preview"` and `shop` to the verified handle before `.myshopify.com`, without a URL. Leave `approvedUsd` empty. Replace `supplier` with your rows. Use `title`, `barcode` and optional `sku`. Set `sameSku` to `true` only if both parties use an identical, case-sensitive SKU system.
- Select an [n8n Header Auth credential](https://docs.n8n.io/integrations/builtin/credentials/httprequest/) on **Read Shopify variants**. The header name is `X-Shopify-Access-Token`. Use an authorized [Shopify Admin API token](https://shopify.dev/docs/api/admin-graphql) limited to [read_products](https://shopify.dev/docs/api/admin-graphql/latest/objects/ProductVariant). Restrict the credential to the verified shop domain. Never put tokens in the workflow JSON.
- Enable **Read Shopify variants** alone. Execute and inspect `rows`, `skipped` and `batchCapUsd`. The [GraphQL query](https://shopify.dev/docs/api/admin-graphql/latest/queries/productVariants) reads at most 50 variants. If more are available, it stops. Narrow the optional `skuPrefix` to a literal prefix such as `P8-`, or use a full catalog export separately. The query pins version `2026-10`. Check [version support](https://shopify.dev/docs/api/usage/versioning) before reuse.
- Duplicate keys, conflicting barcodes and invalid GTINs stay out of the paid batch. Review unmatched products outside this selection before merging anything. The preview makes no Apify request. Separate Shopify and n8n costs may apply.

### Optional ProductMatch check

The buyer must approve sharing titles and valid GTINs with Apify and paying up to the exact cap. Shopify is read again at execution. If approval covers only an immutable file, use a frozen export instead. A changed pair count stops the paid request.

1. Check [the current Actor rate](https://apify.com/cozy_upgrade/prismmarket-productmatch). The standard price is USD 0.01 per valid result, including manual review. Errors have no result charge. Two pairs cap at USD 0.02 and 50 at USD 0.50.
2. Set `mode` to `"live"` and `approvedUsd` to the quoted string, for example `"0.02"`. On **Paid ProductMatch** choose a separate Bearer Auth credential for the buyer’s Apify account. Enable the node and run the complete workflow once. Afterward disable this node again, restore `"preview"` and clear `approvedUsd`.
3. Check `mode`, `rows` and `skipped`. Decisions list errors and uncertain pairs first. `candidate` still needs human review. `estimatedFeeUsd` is an estimate. Confirm charges in Apify Runs. After an interruption inspect existing runs before any retry. Repeating a run can cost money again.

## Français

Le modèle compare une sélection de variantes Shopify à 1–50 lignes fournisseur. Il démarre manuellement. Il ne modifie aucune fiche, ne commande rien et ne contacte personne. Utilisez n8n avec les nœuds JavaScript Code et HTTP Request 4.4.

### Démonstration gratuite

Importez `shopify.json` dans un workflow vide et laissez les deux nœuds HTTP désactivés. Cliquez sur **Execute workflow**. Dans **Review decisions**, le P9 demande une vérification car le même code-barres correspond à deux capacités. Le P8 est une correspondance possible. Le casque reste sans identifiant exploitable. Ces données fictives enregistrées ne déclenchent aucun frais Apify.

### Aperçu de votre boutique

1. Dans **Store and supplier**, remplacez les lignes de `supplier` par des produits que vous pouvez traiter. Gardez uniquement `title`, `barcode` et éventuellement `sku`. Conservez les codes-barres entre guillemets, y compris les zéros initiaux. Activez `sameSku` uniquement si vos codes SKU et ceux du fournisseur suivent exactement la même convention, majuscules comprises.
2. Indiquez `"preview"` dans `mode` et la partie précédant `.myshopify.com` dans `shop`. Vérifiez le domaine. Laissez `approvedUsd` vide. Dans **Read Shopify variants**, configurez un identifiant n8n **Header Auth** restreint au domaine de la boutique. Utilisez l’en-tête `X-Shopify-Access-Token` et un accès Shopify Admin limité à `read_products`. Ne mettez jamais de jeton dans le JSON.
3. Activez uniquement cette lecture Shopify. Le modèle s’arrête si plus de 50 variantes correspondent à la requête. Dans ce cas, précisez `skuPrefix`, par exemple `P8-`, ou utilisez un export complet séparé. Vérifiez la prise en charge de la version Shopify `2026-10`. Les services n8n et Shopify peuvent avoir leurs propres frais.
4. Examinez `rows`, `skipped` et `batchCapUsd`. Les doublons, les GTIN invalides et les codes contradictoires sont écartés. Les produits absents de cette sélection doivent être vérifiés avant toute fusion.

### Vérification payante facultative

Après accord de l’acheteur sur l’envoi des titres et GTIN valides à Apify et sur le plafond, contrôlez le tarif. Shopify est relu à chaque exécution. Si l’autorisation ne couvre qu’un fichier figé, utilisez plutôt cet export. Un changement du nombre de paires bloque l’envoi.

À 0,01 USD par résultat valide, y compris les cas à examiner, le plafond est de 0,02 USD pour deux paires et de 0,50 USD pour 50. Une erreur de ligne ne déclenche pas ce tarif. Renseignez `"live"` dans `mode` et le montant exact entre guillemets, par exemple `"0.02"`, dans `approvedUsd`. Utilisez un identifiant **Bearer Auth** Apify distinct, fourni par l’acheteur. Activez **Paid ProductMatch**, lancez une fois le workflow complet puis désactivez ce nœud. Revenez en mode `"preview"` et videz `approvedUsd`.

Vérifiez les lignes `review` et `fix_input` en priorité. Une ligne `candidate` demande encore une validation. Le champ `estimatedFeeUsd` est indicatif. Confirmez la facturation dans Apify Runs et contrôlez les exécutions en cours avant toute relance.
