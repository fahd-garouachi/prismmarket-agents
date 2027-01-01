#!/usr/bin/env node
// Node 22. Default is an offline quote. No payment initiation or token purchase.
import { readFileSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { preflight } from './preflight.mjs';

const allowed=['productmatch','dealtruth','pricewatch'];
const api='https://api.apify.com/v2/';
const money=n=>(n/100).toFixed(2);
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const simple=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const fields=(x,keys)=>simple(x)&&Object.keys(x).every(k=>keys.includes(k));
const price=n=>Number.isFinite(n)&&n>=0&&n<=1e10;
const code=s=>typeof s==='string'&&/^[A-Z]{3}$/.test(s);
function listing(v, pair){
 const keys=pair?['title','gtin','mpn']:['title','price','currency','terms','availability','shipping','regularPrice','condition'];
 assert(fields(v,keys)&&typeof v.title==='string'&&/[\p{L}\d]/u.test(v.title)&&v.title.length<=1500,'Expected a structured listing with title. Use the CSV converter.');
 if(!pair)assert(price(v.price)&&code(v.currency),'Invalid price or currency.');
 else assert((v.title.match(/[\p{L}\d]/gu)||[]).length>=3||[v.gtin,v.mpn].some(x=>typeof x==='string'&&x.trim()),'Product pair titles require three letters or digits, a GTIN or an MPN.');
 for(const [k,value] of Object.entries(v)){
  if(k==='title')continue;
  if(['price','shipping','regularPrice'].includes(k))assert(price(value),'Invalid amount.');
  else assert(typeof value==='string'&&value.length<=(k==='terms'?12000:512),'Invalid product attribute.');
 }
}
export function plan(data){
 assert(fields(data,['actor','count','batches']),'Expected a PrismMarket JSON export.');
 const tool=allowed.find(t=>data.actor==='cozy_upgrade/prismmarket-'+t);
 assert(tool,'Unsupported Actor. No custom hosts or tools.');
 assert(Array.isArray(data.batches)&&data.batches.length>=1&&data.batches.length<=20,'Expected 1–20 batches.');
 let count=0;
 for(const batch of data.batches){
  assert(fields(batch,tool==='pricewatch'?['items','saveHistory']:['items'])&&(!Object.hasOwn(batch,'saveHistory')||batch.saveHistory===false),'Unexpected options. Saved history is disabled.');
  assert(Array.isArray(batch.items)&&batch.items.length>=1&&batch.items.length<=50,'Expected 1–50 entries per batch.');
  count+=batch.items.length;
  for(const item of batch.items){
   if(tool==='productmatch'){
    assert(fields(item,['a','b']),'Expected product pairs.');
    listing(item.a,true);listing(item.b,true);
   }else{
    assert(fields(item,tool==='pricewatch'?['offer','previousPrice','previousCurrency','targetPrice','targetCurrency']:['offer']),'Invalid offer options.');
    listing(item.offer,false);
    for(const prefix of ['previous','target']){
     const p=prefix+'Price',c=prefix+'Currency';
     if(Object.hasOwn(item,p))assert(price(item[p]),'Invalid comparison amount.');
     if(Object.hasOwn(item,c))assert(code(item[c])&&Object.hasOwn(item,p),'Invalid comparison currency.');
    }
   }
  }
 }
 assert(data.count===count,'Declared row count does not match the batches.');
 return {tool,actor:data.actor,count,batches:data.batches.length,maxUsd:money(count),perBatchUsd:data.batches.map(b=>money(b.items.length))};
}

// The exact event budget is capped server-side for each request. Never retry a POST.
export async function execute(data,{token,budget,directory,request=fetch}){
 data=structuredClone(data);
 const quote=plan(data);
 assert(typeof budget==='string'&&budget===quote.maxUsd,'Set --approve-usd to the exact quote including two decimals.');
 assert(typeof token==='string'&&token.trim().length>0&&!/\s/.test(token),'Provide the buyer’s APIFY_TOKEN through a secret manager.');
 assert(directory,'Provide a new private output directory with --out.');
 const getPrice=()=>preflight(['--tool',quote.tool,'--rows','1','--budget-usd','0.01'],request);
 await getPrice();
 mkdirSync(directory,{mode:0o700});
 function record(name,body){
  writeFileSync(join(directory,name+'.json'),JSON.stringify(body,null,2)+'\n',{flag:'wx',mode:0o600});
 }
 record('approved',quote);
 async function send(path,payload){
  let r;
  try{
   r=await request(api+path,{method:payload?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(55000),redirect:'error'});
  }catch{throw Error('Network response uncertain. Check Apify Runs before continuing.');}
  assert(r.ok,'Apify HTTP '+r.status+'. Inspect the existing run before any further action.');
  try{return await r.json();}catch{throw Error('Invalid response. Check Apify Runs.');}
 }
 const validId=s=>typeof s==='string'&&/^[a-zA-Z0-9]{5,64}$/.test(s);
 const results=[];
 for(const [n,b] of data.batches.entries()){
  if(n>0)await getPrice();
  const id='batch-'+(n+1), cap=quote.perBatchUsd[n];
  record(id+'-started',{cap,at:new Date().toISOString()});
  const options=new URLSearchParams({maxTotalChargeUsd:cap,forcePermissionLevel:'LIMITED_PERMISSIONS',restartOnError:'false',timeout:'150',waitForFinish:'0'});
  let run=(await send('actors/'+quote.actor.replace('/','~')+'/runs?'+options,b)).data;
  assert(validId(run?.id),'Missing run ID. Inspect Apify before continuing.');
  const runId=run.id;
  record(id+'-run',{runId,cap});
  for(let i=0;i<8&&['READY','RUNNING'].includes(run.status);i++){
   run=(await send('actor-runs/'+runId+'?waitForFinish=30')).data;
   assert(run?.id===runId,'Run identity mismatch.');
  }
  assert(run.status==='SUCCEEDED'&&validId(run.defaultDatasetId),'Check incomplete run '+runId+'.');
  const rows=await send('datasets/'+run.defaultDatasetId+'/items?format=json&limit=51');
  record(id+'-rows',rows);
  assert(Array.isArray(rows)&&rows.length===b.items.length&&rows.every((r,i)=>r?.index===i&&typeof r.ok==='boolean'),'Partial results from '+runId+'. Stop and inspect the saved file.');
  results.push(...rows.map((row,index)=>({batch:n+1,index,runId,row})));
 }
 record('results',results);
 return {...quote,mode:'completed',validRows:results.filter(x=>x.row.ok).length,output:join(directory,'results.json')};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  const {values:v,positionals,tokens}=parseArgs({options:{'approve-usd':{type:'string'},out:{type:'string'},execute:{type:'boolean'}},allowPositionals:true,tokens:true});
  assert(positionals.length===1&&tokens.length===1+Object.keys(v).length,'Usage: node run.mjs file.json [--execute --approve-usd 0.03 --out new-private-folder]');
  const f=positionals[0];assert(statSync(f).size<=12000000,'Input too large.');
  let data;
  try{data=JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,''));}catch{throw Error('Could not read the exported JSON.');}
  const quote=plan(data);
  if(!v.execute)assert(!Object.keys(v).length,'Use no flags for offline estimates.');
  const response=v.execute?await execute(data,{token:process.env.APIFY_TOKEN,budget:v['approve-usd'],directory:v.out}):
    {...quote,mode:'offline',runStarted:false};
  console.log(JSON.stringify(response,null,2));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
