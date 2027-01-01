// Standalone Merchant feed converter. No filesystem, DOM, URL resolution or network access.
const maxBytes=2*1024*1024;
const fields=new Set(['title','id','gtin','brand','mpn','identifier_exists','color','size','condition',
  'price','sale_price','sale_price_effective_date']);
const own=(r,k)=>Object.hasOwn(r,k);
const tidy=s=>s.trim().replace(/\s+/g,' ');

function readTable(text,add,fail){
  let separator,keys,quoted=false,closed=false,cell='',row=[];
  function finish(){
    if(!row.some(Boolean))return;
    if(!keys){
      keys=row.map(v=>v.toLowerCase().replace(/^g:/,'').replace(/ +/g,'_'));
      const used=keys.filter(k=>fields.has(k));
      if(!used.includes('title')||!used.some(k=>['gtin','id','mpn'].includes(k)))
        fail('Use a title column and id, gtin or mpn.','Ajoutez title et au moins un champ id, gtin ou mpn.');
      if(used.length!==new Set(used).size)fail('Repeated feed column.','Colonne du flux en double.');
      return;
    }
    if(row.length!==keys.length)fail('Inconsistent field count.','Nombre de champs variable.');
    const record=Object.create(null);
    keys.forEach((key,i)=>{if(fields.has(key))record[key]=row[i]});
    add(record);
  }
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n';
    if(quoted){
      if(c!=='"')cell+=c;
      else if(text[i+1]==='"'){cell+='"';i++}
      else {quoted=false;closed=true}
      continue;
    }
    if(!separator&&/[,;\t]/.test(c))separator=c;
    if(c==='\n'||c===separator){
      if(row.length>=512)fail('Too many columns.','Trop de colonnes.');
      row.push(cell.trim());cell='';closed=false;
      if(c==='\n'){finish();row=[]}
    }else if(closed){
      if(!/[ \t]/.test(c))fail('Unexpected text after closing quote.','Texte après un guillemet fermant.');
    }else if(c==='"'&&!cell){quoted=true}
    else if(c==='"'&&separator!=='\t')fail('Unexpected quote.','Guillemet inattendu.');
    else cell+=c;
  }
  if(quoted)fail('Unclosed quote.','Guillemet fermant manquant.');
  return separator==='\t'?'tsv':'csv';
}

// A bounded RSS reader. Only direct fields of rss/channel/item count.
// DTDs, custom entities, executable processing instructions and external resources are unsupported.
function readRSS(text,add,fail){
  const invalid=()=>fail('Invalid or unsupported Merchant RSS XML.','Flux RSS XML Merchant invalide ou non pris en charge.');
  const stack=[],names={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  const name=/[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?/y;
  const white=/[ \t\n]*/y;
  let p=0,root=false,channel=false,item=null;
  function take(re){
    re.lastIndex=p;
    const m=re.exec(text);
    if(!m)invalid();
    p=re.lastIndex;
    return m[0];
  }
  function decode(s){
    return s.replace(/&(?:(amp|quot|apos|lt|gt|#\d{1,8}|#x[\da-fA-F]{1,6});)?/g,(_,key)=>{
      if(!key)invalid();
      if(own(names,key))return names[key];
      const n=key[1]==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
      if((n<32&&![9,10,13].includes(n))||n>0x10ffff||(n>=0xd800&&n<=0xdfff)||n===0xfffe||n===0xffff)invalid();
      return String.fromCodePoint(n);
    });
  }
  function append(value){
    const t=stack.at(-1);
    if(t?.key)t.value+=value;
    else if((!t||stack.length<=2||t.item)&&value.trim())invalid();
  }
  function close(){
    const t=stack.pop();
    if(t.key)item[t.key]=t.value.trim();
    if(t.item){add(item);item=null}
  }
  if(text.startsWith('<?xml')){
    take(/<\?xml\s+version\s*=\s*(?:"1\.0"|'1\.0')(?:\s+encoding\s*=\s*(?:"utf-8"|'utf-8'))?(?:\s+standalone\s*=\s*(?:"(?:yes|no)"|'(?:yes|no)'))?\s*\?>/iy);
  }
  while(p<text.length){
    if(text[p]!=='<'){
      const end=text.indexOf('<',p);
      const raw=text.slice(p,end===-1?text.length:end);
      if(raw.includes(']]>'))invalid();
      append(decode(raw));p+=raw.length;continue;
    }
    if(text.startsWith('<!--',p)){
      const end=text.indexOf('--',p+4);
      if(end<0||text[end+2]!=='>')invalid();
      p=end+3;continue;
    }
    if(text.startsWith('<![CDATA[',p)){
      const end=text.indexOf(']]>',p+9);
      if(end<0||!stack.length)invalid();
      append(text.slice(p+9,end));p=end+3;continue;
    }
    if(text.startsWith('<!',p)||text.startsWith('<?',p))invalid();
    p++;
    if(text[p]==='/'){
      p++;
      const end=take(name);take(white);
      if(stack.at(-1)?.name!==end||text[p++]!=='>')invalid();
      close();continue;
    }
    if(stack.length>=32||stack.at(-1)?.key)invalid();
    const tag=take(name),attrs=Object.create(null);
    let count=0;
    for(;;){
      const space=take(white);
      if(text[p]==='>'||text[p]==='/')break;
      if(!space||++count>64)invalid();
      const attr=take(name);
      if(own(attrs,attr)||(stack.length&&attr==='xmlns:g'))invalid();
      take(white);
      if(text[p++]!=='=')invalid();
      take(white);
      const quote=text[p++];
      if(quote!=="'"&&quote!=='"')invalid();
      const end=text.indexOf(quote,p);
      if(end<0)invalid();
      const raw=text.slice(p,end);
      if(raw.includes('<'))invalid();
      attrs[attr]=decode(raw);p=end+1;
    }
    const empty=text[p]==='/';
    if(empty)p++;
    if(text[p++]!=='>')invalid();
    const frame={name:tag};
    if(!stack.length){
      if(root||tag!=='rss'||attrs['xmlns:g']!=='http://base.google.com/ns/1.0'||
         (own(attrs,'version')&&attrs.version!=='2.0'))invalid();
      root=true;
    }else if(stack.length===1){
      if(channel||tag!=='channel')invalid();
      channel=true;
    }else if(tag==='item'){
      if(stack.length!==2)invalid();
      item=Object.create(null);frame.item=true;
    }else if(stack.at(-1).item){
      const key=tag.startsWith('g:')?tag.slice(2):tag==='title'?'title':'';
      if(fields.has(key)){
        if(own(item,key))fail('Repeated product field in XML.','Champ produit répété dans le XML.');
        frame.key=key;frame.value='';
      }
    }
    stack.push(frame);
    if(empty)close();
  }
  if(stack.length||!root||!channel)invalid();
  return 'xml';
}

function amount(v){
  const m=/^(\d{1,11}(?:[.,]\d{1,2})?)\s+(EUR|USD|CAD|GBP)$/i.exec(v||'');
  if(!m)return null;
  const price=Number(m[1].replace(',','.'));
  return price>0&&price<=1e10?{price,currency:m[2].toUpperCase()}:null;
}
function instant(raw,end){
  const m=/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?(?:Z|([+-])(\d{2}):?(\d{2}))?)?$/.exec(raw);
  if(!m)return NaN;
  const [,y,mo,d,h='00',mi='00',s='00',sign,oh='00',om='00']=m;
  if(+y<1000||+h>23||+mi>59||+s>59||+oh>14||+om>59||(+oh===14&&+om))return NaN;
  const t=Date.UTC(+y,+mo-1,+d,+h,+mi,+s);
  if(new Date(t).toISOString().slice(0,10)!==raw.slice(0,10))return NaN;
  const precision=m[4]===undefined?86400000:m[6]===undefined?60000:1000;
  return t-(sign==='-'?-1:1)*(Number(oh)*60+Number(om))*60000+(end?precision-1:0);
}
function effective(r,now){
  const base=amount(r.price);
  if(!base)return null;
  const range=r.sale_price_effective_date;
  if(!r.sale_price)return range?null:base;
  if(range){
    if(range.length>100)return null;
    const dates=range.split('/');
    if(dates.length!==2)return null;
    const start=instant(dates[0],false),end=instant(dates[1],true);
    if(!(start<=end))return null;
    if(now<start||now>end)return base;
  }
  const sale=amount(r.sale_price);
  return sale&&sale.currency===base.currency&&sale.price<base.price?sale:null;
}
function validGTIN(code){
  return /^(?:\d{8}|\d{12,14})$/.test(code)&&!/^0+$/.test(code)&&
    [...code].reverse().reduce((sum,d,i)=>sum+Number(d)*(i%2?3:1),0)%10===0;
}
const dangerous=s=>/^[\s\p{C}]*[=+\-@＝＋－＠]/u.test(s);
const escape=s=>'"'+(dangerous(s)?"'":'')+s.replaceAll('"','""')+'"';

export function convertMerchant(text,{lang='en',now=Date.now()}={}){
  const fail=(en,fr)=>{throw Error(lang==='fr'?fr:en)};
  if(!Number.isFinite(now))fail('Invalid comparison date.','Date de comparaison invalide.');
  const sizeOK=t=>typeof t==='string'&&t.length<=maxBytes&&new TextEncoder().encode(t).length<=maxBytes;
  if(!sizeOK(text))fail('Use a UTF-8 feed up to 2 MiB.','Utilisez un flux UTF-8 de 2 Mio au maximum.');
  if(/[\0-\x08\x0B\x0C\x0E-\x1F\uD800-\uDFFF\uFFFD-\uFFFF]/u.test(text))
    fail('Invalid text or encoding.','Texte ou encodage invalide.');
  // Trimming the entire file would delete empty final TSV fields.
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const lines=['title,brand,gtin,mpn,sku,price,currency'];
  let missingPrice=0,missingId=0;
  function add(row){
    if(lines.length>1000)fail('Limit the feed to 1,000 products.','Limitez le flux à 1 000 produits.');
    const value=(k,max=512)=>{
      const s=tidy(row[k]||'');
      if(s.length>max||/[\u202a-\u202e\u2066-\u2069]|<[^>]*>|https?:\/\/|www\.|^\/\/|apify_api_|ghp_|bearer\s+\S+|[\w.-]+@[\w.-]+\.[a-z]{2,}\b/i.test(s))
        fail('Check product fields for markup, links, private data or excessive length.','Vérifiez les balises, les liens, les données privées et la longueur des champs produit.');
      return s;
    };
    let title=value('title',1500);
    if(!/[\p{L}\d]/u.test(title))fail('A product title is missing.','Un titre de produit est manquant.');
    for(const k of ['color','size','condition']){
      const option=value(k);
      if(k==='condition'&&option.toLowerCase()==='new'&&/\b(?:neuf|neuve)\b/i.test(title))continue;
      if(option&&!(' '+title.toLowerCase()+' ').includes(' '+option.toLowerCase()+' '))title+=' '+option;
    }
    if(title.length>1500)fail('Product title too long.','Titre de produit trop long.');
    const brand=value('brand'),mpn=value('mpn'),sku=value('id');
    const rawGtin=value('gtin'),gtin=rawGtin.replace(/[ -]/g,'');
    if([brand,mpn,sku].some(dangerous))fail('Unsafe product identifier.','Identifiant produit non sûr.');
    const invalid=Boolean(rawGtin&&!validGTIN(gtin))||/^(?:false|no|0|non)$/i.test(row.identifier_exists||'');
    if(invalid||(!gtin&&(!brand||!mpn)))missingId++;
    const price=effective(row,now);
    if(!price)missingPrice++;
    lines.push([title,brand,invalid?'':gtin,invalid?'':mpn,invalid?'':sku,price?price.price.toFixed(2):'',price?.currency||''].map(escape).join(','));
  }
  const format=text.trimStart().startsWith('<')?readRSS(text.trimStart(),add,fail):readTable(text,add,fail);
  if(lines.length===1)fail('No products in feed.','Aucun produit dans le flux.');
  const csv=lines.join('\r\n')+'\r\n';
  if(!sizeOK(csv))fail('Converted CSV exceeds 2 MiB. Split your feed.','CSV converti de plus de 2 Mio. Divisez le flux.');
  return {csv,count:lines.length-1,format,missingPrice,missingId};
}
