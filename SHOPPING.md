# Shopping Autopilot

[English preview](https://prismmarket.f-rbond.chatgpt.site/shopping/) · [Aperçu français](https://prismmarket.f-rbond.chatgpt.site/fr/shopping/) · [Four sample offers / Quatre offres fictives](examples/shopping.json)

## English

Use Node.js 22.12+ from the extracted kit folder. Both commands below return an **offline quote**. The first uses the bundled sample. The second uses a job downloaded from the preview and saved as `shopping-job.json`.

```sh
node skills/prismmarket/scripts/shopping.mjs examples/shopping.json --currency EUR --target "Prism P8 noir 128 Go neuf" --limit 450
node skills/prismmarket/scripts/shopping.mjs shopping-job.json
```

For an existing [Google Shopping export from damilo](https://apify.com/damilo/google-shopping-apify), download the dataset as a JSON array and replace the sample path, model, currency and delivered-price limit. Use up to 1,000 offers and 2 MiB. Confirm the currency from the search market, especially for text prices like `$24.99`. A bare dollar sign can mean USD or CAD. Inspect `skipped` for invalid rows and duplicates.

ProductMatch checks the variant. Only matches go to DealTruth. PriceWatch compares the item price against a target or a verified `previousPrice` from the same seller, variant and currency. It only receives offers within the delivered budget with clear terms, confirmed stock and known shipping. Add verified `shipping`, `availability` and `terms` when missing. Missing stock or delivery costs require review. Use zero only for confirmed free delivery.

**Optional paid analysis.** Get the buyer’s consent to the data transfer and exact `maxUsd` first. Use the buyer’s `APIFY_TOKEN` from a secret manager. For a job quoted at USD 0.12, append `--execute --approve-usd 0.12 --out private-run-01` to its quote command. Each valid check costs USD 0.01, including warnings. Four offers allow at most twelve checks. The fictional example keeps one offer at EUR 433 delivered after eight checks, an estimated USD 0.08. Read `private-run-01/report.json` and confirm charges in Apify. After an interruption inspect Apify Runs before retrying. No product or credit purchase occurs.

## Français

Depuis le dossier extrait, utilise Node.js 22.12 ou plus récent. La première commande ci-dessus estime le coût de quatre offres fictives. La seconde lit le fichier de l’aperçu enregistré sous `shopping-job.json`. **Les deux fonctionnent hors ligne.**

Pour un export [Google Shopping de damilo](https://apify.com/damilo/google-shopping-apify), télécharge le tableau JSON existant et adapte le chemin, le modèle, la devise et le plafond de prix livré. Limites de 1 000 offres et 2 Mio. Confirme la devise du marché, car un prix texte comme `$24.99` peut être en USD ou en CAD. Vérifie les lignes écartées dans `skipped`.

ProductMatch filtre les variantes. DealTruth contrôle les conditions des offres correspondantes. PriceWatch ne reçoit que les offres en stock, sans réserve, dont le total livré respecte le budget. Complète `terms`, `availability` et `shipping` à partir de données vérifiées. Sans stock confirmé ou frais de port connus, une vérification reste nécessaire. Saisis zéro uniquement si la livraison est gratuite. Pour mesurer une baisse hors port, fournis un `previousPrice` comparable pour le même vendeur, la même variante et la même devise.

**Analyse payante facultative.** L’acheteur autorise les données et le plafond exact `maxUsd`, puis fournit son jeton `APIFY_TOKEN` via un gestionnaire de secrets. Si le plafond est de 0,12 USD, ajoute `--execute --approve-usd 0.12 --out private-run-01` à la commande du devis. Chaque vérification valide coûte 0,01 USD, avertissements compris. Sur 12 vérifications possibles, l’exemple en requiert 8, soit 0,08 USD estimé pour retenir une offre à 433 € livrée. Consulte `private-run-01/report.json` et confirme le montant dans Apify. En cas d’interruption, vérifie les exécutions avant toute relance. Aucun achat de produit ou de crédit.

## Optional dataset import · Import facultatif

With the dataset owner’s authorization, provide `DATASET_ID` and a dedicated `DATASET_READ_TOKEN` limited to reading that dataset through a secret manager. Keep the buyer’s execution token separate. Review any account transfer fees or export manually. The importer requires `--fetch` for one [read-only request](https://docs.apify.com/api/v2/dataset-items-get). It starts no Actor. Update the three criteria and use a new private folder each time.

Avec l’accord du propriétaire, fournis `DATASET_ID` et un jeton distinct `DATASET_READ_TOKEN` limité à la lecture de ce jeu de données via un gestionnaire de secrets. Garde le jeton d’exécution de l’acheteur séparé. Vérifie les éventuels frais de transfert ou utilise un export manuel. L’option `--fetch` autorise une lecture unique. Aucun Actor ne démarre. Adapte les trois critères et choisis un nouveau dossier privé à chaque import.

```sh
node skills/prismmarket/scripts/dataset.mjs --fetch --currency EUR --target "Prism P8 noir 128 Go neuf" --limit 450 --out private-import-01
node skills/prismmarket/scripts/shopping.mjs private-import-01/shopping-job.json
```

Check `private-import-01/import-report.json` for skipped rows, original zero-based indices and the maximum event cost. The second command rechecks the saved job locally. No upload or payment occurs.

Consulte `private-import-01/import-report.json` pour voir les lignes ignorées, les indices d’origine à partir de zéro et le plafond des analyses. La seconde commande vérifie le fichier enregistré hors ligne. Aucune offre n’est envoyée et aucun paiement n’est effectué.
