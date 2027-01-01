// Standalone browser/Node module. Matching produces candidates only. No I/O.
const maxBytes = 2 * 1024 * 1024;
const currencies = ['EUR', 'GBP', 'CAD', 'USD'];
const aliases = {
  title:['title','titre','product title','product name','nom produit','nom du produit','titre du produit','titre produit','name','nom','libellé','désignation','produit'],
  brand:['brand','manufacturer','marque','fabricant'],
  vendor:['vendor','fournisseur'],
  gtin:['gtin','gtin8','gtin12','gtin13','gtin14','ean','ean8','ean13','upc','upca','barcode','code barres','code barre','code ean','variant barcode','code barres de la variante'],
  mpn:['mpn','part number','manufacturer part number','manufacturer part no','manufacturer code','référence fabricant','réf fabricant','référence constructeur','réf constructeur','code fabricant','numéro de pièce du fabricant','variant mpn'],
  sku:['sku','variant sku','stock keeping unit','sku de la variante','ugs','ugs de la variante'],
  price:['price','prix','unit price','prix unitaire','variant price','prix de la variante','prix variante','sale price'],
  currency:['currency','currency code','devise','monnaie','code devise','price currency'],
  handle:['handle','url handle','ancre','identifiant url'],
  image:['image src','product image url','image url','url image','url de l’image du produit'],
  option1:['option1 value','valeur de l’option 1','valeur de option1'],
  option2:['option2 value','valeur de l’option 2','valeur de option2'],
  option3:['option3 value','valeur de l’option 3','valeur de option3']
};
const fold = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const field = s => fold(s).replace(/[^a-z0-9]/g,'');
const columns = new Map(Object.entries(aliases).flatMap(([k,names])=>names.map(n=>[field(n),k])));
const safeText = (s,max=512) => {
  if (!s || s.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]|<[^>]*>|https?:\/\/|www\.|^\/\/|apify_api_|ghp_|bearer\s+\S+|[\w.-]+@[\w.-]+\.[a-z]{2,}\b/i.test(s)) return '';
  return s.trim().replace(/\s+/g,' ');
};
function validGtin(s) {
  return /^(?:\d{8}|\d{12,14})$/.test(s) && !/^0+$/.test(s) &&
    [...s].reverse().reduce((sum,d,i)=>sum + Number(d)*(i%2 ? 3 : 1),0)%10===0;
}
const placeholder=s=>/^(?:na|none|unknown|null|nona|notspecified|inconnu|undefined|nonrenseigne|0+)$/.test(field(s));
const idOf = (s,mpn=false) => {
  const clean=safeText(s);
  if (!clean || placeholder(clean) || (mpn ? field(clean).length<3 : !/[\p{L}\d]/u.test(clean))) return '';
  return clean;
};

// Preserve line numbers even when a quoted Shopify description spans several lines.
export function* readRows(text,fail) {
  if(typeof text!=='string'||text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)
    fail(0,'Use a UTF-8 CSV up to 2 MiB.','Utilisez un CSV UTF-8 de 2 Mio au maximum.');
  if(/[\0\uFFFD]/.test(text)) fail(0,'Invalid UTF-8 text.','Texte UTF-8 invalide.');
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  let sep,quote=false,closed=false,line=1,start=1,cell='',cells=[];
  for(let i=0;i<=text.length;i++) {
    const ch=text[i]??'\n';
    if(quote) {
      if(ch==='"') {
        if(text[i+1]==='"'){cell+='"';i++;}
        else {quote=false;closed=true;}
      } else {
        if(ch==='\n')line++;
        cell+=ch;
      }
      continue;
    }
    if(!sep&&/[,;\t]/.test(ch))sep=ch;
    if(ch===sep||ch==='\n'){
      cells.push(cell.trim());
      if(cells.length>512)fail(start,'Too many columns.','Trop de colonnes.');
      if(ch==='\n'){
        if(cells.some(Boolean))yield {line:start,cells};
        start=++line;
        cells=[];
      }
      closed=false;cell='';
    } else if(closed){
      if(!/[ \t]/.test(ch))fail(line,'Unexpected text after quote.','Texte après un guillemet fermant.');
    } else if(ch==='"'){
      if(cell.trim())fail(line,'Unexpected quote.','Guillemet inattendu.');
      quote=true;cell='';
    } else cell+=ch;
  }
  if(quote)fail(start,'Unclosed quote.','Guillemet fermant manquant.');
}

function pricing(s,explicit,defaultCode) {
  let currency=(explicit||defaultCode).toUpperCase();
  if(!currencies.includes(currency))currency='';
  const missing=()=>({price:null,currency});
  if((explicit&&!currency)||s.length>64)return missing();
  const match=/^(EUR|GBP|USD|CAD|CA\$|C\$|US\$|€|£|\$)?\s*(\d[\d., ]*)\s*(EUR|GBP|USD|CAD|CA\$|C\$|US\$|€|£|\$)?$/.exec(s.toUpperCase().replace(/[\u00A0\u202F]/g,' '));
  if(!match||match[1]&&match[3])return missing();
  const mark=match[1]||match[3], code=({'€':'EUR','£':'GBP','CA$':'CAD','C$':'CAD','US$':'USD'})[mark]||mark;
  if(code==='$'){
    if(!['USD','CAD'].includes(currency))return missing();
  } else if(code){
    if(explicit&&currency!==code)return missing();
    currency=code;
  }
  let value=match[2].trim();
  if(/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(value))value=value.replaceAll(',','');
  else if(/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(value))value=value.replaceAll('.','');
  else if(/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/.test(value))value=value.replaceAll(' ','');
  if(!/^\d+(?:[.,]\d{1,2})?$/.test(value))return missing();
  const price=Number(value.replace(',','.'));
  return price<=1e10 ? {price,currency} : missing();
}

function parseFile(csv,currency,sameSku,lang,left) {
  const fr=lang==='fr';
  const fail=(line,en,french)=>{
    const label=fr?(left?'Catalogue A':'Catalogue B'):(left?'Catalog A':'Catalog B');
    throw Error(label+(line?(fr?', ligne ':', line ')+line:'')+' — '+(fr?french:en));
  };
  let header,records=0;
  const rows=[],handles=new Map();
  for(const {line,cells} of readRows(csv,fail)){
    if(!header){
      header=cells.map(c=>columns.get(field(c)));
      const known=header.filter(Boolean);
      if(known.length!==new Set(known).size)fail(line,'Duplicate field.','Colonne reconnue en double.');
      if(!known.includes('title'))fail(line,'A title column is required.','La colonne titre est obligatoire.');
      if(!['gtin','mpn','sku'].some(k=>known.includes(k)))fail(line,'Add a GTIN, MPN or SKU column.','Ajoutez une colonne GTIN, MPN ou SKU.');
      continue;
    }
    if(++records>1000)fail(line,'Limit each file to 1,000 data rows.','Limitez chaque fichier à 1 000 lignes de données.');
    if(cells.length!==header.length)fail(line,'Check the number of fields and delimiter.','Vérifiez le nombre de champs et le séparateur.');
    const raw=Object.create(null);
    header.forEach((key,i)=>{if(key)raw[key]=cells[i]});
    const handle=safeText(raw.handle),brand=raw.brand||raw.vendor||'';
    const options=[raw.option1,raw.option2,raw.option3].filter(o=>o&&!/^(default title|titre par d[ée]faut)$/i.test(o));
    const hasVariant=Boolean(raw.sku||raw.gtin||raw.mpn||raw.price||options.length);
    if(handle&&!raw.title&&!hasVariant&&raw.image)continue;
    if(handle&&raw.title){
      const prior=handles.get(handle);
      if(prior&&prior.title!==raw.title)fail(line,'Conflicting titles for a Shopify handle.','Titres contradictoires pour un identifiant Shopify.');
      if(prior?.brand&&brand&&fold(prior.brand)!==fold(brand))fail(line,'Conflicting brands for one handle.','Marques contradictoires pour un identifiant Shopify.');
      handles.set(handle,{title:raw.title,brand:brand||prior?.brand||''});
    }
    const ancestor=handle&&hasVariant?handles.get(handle):null;
    if(ancestor?.brand&&brand&&fold(ancestor.brand)!==fold(brand))
      fail(line,'Conflicting brands for one handle.','Marques contradictoires pour un identifiant Shopify.');
    const base=raw.title||ancestor?.title||'';
    const title=base?safeText([base,...options].join(' '),1500):'';
    const manufacturer=brand||ancestor?.brand||'';
    const rawGtin=(raw.gtin||'').replace(/[ -]/g,'');
    const row={line,title,brand:safeText(manufacturer),sku:idOf(raw.sku),mpn:idOf(raw.mpn),
      gtin:validGtin(rawGtin)?rawGtin:'',...pricing(raw.price||'',raw.currency||'',currency)};
    let reason='';
    if(!/[\p{L}\d]/u.test(title)||(!row.gtin&&!row.mpn&&(title.match(/[\p{L}\d]/gu)||[]).length<3))reason='invalid_title';
    else if((raw.gtin&&!row.gtin)||(raw.mpn&&!row.mpn)||(manufacturer&&!row.brand)||(sameSku&&raw.sku&&!row.sku))reason='invalid_id';
    rows.push({row,reason});
  }
  if(!rows.length)fail(0,'No product rows found.','Aucune ligne produit à traiter.');
  return rows;
}

// Build indices on both sides, including rejected rows with other usable IDs.
// Repeated keys are ambiguous, even if only one of the duplicates has a usable title.
function indexed(rows,sameSku) {
  const index=new Map();
  for(const entry of rows){
    const r=entry.row;
    const vals=entry.values={gtin:r.gtin?r.gtin.padStart(14,'0'):'',brand:fold(r.brand),mpn:r.mpn.toUpperCase(),sku:sameSku?r.sku:''};
    const keys=entry.keys=[];
    if(vals.gtin)keys.push(['gtin',vals.gtin]);
    if(vals.brand&&vals.mpn)keys.push(['brand_mpn',vals.brand,vals.mpn]);
    if(vals.sku)keys.push(['sku',vals.sku]);
    entry.keys=keys.map(k=>[k[0],JSON.stringify(k)]);
    for(const [,key] of entry.keys)index.set(key,index.has(key)?null:entry);
  }
  return index;
}
function link(rows,here,other) {
  for(const e of rows){
    if(e.reason)continue;
    if(!e.keys.length){e.reason='missing_id';continue;}
    const keys=e.keys.filter(([,k])=>other.has(k));
    if(e.keys.some(([,k])=>here.get(k)===null||other.get(k)===null)){e.reason='duplicate';continue;}
    if(!keys.length){e.reason='no_match';continue;}
    const match=other.get(keys[0][1]);
    if(keys.some(([,k])=>other.get(k)!==match)||Object.keys(e.values).some(k=>e.values[k]&&match.values[k]&&e.values[k]!==match.values[k])){
      e.reason='conflict';continue;
    }
    e.match=match;e.via=keys[0][0];
  }
}

export function prepareCatalog(leftCSV,rightCSV,options={}) {
  const {lang='en',currency='',sameSku=false}=options;
  if((currency!==''&&!currencies.includes(currency))||typeof sameSku!=='boolean')throw Error(lang==='fr'?'Options de rapprochement invalides.':'Invalid matching options.');
  const left=parseFile(leftCSV,currency,sameSku,lang,true), right=parseFile(rightCSV,currency,sameSku,lang,false);
  const a=indexed(left,sameSku), b=indexed(right,sameSku);
  link(left,a,b);link(right,b,a);
  const matched=e=>e.match?.match===e;
  const pairs=left.filter(matched).map(e=>({left:e.row,right:e.match.row,via:e.via}));
  const unmatched=rows=>rows.filter(e=>!matched(e)).map(e=>({...e.row,reason:e.reason||(e.match?.reason==='duplicate'?'duplicate':'conflict')}));
  const batches=[],product=({title,gtin,mpn})=>({title,...(gtin&&{gtin}),...(mpn&&{mpn})});
  for(const pair of pairs){
    if(!batches.length||batches.at(-1).items.length===50)batches.push({items:[]});
    batches.at(-1).items.push({a:product(pair.left),b:product(pair.right)});
  }
  const job={actor:'cozy_upgrade/prismmarket-productmatch',count:pairs.length,batches};
  return {pairs,unmatchedLeft:unmatched(left),unmatchedRight:unmatched(right),job,currency};
}

function csvCell(value) {
  let s=value;
  if(/^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(s))s="'"+s;
  return /[",;\t\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
}

export function pairsCsv(result) {
  const lines=['titleA,titleB,gtinA,gtinB,mpnA,mpnB'];
  for(const {left:a,right:b} of result.pairs){
    lines.push([a.title,b.title,a.gtin,b.gtin,a.mpn,b.mpn].map(csvCell).join(','));
  }
  return lines.join('\r\n')+'\r\n';
}
