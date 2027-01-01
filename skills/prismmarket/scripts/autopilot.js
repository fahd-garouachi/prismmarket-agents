// Shared by the browser and the buyer's CLI. No requests, persistence or credentials.
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 1000;
const CURRENCIES = ['EUR', 'GBP', 'USD', 'CAD'];
const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const validAmount = n => Number.isFinite(n) && n >= 0 && n <= 1e10 && Number(n.toFixed(2)) === n;
const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (value, n) => {
  if (typeof value !== 'string' || value.length > n || /[\u0000\uFFFD\u202A-\u202E\u2066-\u2069]/u.test(value)) return '';
  const s = value.trim().replace(/\s+/g, ' ');
  if (/(?:https?:\/\/|www\.|^\/\/|apify_api_|ghp_|bearer\s+\S+|[\w.-]+@[\w.-]+\.[a-z]{2,}\b)/i.test(s)) return '';
  return s;
};
function titleOf(value) {
  const title = text(value, 1500);
  return (title.match(/[\p{L}\d]/gu) || []).length >= 3 ? title : '';
}

// A single dot/comma with three following digits is ambiguous without a locale.
// A bare dollar sign is accepted only with an explicitly chosen dollar currency.
function money(raw, currency) {
  if (typeof raw === 'number') return validAmount(raw) ? raw : null;
  if (typeof raw !== 'string' || raw.length > 64) return null;
  const s = raw.trim().toUpperCase().replace(/[\u00A0\u202F]/g, ' ');
  const match = /^(EUR|GBP|USD|CAD|CA\$|C\$|US\$|€|£|\$)? *(\d[\d., ]*?) *(EUR|GBP|USD|CAD|CA\$|C\$|US\$|€|£|\$)?$/.exec(s);
  if (!match || (match[1] && match[3])) return null;
  const mark = match[1] || match[3];
  const code = ({'€':'EUR','£':'GBP','CA$':'CAD','C$':'CAD','US$':'USD'})[mark] || mark;
  if (code && (code === '$' ? !['USD', 'CAD'].includes(currency) : code !== currency)) return null;
  let digits = match[2];
  if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(digits)) digits = digits.replaceAll(',', '');
  else if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(digits)) digits = digits.replaceAll('.', '');
  else if (/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/.test(digits)) digits = digits.replaceAll(' ', '');
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(digits)) return null;
  const n = Number(digits.replace(',', '.'));
  return validAmount(n) ? n : null;
}

function shippingOf(value, currency) {
  if (typeof value === 'string' && /^(?:free(?: shipping| delivery)?|(?:shipping|delivery) free|livraison (?:offerte|gratuite)|gratuit[e]?|port offert)$/.test(fold(value.trim()))) return 0;
  return money(value, currency);
}

function stockOf(raw) {
  const s = raw.availability;
  if (typeof s === 'string' && /^https?:\/\/schema\.org\/(?:InStock|OutOfStock|SoldOut|PreOrder|BackOrder)$/i.test(s)) {
    return s.split('/').pop().replace(/([a-z])([A-Z])/g, '$1 $2');
  }
  return text(s, 512) || (raw.inStock === true ? 'In stock' : raw.inStock === false ? 'Out of stock' : '');
}

// A handful of review hints only. These do not assert eligibility or a match.
function capacity(title) {
  if (/\b(?:ram|mémoire vive)\b/i.test(title)) return '';
  const matches = [...title.matchAll(/\b(\d{1,5})\s*([gt])[bo]\b/gi)];
  return matches.length === 1 ? matches[0][1] + matches[0][2].toLowerCase() : '';
}

function hints(row, targetCapacity, limit) {
  const flags = [];
  const c = capacity(row.title);
  if (c && targetCapacity && c !== targetCapacity) flags.push('capacity_mismatch');
  const words = fold(row.title + ' ' + row.terms).replace(/\b(?:sans|no|without)\s+(?:reprise|abonnement|engagement|subscription|trade[ -]?in)\b/g, '');
  if (/\b(?:reprise|abonnement|souscription|forfait mobile|coupon|code promo|trade[ -]?in|contract required|subscription|members?[- ]only|membership required)\b/.test(words)) flags.push('conditional');
  if (/\b(?:out[ -]?of[ -]?stock|not in stock|sold[ -]?out|rupture|epuise[e]?|indisponible|plus en stock|unavailable|pre[ -]?order|back[ -]?order|precommande)\b/.test(fold(row.availability))) flags.push('unavailable');
  if (row.shipping == null) flags.push('shipping_unknown');
  if (Math.round(row.price * 100) + Math.round((row.shipping ?? 0) * 100) > Math.round(limit * 100)) flags.push('over_limit');
  return flags;
}

const codeOf = s => typeof s === 'string' ? s.trim().toUpperCase() : '';
const provided = v => v != null && v !== '';
export function prepareShopping(input, options = {}) {
  const { currency, targetTitle: rawTitle, limit, lang } = options || {};
  const targetTitle = titleOf(rawTitle);
  const tr = (en, fr) => lang === 'fr' ? fr : en;
  if (!CURRENCIES.includes(currency)) throw Error(tr('Choose EUR, USD, GBP or CAD.', 'Choisissez EUR, USD, GBP ou CAD.'));
  if (!targetTitle) throw Error(tr('Give a target product title with at least three letters or digits.', 'Précisez le produit recherché avec au moins trois lettres ou chiffres.'));
  if (!validAmount(limit)) throw Error(tr('Provide a nonnegative price limit with at most two decimals.', 'Saisissez un prix plafond positif ou nul avec deux décimales au maximum.'));
  if (typeof input !== 'string' || input.length > MAX_BYTES || new TextEncoder().encode(input).length > MAX_BYTES) {
    throw Error(tr('Supply a JSON file of up to 2 MB.', 'Choisissez un fichier JSON de 2 Mo maximum.'));
  }
  let records;
  try { records = JSON.parse(input.replace(/^\uFEFF/, '')); }
  catch { throw Error(tr('Invalid JSON. Export a JSON array.', 'JSON invalide. Exportez un tableau JSON.')); }
  if (!Array.isArray(records) || !records.length || records.length > MAX_ROWS) {
    throw Error(tr('Use a JSON array of 1–1,000 offers.', 'Utilisez un tableau JSON de 1 à 1 000 offres.'));
  }
  const rows = [], skipped = [], seen = new Set(), targetCapacity = capacity(targetTitle);
  records.forEach((raw, index) => {
    const skip = (en, fr) => skipped.push({index, reason:tr(en, fr)});
    if (!plain(raw) || !titleOf(raw.title)) return skip('Missing or invalid title.', 'Titre manquant ou invalide.');
    for (const field of ['currency', 'currencyCode', 'priceCurrency', 'shippingCurrency', 'previousCurrency']) {
      if (provided(raw[field]) && codeOf(raw[field]) !== currency) return skip('Different currency.', 'Devise différente.');
    }
    const price = money(raw.price, currency);
    if (price == null) return skip('Missing, ambiguous or incompatible price.', 'Prix absent, ambigu ou incompatible.');
    const previousPrice = money(raw.previousPrice, currency);
    if (provided(raw.previousPrice) && previousPrice == null) return skip('Invalid previous price.', 'Prix précédent invalide.');
    const source = text(raw.source, 512) || text(raw.seller, 512);
    const availability = stockOf(raw);
    const terms = text(raw.terms, 12000);
    if ((provided(raw.terms) && !terms) || (provided(raw.availability) && !availability)) {
      return skip('Check availability and terms.', 'Vérifiez la disponibilité et les conditions.');
    }
    const shipping = shippingOf(raw.shipping ?? raw.delivery, currency);
    if (provided(raw.shipping) && shipping == null) return skip('Invalid delivery cost.', 'Frais de port invalides.');
    // Keep Google Shopping IDs as digit strings, including those too large for safe integers.
    const rawId = Number.isSafeInteger(raw.productId) ? String(raw.productId) : raw.productId;
    const productId = typeof rawId === 'string' && /^\d{1,40}$/.test(rawId) ? rawId : '';
    const row = {id:'row-' + (index + 1), index, productId, title:titleOf(raw.title), price, source, availability, terms, shipping, previousPrice};
    if (source) {
      const key = JSON.stringify([source, productId, row.title, price, shipping, terms, availability, previousPrice]);
      if (seen.has(key)) return skip('Duplicate offer.', 'Offre en double.');
      seen.add(key);
    }
    rows.push({...row, flags:hints(row, targetCapacity, limit)});
  });
  return {rows, skipped, currency, targetTitle, limit};
}

// Positions refer to prepared.rows after skips. Keep the requested order across batches.
export function planStage(prepared, stage, indices) {
  if (!['productmatch', 'dealtruth', 'pricewatch'].includes(stage)) throw Error('Unknown stage.');
  const {rows, currency, targetTitle, limit} = prepared;
  if (!Array.isArray(rows) || rows.length > MAX_ROWS || !CURRENCIES.includes(currency) || !titleOf(targetTitle) || !validAmount(limit)) throw Error('Invalid shopping plan.');
  const selected = indices === undefined ? rows.map((_, i) => i) : indices;
  if (!Array.isArray(selected) || !selected.length || selected.length > rows.length ||
      new Set(selected).size !== selected.length) throw Error('Select at least one valid offer, once each.');
  const batches = [];
  for (const i of selected) {
    if (!Number.isInteger(i) || i < 0 || i >= rows.length) throw Error('Invalid offer position.');
    const {title, price, availability, terms, shipping, previousPrice} = rows[i];
    if (!titleOf(title) || !validAmount(price) || (shipping != null && !validAmount(shipping)) ||
        (previousPrice != null && !validAmount(previousPrice))) throw Error('Invalid shopping row.');
    if (!batches.length || batches.at(-1).items.length === 50) batches.push(stage === 'pricewatch' ? {items:[],saveHistory:false} : {items:[]});
    const items = batches.at(-1).items;
    if (stage === 'productmatch') {
      items.push({a:{title:targetTitle},b:{title}});
      continue;
    }
    const offer = {title, price, currency};
    if (availability) offer.availability = availability;
    if (shipping != null) offer.shipping = shipping;
    if (stage === 'dealtruth') {
      if (terms) offer.terms = terms;
      items.push({offer});
    } else {
      const item = {offer, targetPrice:limit, targetCurrency:currency};
      if (previousPrice != null) Object.assign(item, {previousPrice, previousCurrency:currency});
      items.push(item);
    }
  }
  return {actor:'cozy_upgrade/prismmarket-' + stage, count:selected.length, batches};
}
