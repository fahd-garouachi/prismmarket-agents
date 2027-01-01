#!/usr/bin/env node
// One opt-in read from an existing dataset. No Actor run or payment operation.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { prepareShopping } from './autopilot.js';
import { shopping } from './shopping.mjs';

const max = 2 * 1024 * 1024;
const allowed = ['title','price','productId','source','terms','availability','shipping','previousPrice'];
const usage = 'Use --fetch --currency EUR --target "Model" --limit 450 --out new-private-folder';
const requireThat = (ok, message) => { if (!ok) throw Error(message); };

export async function importDataset(args, env = process.env, request = fetch) {
  const string = {type:'string'};
  let parsed;
  try {
    parsed = parseArgs({args,tokens:true,options:{
      fetch:{type:'boolean'},currency:string,target:string,limit:string,out:string
    }});
  } catch { throw Error(usage); }
  const {values:v,tokens} = parsed;
  requireThat(v.fetch && tokens.length === 5 && Object.keys(v).length === 5 &&
    v.out.trim() && /^\d+(?:\.\d{1,2})?$/.test(v.limit), usage);
  const options = { currency:v.currency, targetTitle:v.target, limit:Number(v.limit) };
  // Validate criteria and destination before reading credentials or fetching data.
  prepareShopping('[{}]', options);
  requireThat(!existsSync(v.out), 'Choose a new private folder.');
  const { DATASET_ID:id, DATASET_READ_TOKEN:token } = env;
  requireThat(id && /^[a-zA-Z0-9]{1,64}$/.test(id) && token && /^\S+$/.test(token),
    'Provide DATASET_ID and a dedicated read-only DATASET_READ_TOKEN through a secret manager.');
  const url = new URL('https://api.apify.com/v2/datasets/' + id + '/items');
  url.search = new URLSearchParams({format:'json',limit:'1001',fields:[
    ...allowed,'seller','currency','currencyCode','priceCurrency','previousCurrency','shippingCurrency','delivery','inStock'
  ].join(',')});
  let response;
  try {
    response = await request(url.href, { method:'GET', redirect:'error', credentials:'omit',
      headers:{ Authorization:'Bearer ' + token, Accept:'application/json' }, signal:AbortSignal.timeout(20000) });
  } catch { throw Error('Dataset read failed. Check access and connectivity.'); }
  requireThat(response.ok && response.body, 'Dataset unavailable. Check read permission.');
  const total = response.headers.get('x-apify-pagination-total');
  const tooLarge = 'Use 1–1,000 offers and at most 2 MiB.';
  if (Number(total) > 1000 || Number(response.headers.get('content-length')) > max) {
    await response.body.cancel();
    throw Error(tooLarge);
  }
  let size = 0;
  const parts = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    requireThat(size <= max, tooLarge);
    parts.push(chunk);
  }
  const text = new TextDecoder('utf-8', { fatal:true }).decode(Buffer.concat(parts));
  const { rows, skipped, currency, targetTitle, limit } = prepareShopping(text, options);
  requireThat(total === null || Number(total) === rows.length + skipped.length, 'Incomplete dataset. Export a smaller snapshot.');
  requireThat(rows.length, 'No valid offers. Check the titles, prices and currency.');
  const offers = rows.map(row => Object.fromEntries(allowed.filter(k => row[k] != null && row[k] !== '').map(k => [k,row[k]])));
  const job = JSON.stringify({format:'prismmarket-shopping-v1', currency, targetTitle, limit, offers});
  requireThat(!job.includes(token), 'Unexpected credential in dataset. Remove it before proceeding.');
  const { count, maxUsd } = await shopping(job);
  const report = {mode:'import-only',runStarted:false,count,maxUsd,skipped,originalIndices:rows.map(r=>r.index)};
  mkdirSync(v.out,{mode:0o700});
  const write = (name,data) => writeFileSync(join(v.out,name), data, {flag:'wx',mode:0o600});
  write('shopping-job.json',job);
  write('import-report.json',JSON.stringify(report,null,2)+'\n');
  return report;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { console.log(JSON.stringify(await importDataset(process.argv.slice(2)),null,2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
