#!/usr/bin/env node
// All quoting is local. Jobs never carry credentials, arguments or approval.
import { readFileSync, statSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createHash } from 'node:crypto';
import { plan, execute } from './run.mjs';
import { shopping } from './shopping.mjs';
import { quickCheck } from './quick.js';
import { prepareCatalog } from './catalog.js';
const check=(condition,text)=>{if(!condition)throw Error(text)};
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const actors=['productmatch','dealtruth','pricewatch'].map(x=>'cozy_upgrade/prismmarket-'+x);
function demo(){
 const items=[['128 GB new','256 GB new'],['128 GB new','128 GB refurbished'],...Array(3).fill(['128 GB new','128 GB new'])].map(([a,b],i)=>({a:{title:'Prism P'+(300+i)+' '+a},b:{title:'Prism P'+(300+i)+' '+b}}));
 return {actor:actors[0],count:5,batches:[{items}]};
}
export async function start(args,{token,request,dir=process.cwd()}={}){
 const str={type:'string'},flag={type:'boolean'};
 const {values:v,positionals:files,tokens}=parseArgs({args,tokens:true,allowPositionals:true,options:{
   execute:flag,'approve-usd':str,quote:str,portion:str,'same-sku':flag,'merchant-store':flag,'merchant-supplier':flag
 }});
 check(files.length<=2&&tokens.length===files.length+Object.keys(v).length,'Use one JSON job or two catalog files, without repeated flags.');
 check(v.execute?!!v.quote&&!!v['approve-usd']:v.quote===undefined&&v['approve-usd']===undefined,'Paid mode requires --execute --approve-usd and --quote together.');
 check(files.length===2||!['merchant-store','merchant-supplier','same-sku'].some(k=>k in v),'Catalog flags require two files.');
 check(files.length||Object.keys(v).length===0,'The built-in demo is offline only.');
 let data,shoppingText,source,unmatched;
 function read(path,limit){
   const f=statSync(path);check(f.isFile()&&f.size<=limit,'Not a regular file or over the size limit.');
   return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path));
 }
 if(files.length===2){
   const inputs=files.map(f=>read(f,2097152));
   source=hash([inputs,!!v['same-sku'],!!v['merchant-store'],!!v['merchant-supplier']]);
   for(const [i,key] of ['merchant-store','merchant-supplier'].entries()){
     if(v[key])inputs[i]=(await import('./merchant.js')).convertMerchant(inputs[i],{lang:'en'}).csv;
   }
   const result=prepareCatalog(...inputs,{sameSku:!!v['same-sku'],lang:'en'});
   unmatched={store:result.unmatchedLeft.length,supplier:result.unmatchedRight.length};
   data=result.job;
 }else if(files.length){
   const text=read(files[0],12000000);
   try{data=JSON.parse(text)}catch{throw Error('Use an exported JSON job or two catalog files.')}
   if(data?.format==='prismmarket-shopping-v1')shoppingText=text;
 }else data=demo();
 const isPair=data?.actor===actors[0];
 check(isPair||v.portion===undefined,'Portion applies to ProductMatch only.');
 const portion=isPair?(v.portion??'first'):'all';
 const total=shoppingText?data.offers?.length:data?.count;
 let quote;
 if(shoppingText){
   const {count,maxUsd,quotes}=await shopping(shoppingText);
   quote={count,maxUsd,actors:quotes.map(q=>q.actor),batches:quotes.map(q=>q.batches)};
   source=hash(data);
 }else{
   if(files.length===2&&total===0){
     check(!v.execute,'No billable pairs.');
     return {mode:'offline',count:0,maxUsd:'0.00',unmatched,runStarted:false};
   }
   plan(data);
   const whole=data.batches.flatMap(b=>b.items);
   source=source||hash([data.actor,whole]);
   if(isPair){
     data=quickCheck(data,portion).job;
     check(data,'No remaining pairs.');
   }
   quote=plan(data);
 }
 const id=hash(['prismmarket-start-v1',source,portion,quote.maxUsd]);
 const summary={...quote,portion,total,unmatched,quote:id,mode:'offline',demo:files.length===0,runStarted:false,
   fields:shoppingText?'Product titles and offer details':isPair?'Product titles, GTINs and manufacturer codes':'Structured offer details',
   currency:'USD'};
 if(!v.execute)return summary;
 check(!summary.demo&&quote.count>0&&v.quote===id&&v['approve-usd']===quote.maxUsd,'Quote or amount changed. Preview the same files and options again.');
 check(typeof token==='string'&&/^\S+$/.test(token),'Supply APIFY_TOKEN securely through the buyer environment.');
 const root=join(dir,'.prismmarket-runs'),receipt=join(root,source),folder=join(receipt,portion);
 mkdirSync(root,{recursive:true,mode:0o700});
 if(portion==='rest'){
   check(existsSync(join(receipt,'first','complete.json')),'The first portion of this exact selection must finish in this workspace before the remainder.');
 }else{
   try{mkdirSync(receipt,{mode:0o700})}catch{throw Error('Selection already reserved or storage unavailable. Inspect local receipts and Apify Runs before continuing.')}
 }
 try{mkdirSync(folder,{mode:0o700})}catch{throw Error('Portion already reserved or storage unavailable. Never retry automatically.')}
 const save=(file,value)=>writeFileSync(join(folder,file),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
 save('reserved.json',summary);
 const options={directory:join(folder,'analysis'),budget:quote.maxUsd,token,request};
 const result=shoppingText?await shopping(shoppingText,undefined,{...options,live:true}):await execute(data,options);
 const complete={...summary,mode:'completed',runStarted:true,folder,validRows:result.validRows,confirmedChargesUsd:null};
 save('complete.json',complete);
 return complete;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
   const args=process.argv.slice(2);
   console.log(JSON.stringify(await start(args,{token:args.includes('--execute')?process.env.APIFY_TOKEN:undefined}),null,2));
 }catch(e){console.error(e.message);process.exitCode=1}
}
