// Split the immutable sequence of matched rows, without sending or storing data.
export function quickCheck(job,portion='first'){
  if(!['first','rest','all'].includes(portion)||job?.actor!=='cozy_upgrade/prismmarket-productmatch'||!Array.isArray(job.batches))throw Error('Invalid ProductMatch request.');
  const raw=job.batches.flatMap(b=>b.items);
  if(raw.length!==job.count||raw.length>1000)throw Error('Pair count mismatch.');
  const offset=portion==='rest'?Math.min(raw.length,5):0;
  const items=raw.slice(offset,portion==='first'?5:undefined).map(({a,b})=>{
    const clean=x=>{
      if(!x||typeof x.title!=='string'||!x.title.trim())throw Error('Expected title.');
      return {title:x.title,...(x.gtin&&{gtin:x.gtin}),...(x.mpn&&{mpn:x.mpn})};
    };
    return {a:clean(a),b:clean(b)};
  });
  const batches=[];
  for(let i=0;i<items.length;i+=50)batches.push({items:items.slice(i,i+50)});
  return {portion,offset,count:items.length,maxUsd:(items.length/100).toFixed(2),runStarted:false,
    job:items.length?{actor:job.actor,count:items.length,batches}:null};
}
