#!/usr/bin/env node
// Offline quote unless the buyer supplies an exact maximum, a fresh directory and --execute.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { prepareShopping, planStage } from './autopilot.js';
import { execute, plan } from './run.mjs';

const stages = ['productmatch', 'dealtruth', 'pricewatch'];
const usd = checks => (checks / 100).toFixed(2);
const check = (condition, message) => { if (!condition) throw Error(message); };
const cents = n => Math.round(n * 100);
const available = value => /^(?:in[ -]?stock|available|en stock|disponible|https?:\/\/schema\.org\/instock)$/i.test(value.trim());
const put = (directory, name, data) =>
  writeFileSync(join(directory, name + '.json'), JSON.stringify(data, null, 2) + '\n', { flag:'wx', mode:0o600 });

// A downloaded job can carry data and search criteria, never execution options.
function readJob(text, options) {
  if (options !== undefined) return prepareShopping(text, { ...options, lang:'en' });
  check(typeof text === 'string' && Buffer.byteLength(text) <= 2 * 1024 * 1024, 'Expected a job up to 2 MiB.');
  let doc;
  try { doc = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw Error('Invalid JSON job.'); }
  check(doc?.format === 'prismmarket-shopping-v1' && Object.keys(doc).length === 5 &&
    Array.isArray(doc.offers) && doc.offers.length > 0 && doc.offers.length <= 1000,
    'Use a PrismMarket shopping job or supply --currency, --target and --limit for a raw export.');
  const { offers, currency, targetTitle, limit } = doc;
  const input = prepareShopping(JSON.stringify(offers), { currency, targetTitle, limit, lang:'en' });
  check(!input.skipped.length && input.targetTitle === targetTitle, 'Invalid or duplicate job rows. Re-export the job.');
  const allowed = ['title','price','productId','source','terms','availability','shipping','previousPrice'];
  offers.forEach((offer, i) => {
    check(Object.entries(offer).every(([key,value]) => allowed.includes(key) && value !== null &&
      value !== '' && value === input.rows[i][key]), 'Non-normalized job field in offer ' + (i + 1) + '.');
  });
  return input;
}

function decide(stage, item, row, result, input) {
  const stop = (decision, ...reasons) => {
    item.decision = decision;
    item.reasons = reasons;
    return false;
  };
  if (!result.ok) return stop('review', stage + '_error');
  if (stage === 'productmatch') {
    item.match = result.status;
    if (result.status === 'different') return stop('excluded', 'different_variant');
    return result.status === 'match' || stop('review', 'uncertain_match');
  }
  if (result.currency !== input.currency || result.price !== row.price) return stop('review', 'price_or_currency_mismatch');
  if (stage === 'dealtruth') {
    item.delivered = Number.isFinite(result.total) ? result.total : null;
    const flags = Array.isArray(result.flags) ? result.flags.map(f => f.code) : ['missing_flags'];
    if (result.conditional || flags.includes('unavailable')) return stop('excluded', ...(flags.length ? flags : ['conditional']));
    if (result.status !== 'ok' || result.conditional !== false || flags.length)
      return stop('review', ...(flags.length ? flags : ['uncertain_terms']));
    if (row.shipping == null || item.delivered == null || cents(item.delivered) !== cents(row.price) + cents(row.shipping))
      return stop('review', 'unconfirmed_delivery');
    if (item.delivered > input.limit) return stop('excluded', 'over_limit');
    if (!available(row.availability)) return stop('review', 'unconfirmed_stock');
    if (row.flags.length) return stop('review', ...row.flags);
    return true;
  }
  if (!['first','up','down','stable'].includes(result.status) || result.conditional !== false ||
      !Array.isArray(result.dealFlags) || result.dealFlags.length) return stop('review', 'unconfirmed_price');
  item.priceWatch = { status:result.status, itemPriceChange:result.change, percent:result.changePercent, alert:result.alert };
  item.decision = 'candidate';
  return false;
}

export async function shopping(text, options, { live = false, token, budget, directory, request } = {}) {
  const input = readJob(text, options);
  const { rows, skipped, currency, targetTitle, limit } = input;
  const count = rows.length;
  // Validate all possible stage payloads before making even the first request.
  const quotes = count ? stages.map(s => plan(planStage(input, s))) : [];
  const quote = { targetTitle, currency, limit, count, skipped, maxUsd:usd(count * 3), quotes };
  if (live !== true) return { ...quote, mode:'offline', runStarted:false };
  check(count > 0, 'No valid rows to run. Inspect the offline quote.');
  check(budget === quote.maxUsd, 'Approve the exact maximum from the offline quote with two decimal places.');
  check(typeof token === 'string' && /^\S+$/.test(token), 'Supply the buyer’s APIFY_TOKEN securely.');
  check(typeof directory === 'string' && directory.trim(), 'Use a new private directory with --out.');
  mkdirSync(directory, { mode:0o700 });
  put(directory, 'approved', quote);
  const items = rows.map(({id,index,productId,title,price,source,availability,shipping}) => ({
    id,index,productId,title,price,source,availability,shipping,delivered:null,decision:'review',reasons:[],checks:[]
  }));
  const completed = [];
  let indices = rows.map((_, i) => i), sent = 0, valid = 0;
  for (const stage of stages) {
    if (!indices.length) break;
    const payload = planStage(input, stage, indices);
    const cap = plan(payload);
    check(cap.tool === stage && cap.count === indices.length && sent + cap.count <= 3 * count, 'Stage exceeds approved scope.');
    // Keep an original-row map even when execution fails partway through.
    put(directory, stage + '-ids', indices.map(i => rows[i].id));
    const step = await execute(payload, { token, budget:cap.maxUsd, directory:join(directory, stage), request });
    const results = JSON.parse(readFileSync(step.output, 'utf8'));
    check(results.length === indices.length, 'Incomplete results. Inspect Apify before continuing.');
    sent += cap.count;
    valid += step.validRows;
    completed.push({ stage, count:cap.count, maxUsd:cap.maxUsd, validRows:step.validRows });
    indices = indices.filter((position, n) => {
      const { batch, index, runId, row } = results[n];
      items[position].checks.push({ stage, batch, index, runId });
      return decide(stage, items[position], rows[position], row, input);
    });
  }
  const candidates = items.filter(item => item.decision === 'candidate')
    .sort((a,b) => a.delivered - b.delivered).map(item => item.id);
  const report = { ...quote, mode:'completed', completed, checksSubmitted:sent, validRows:valid,
    estimatedEventChargesUsd:usd(valid), confirmedChargesUsd:null, candidates, items };
  put(directory, 'report', report);
  return report;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const string = { type:'string' };
    const { values:v, positionals, tokens } = parseArgs({ options:{
      currency:string, target:string, limit:string, 'approve-usd':string, out:string, execute:{type:'boolean'}
    }, allowPositionals:true, tokens:true });
    const raw = ['currency','target','limit'].some(key => Object.hasOwn(v, key));
    check(positionals.length === 1 && tokens.length === 1 + Object.keys(v).length &&
      (!raw || (v.currency && v.target && /^\d+(?:\.\d{1,2})?$/.test(v.limit))),
      'Usage: node shopping.mjs file.json [--currency EUR --target "Model" --limit 450] [--execute --approve-usd 0.12 --out new-private-dir]');
    check(v.execute || (v['approve-usd'] === undefined && v.out === undefined), 'Do not supply payment or output flags for an offline quote.');
    const file = positionals[0], stat = statSync(file);
    check(stat.isFile() && stat.size <= 2 * 1024 * 1024, 'Expected a JSON file of up to 2 MiB.');
    const data = new TextDecoder('utf-8', { fatal:true }).decode(readFileSync(file));
    const report = await shopping(data, raw ? { currency:v.currency, targetTitle:v.target, limit:Number(v.limit) } : undefined,
      v.execute ? { live:true, token:process.env.APIFY_TOKEN, budget:v['approve-usd'], directory:v.out } : {});
    console.log(JSON.stringify(report, null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
