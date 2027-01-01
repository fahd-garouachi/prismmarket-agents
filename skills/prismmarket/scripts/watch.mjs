#!/usr/bin/env node
// Node 22.12+. The default path is a local preview with no network or credentials.
import {readFileSync,writeFileSync,mkdirSync,rmdirSync,renameSync,readdirSync,lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {prepareWatch} from './watch.js';
import {plan,execute} from './run.mjs';

const check=(condition,message)=>{if(!condition)throw Error(message)};
const usd=n=>(n/100).toFixed(2);
const save=(path,data)=>writeFileSync(path,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx',flush:true});
const load=path=>JSON.parse(readFileSync(path,'utf8'));
const digest=csv=>createHash('sha256').update(csv).digest('hex');
const snapshot=/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z\.csv$/;
const validDate=name=>{
  if(typeof name!=='string'||!snapshot.test(name))return false;
  const iso=name.replace(snapshot,'$1-$2-$3T$4:$5:$6.000Z');
  return Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString()===iso;
};
function readCSV(path){
  const stat=lstatSync(path);
  check(stat.isFile()&&stat.size<=2097152,'Expected a regular UTF-8 CSV of up to 2 MiB.');
  return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path));
}
function reportAt(folder,report) {
  mkdirSync(folder,{mode:0o700});
  const {job,...rest}=report;
  save(join(folder,'preview.json'),rest);
  if(job)save(join(folder,'pricewatch-input.json'),job);
}
export function preview(before,after,{sameSku=false,out,lang='en'}={}){
  const report=prepareWatch(readCSV(before),readCSV(after),{sameSku,lang});
  if(report.job)plan(report.job);
  if(out)reportAt(out,report);
  return report;
}
function policy(config){
  const {seller,until,everyHours,approveUsd,sameSku=false,feed,state,execute}=config;
  check(typeof seller==='string'&&seller.trim()&&typeof sameSku==='boolean','Specify --seller.');
  const live=execute===true;
  if(live)check(typeof approveUsd==='string'&&/^(0|[1-9]\d{0,6})\.\d{2}$/.test(approveUsd)&&Number(approveUsd)>0,'Use a positive total --approve-usd with two decimal places.');
  else check(approveUsd===undefined,'Approval requires explicit --execute.');
  check(typeof everyHours==='string'&&/^([1-9]|[1-9]\d|1[0-5]\d|16[0-8])$/.test(everyHours),'Set --every-hours to 1 through 168.');
  check(typeof until==='string'&&/^\d{4}-\d\d-\d\d$/.test(until)&&Number.isFinite(Date.parse(until))&&new Date(until).toISOString().slice(0,10)===until,'Set --until to a valid UTC date YYYY-MM-DD.');
  check(typeof feed==='string'&&feed&&lstatSync(feed).isDirectory()&&typeof state==='string'&&state.trim(),'Supply an export directory and --state.');
  return {version:1,seller,source:realpathSync(feed),sameSku,live,cap:live?Number(approveUsd.replace('.','')):0,interval:Number(everyHours)*3600000,expires:Date.parse(until)};
}
function newest(source,time){
  const files=readdirSync(source).filter(s=>snapshot.test(s)).sort();
  const file=files.at(-1);
  check(validDate(file),'Missing or invalid UTC snapshot, expected YYYYMMDDTHHMMSSZ.csv.');
  check(Date.parse(file.replace(snapshot,'$1-$2-$3T$4:$5:$6Z'))<=time,'Future snapshot. Check UTC timestamps.');
  return file;
}
function writeLedger(state,record) {
  const temp=join(state,'ledger.next');
  save(temp,record);
  renameSync(temp,join(state,'ledger.json'));
}
function summary(ledger,now){
  const remaining=ledger.terms.cap-ledger.reserved;
  const nextAt=(!ledger.terms.live||remaining)&&ledger.next<ledger.terms.expires?Math.max(now,ledger.next):null;
  return {paidEnabled:ledger.terms.live,snapshot:ledger.last,reservedUsd:usd(ledger.reserved),remainingUsd:usd(remaining),nextAt:nextAt===null?null:new Date(nextAt).toISOString()};
}
// A new agreement always starts with the latest local snapshot and no billable request.
// A second process can only resume the exact same policy and serialized ledger.
export async function watchStep(config,{clock=Date.now,request=fetch,token}={}){
  const terms=policy(config), {state,resume=false}=config;
  const now=clock();
  check(now<terms.expires,'Watch approval expired. No new run authorized.');
  if(terms.live)check(typeof token==='string'&&/^\S+$/.test(token),'Supply the buyer’s APIFY_TOKEN securely.');
  if(!resume)mkdirSync(state,{mode:0o700});
  check(lstatSync(state).isDirectory()&&realpathSync(state)!==terms.source,'Use a separate private state directory.');
  const lock=join(state,'watch.lock');
  try{mkdirSync(lock,{mode:0o700})}catch{throw Error('Watch locked. Check running processes and prior runs.');}
  try {
    if(!resume){
      const last=newest(terms.source,now);
      const csv=readCSV(join(terms.source,last));
      const b=prepareWatch(csv,csv,{sameSku:terms.sameSku});
      check(b.seller===terms.seller&&b.unchanged>0,'Baseline seller mismatch or no comparable products.');
      const initial={terms,last,hash:digest(csv),reserved:0,next:now+terms.interval,pending:null};
      writeLedger(state,initial);
      return {mode:'baseline',runStarted:false,...summary(initial,now)};
    }
    const ledger=load(join(state,'ledger.json'));
    check(JSON.stringify(ledger.terms)===JSON.stringify(terms),'Watch approval changed. Resume with the identical options.');
    check(ledger.pending===null,'Incomplete attempt. Inspect saved run IDs and Apify activity. Never retry automatically.');
    check(validDate(ledger.last)&&Number.isSafeInteger(ledger.next)&&Number.isSafeInteger(ledger.reserved)&&ledger.reserved>=0&&ledger.reserved<=terms.cap,'Invalid watch ledger.');
    if(now<ledger.next||(terms.live&&ledger.reserved===terms.cap))return {mode:'idle',runStarted:false,...summary(ledger,now)};
    const last=newest(terms.source,now);
    check(last>=ledger.last,'Missing previous snapshot. Check the export directory.');
    const before=readCSV(join(terms.source,ledger.last));
    check(digest(before)===ledger.hash,'Previously processed snapshot changed. Stop and review.');
    if(last===ledger.last){
      ledger.next=now+terms.interval;
      writeLedger(state,ledger);
      return {mode:'waiting',runStarted:false,...summary(ledger,now)};
    }
    const after=readCSV(join(terms.source,last));
    const report=prepareWatch(before,after,{sameSku:terms.sameSku});
    check(report.seller===terms.seller,'Seller outside approved scope.');
    const {count,job,maxUsd}=report;
    if(job)check(plan(job).maxUsd===maxUsd,'Quote mismatch.');
    check(!terms.live||ledger.reserved+count<=terms.cap,'Remaining budget insufficient. No partial submission.');
    check(clock()<terms.expires,'Watch approval expired.');
    const folder=join(state,last.slice(0,-4));
    reportAt(folder,report);
    let validRows=0;
    if(job&&terms.live){
      // Reserve all possible event fees before the first network request. A failed
      // request leaves the pending marker and the full reservation intact.
      ledger.reserved+=count;
      ledger.pending={last,count};
      writeLedger(state,ledger);
      let posted=0;
      const guarded=(url,init)=>{
        if(init.method==='POST'){
          check(clock()<terms.expires,'Watch expired before a batch.');
          const batch=job.batches[posted++];
          const uri=new URL(url);
          check(batch&&uri.origin==='https://api.apify.com'&&uri.pathname==='/v2/actors/cozy_upgrade~prismmarket-pricewatch/runs'&&
            init.body===JSON.stringify(batch)&&uri.searchParams.get('maxTotalChargeUsd')===usd(batch.items.length),'Unexpected submission.');
        }
        return request(url,init);
      };
      // Check the actual price, currency and row identity before releasing the next batch.
      for(const [index,batch] of job.batches.entries()){
        const {items}=batch;
        const task={actor:job.actor,count:items.length,batches:[batch]};
        const result=await execute(task,{budget:usd(items.length),directory:join(folder,'batch-'+(index+1)),token,request:guarded});
        const receipts=load(result.output);
        check(posted===index+1&&receipts.length===items.length&&receipts.every(({row},i)=>{
          const {offer,previousPrice,previousCurrency}=items[i];
          return row.ok&&row.title===offer.title&&row.price===offer.price&&row.currency===offer.currency&&
            row.previousPrice===previousPrice&&row.previousCurrency===previousCurrency&&
            row.status===(offer.price<previousPrice?'down':'up');
        }),'Incomplete or unexpected results. Inspect saved runs before any further approval.');
        validRows+=result.validRows;
      }
    }
    const completed=clock();
    const next={terms,last,hash:digest(after),reserved:ledger.reserved,next:completed+terms.interval,pending:null};
    const result={mode:'processed',runStarted:terms.live&&!!job,validRows,maxUsd,drops:report.drops,rises:report.rises,unchanged:report.unchanged,skipped:report.skipped,...summary(next,completed)};
    save(join(folder,'summary.json'),result);
    writeLedger(state,next);
    return result;
  } finally {rmdirSync(lock);}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const flag={type:'boolean'},str={type:'string'};
    const {values:v,positionals:p,tokens}=parseArgs({options:{
      'same-sku':flag,out:str,watch:flag,execute:flag,resume:flag,state:str,seller:str,'every-hours':str,'approve-usd':str,until:str
    },allowPositionals:true,tokens:true});
    check(tokens.length===p.length+Object.keys(v).length,'Supply each option only once.');
    if(!v.watch){
      check(p.length===2&&Object.keys(v).every(k=>['out','same-sku'].includes(k)),'node watch.mjs older.csv newer.csv [--same-sku] [--out new-folder]');
      const {job,rows,...quote}=preview(...p,{sameSku:v['same-sku'],out:v.out});
      console.log(JSON.stringify({mode:'offline',...quote,batches:job?.batches.length||0},null,2));
    }else{
      check(p.length===1&&v.out===undefined,'Watch one export directory. See WATCH.md.');
      const config={feed:p[0],state:v.state,seller:v.seller,approveUsd:v['approve-usd'],everyHours:v['every-hours'],
        sameSku:v['same-sku'],until:v.until,resume:v.resume,execute:v.execute};
      for(;;){
        const result=await watchStep(config,{token:config.execute?process.env.APIFY_TOKEN:undefined});
        console.log(JSON.stringify(result));
        if(!result.nextAt)break;
        config.resume=true;
        await wait(Math.max(1,Date.parse(result.nextAt)-Date.now()));
      }
    }
  }catch(e){console.error(e.message);process.exitCode=1;}
}
