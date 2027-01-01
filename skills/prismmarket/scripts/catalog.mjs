#!/usr/bin/env node
// Node 22.12+. CSV inputs stay local until the buyer explicitly authorizes ProductMatch.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { prepareCatalog } from './catalog.js';
import { execute, plan } from './run.mjs';

const actor = 'cozy_upgrade/prismmarket-productmatch';
const usage = 'node catalog.mjs store.csv supplier.csv [--same-sku] [--currency EUR] [--out new-folder] [--execute --approve-usd 1.50]';
const check = (condition, message) => { if (!condition) throw Error(message); };
const put = (folder, name, data) => writeFileSync(join(folder, name), data, {flag:'wx', mode:0o600});
const json = value => JSON.stringify(value, null, 2) + '\n';
const fields = ['line','title','brand','sku','gtin','mpn','price','currency'];

// Keep raw data in JSON. Neutralize formula prefixes even after invisible characters.
function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && (/^[\s\p{C}]*[=+@＝＋－＠-]/u.test(text) || /^[\t\r\n]/.test(text))) text = "'" + text;
  return '"' + text.replaceAll('"','""') + '"';
}
const csv = rows => '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
const values = row => fields.map(key => row[key]);
const vendorColumns = label => fields.map(key => label + '_' + key);
function saveReports(folder, report) {
  const { pairs, unmatchedLeft, unmatchedRight } = report;
  put(folder, 'pairs.csv', csv([
    ['status','via',...vendorColumns('store'),...vendorColumns('supplier'),'store_minus_supplier','delta_currency','reasons','batch','run_id'],
    ...pairs.map(p => [p.status,p.via,...values(p.left),...values(p.right),p.deltaStoreMinusSupplier,p.deltaCurrency,p.reasons.join(' | '),p.batch,p.runId])
  ]));
  put(folder, 'unmatched.csv', csv([
    ['source','reason',...fields],
    ...unmatchedLeft.map(row => ['store',row.reason,...values(row)]),
    ...unmatchedRight.map(row => ['supplier',row.reason,...values(row)])
  ]));
  put(folder, 'report.json', json(report));
}

function assessed(pair, receipt, input) {
  const { left, right } = pair;
  const row = receipt?.row;
  const status = !receipt ? 'candidate' : !row.ok ? 'error' : row.status;
  if (row?.ok) {
    check(['match','different','review'].includes(status) && row.titleA === input.a.title && row.titleB === input.b.title,
      'Unexpected ProductMatch output. Inspect the saved run before continuing.');
  }
  const comparable = status === 'match' && left.currency && left.currency === right.currency &&
    Number.isFinite(left.price) && Number.isFinite(right.price);
  return {
    ...pair, status, reasons:Array.isArray(row?.reasons) ? row.reasons.filter(v => typeof v === 'string') : [],
    deltaStoreMinusSupplier:comparable ? (Math.round(left.price*100)-Math.round(right.price*100))/100 : null,
    deltaCurrency:comparable ? left.currency : null,
    batch:receipt?.batch ?? null, index:receipt?.index ?? null, runId:receipt?.runId ?? null
  };
}

export async function catalog(store, supplier, options = {}, {live = false, token, budget, directory, request} = {}) {
  const { pairs, unmatchedLeft, unmatchedRight, job } = prepareCatalog(store, supplier, options);
  check(job.actor === actor && pairs.length === job.count, 'Unexpected ProductMatch job.');
  const quote = pairs.length ? plan(job) : { tool:'productmatch',actor,count:0,batches:0,maxUsd:'0.00',perBatchUsd:[] };
  if (live === true) {
    check(quote.count > 0, 'No candidate pairs. Use the offline report.');
    check(budget === quote.maxUsd, 'Use the exact offline maximum in --approve-usd with two decimal places.');
    check(typeof token === 'string' && /^\S+$/.test(token), 'Supply the buyer’s APIFY_TOKEN securely.');
    check(directory !== undefined, 'Use --out with a new private directory.');
  } else check(budget === undefined, 'Only use --approve-usd with --execute.');
  if (directory !== undefined) {
    check(typeof directory === 'string' && directory.trim(), 'Use a new private directory.');
    mkdirSync(directory,{mode:0o700});
    // Keep an auditable copy of every prospective batch, separate from local prices and SKUs.
    put(directory,'productmatch-input.json',json(job));
  }
  let receipts, valid = 0;
  if (live === true) {
    put(directory,'source-lines.json',json(pairs.map(p => ({store:p.left.line,supplier:p.right.line}))));
    const result = await execute(job, { token, budget, directory:join(directory,'runs'), request });
    receipts = JSON.parse(readFileSync(result.output,'utf8'));
    check(receipts.length === pairs.length, 'Incomplete results. Inspect saved run IDs before continuing.');
    valid = result.validRows;
  }
  const items = job.batches.flatMap(b => b.items);
  const records = pairs.map((p,i) => assessed(p,receipts?.[i],items[i]));
  const counts = { candidate:0,match:0,different:0,review:0,error:0 };
  for (const p of records) counts[p.status]++;
  const report = {
    ...quote, mode:live === true ? 'completed' : 'offline', runStarted:live === true,
    checksSubmitted:receipts?.length ?? 0, validResults:valid,
    estimatedEventChargesUsd:(valid/100).toFixed(2), confirmedChargesUsd:null,
    summary:{ ...counts, unmatchedStore:unmatchedLeft.length, unmatchedSupplier:unmatchedRight.length },
    pairs:records, unmatchedLeft, unmatchedRight
  };
  if (directory !== undefined) saveReports(directory,report);
  return report;
}

function readCSV(path) {
  const stat = statSync(path);
  check(stat.isFile() && stat.size <= 2*1024*1024, 'Use two UTF-8 CSV files of up to 2 MiB each.');
  return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const string = {type:'string'};
    let args;
    try {
      args = parseArgs({options:{
        currency:string, 'same-sku':{type:'boolean'}, out:string, execute:{type:'boolean'}, 'approve-usd':string
      }, allowPositionals:true, tokens:true});
    } catch { throw Error(usage); }
    const {values:v, positionals, tokens} = args;
    check(positionals.length === 2 && tokens.length === 2 + Object.keys(v).length, usage);
    check(v.currency === undefined || ['EUR','GBP','USD','CAD'].includes(v.currency), 'Use EUR, USD, GBP or CAD.');
    const report = await catalog(readCSV(positionals[0]),readCSV(positionals[1]),
      {sameSku:v['same-sku'] === true,currency:v.currency,lang:'en'},
      {live:v.execute === true,budget:v['approve-usd'],directory:v.out,token:v.execute ? process.env.APIFY_TOKEN : undefined});
    const {pairs,unmatchedLeft,unmatchedRight,...summary} = report;
    console.log(JSON.stringify(summary,null,2));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
