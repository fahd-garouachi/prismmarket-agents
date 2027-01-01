// Shared by the browser and the CLI. This module has no network or disk access.
import {prepareCatalog,readRows} from './catalog.js';

const key=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const vendors=new Set(['seller','sellerid','store','shop','merchant','vendeur','boutique','marchand']);
const variants=new Set(['color','colour','couleur','condition','etat','size','taille','capacity','capacite','storage','stockage','variant','variante','pack','packsize','quantity','quantite','format','model','modele','material','matiere','style','unit','unite','version','gender','sexe','agegroup','is_bundle','isbundle','multipack','variantid']);
const usd=n=>(n/100).toFixed(2);
const severe=/[\p{C}]|[<>@]|https?:|www\.|apify_api_|bearer\s|ghp_/iu;
function attributes(csv,tr) {
  const fail=(_line,en,fr)=>{throw Error(tr(en,fr))};
  let header,ix,ci,attrs,seller;
  const lines=new Map();
  for(const {line,cells} of readRows(csv,fail)){
    if(!header){
      header=cells.map(key);
      const columns=header.filter(h=>vendors.has(h));
      if(columns.length!==1)fail(0,'Include one seller column.','Indiquez une seule colonne seller ou vendeur.');
      ix=header.indexOf(columns[0]);
      ci=header.findIndex(k=>['currency','devise','currencycode','codedevise','monnaie','pricecurrency'].includes(k));
      if(ci<0||!header.some(k=>['price','prix','unitprice','prixunitaire','variantprice','prixdelavariante','prixvariante','saleprice'].includes(k)))
        fail(0,'Include price and currency columns.','Ajoutez les colonnes price et currency.');
      attrs=header.filter(h=>variants.has(h)).sort();
      if(new Set(attrs).size!==attrs.length)fail(0,'Duplicate variant field.','Colonne de variante répétée.');
      continue;
    }
    const label=cells[ix].normalize('NFC');
    if(!label||label.length>100||severe.test(label)||!/[a-z0-9]/i.test(key(label))||/^(?:na|none|null|unknown|inconnu|nonrenseigne)$/.test(key(label)))
      fail(0,'Invalid seller. Use a short store name or ID.','Vendeur invalide. Indiquez un nom court ou un identifiant.');
    if(seller&&seller!==label)fail(0,'Use one seller per file.','Utilisez un seul vendeur par fichier.');
    seller=label;
    lines.set(line,{currency:cells[ci].toUpperCase(),variant:JSON.stringify(attrs.map(k=>[k,cells[header.indexOf(k)].normalize('NFC')]))});
  }
  return {seller,lines};
}
export function prepareWatch(beforeCsv,afterCsv,{lang='en',sameSku=false}={}){
  const tr=(en,fr)=>lang==='fr'?fr:en;
  const paired=prepareCatalog(beforeCsv,afterCsv,{lang,sameSku});
  const old=attributes(beforeCsv,tr),current=attributes(afterCsv,tr);
  if(!old.seller||old.seller!==current.seller)throw Error(tr('Both snapshots must use the same seller.','Les deux relevés doivent concerner le même vendeur.'));
  const rows=[],items=[];
  const reasons={
    duplicate:tr('Duplicate identifier','Identifiant en double'),
    conflict:tr('Conflicting identifiers','Identifiants contradictoires'),
    no_match:tr('No counterpart','Sans équivalent'),
    invalid_title:tr('Invalid title','Titre invalide'),
    missing_id:tr('Missing identifier','Identifiant manquant'),
    invalid_id:tr('Invalid identifier','Identifiant invalide'),
    variant:tr('Title or variant changed','Titre ou variante modifié'),
    currency:tr('Missing or different currency','Devise absente ou différente'),
    price:tr('Missing or ambiguous price','Prix absent ou ambigu')
  };
  function add(a,b,issue=''){
    const left=old.lines.get(a?.line),right=current.lines.get(b?.line);
    if(!issue){
      if(a.title.normalize('NFC')!==b.title.normalize('NFC')||left.variant!==right.variant||a.sku!==b.sku||a.brand!==b.brand||a.mpn!==b.mpn||a.gtin!==b.gtin)issue='variant';
      else if(!a.currency||a.currency!==b.currency||a.currency!==left.currency||b.currency!==right.currency)issue='currency';
      else if(!(a.price>0&&b.price>0))issue='price';
    }
    const row=b||a;
    const delta=issue?null:(Math.round(b.price*100)-Math.round(a.price*100))/100;
    const status=issue?'review':delta<0?'drop':delta>0?'rise':'unchanged';
    rows.push({title:row.title,code:row.gtin||row.mpn||row.sku,before:a?.price??null,after:b?.price??null,
      currency:issue==='currency'?'':row.currency,previousCurrency:a?.currency||'',currentCurrency:b?.currency||'',
      lineBefore:a?.line??null,lineAfter:b?.line??null,status,reason:reasons[issue]||'',delta});
    if(delta!==null&&delta!==0)items.push({offer:{title:b.title,price:b.price,currency:b.currency},
      previousPrice:a.price,previousCurrency:a.currency});
  }
  for(const {left,right} of paired.pairs)add(left,right);
  for(const row of paired.unmatchedLeft)add(row,null,row.reason);
  for(const row of paired.unmatchedRight)add(null,row,row.reason);
  const batches=[];
  for(let n=0;n<items.length;n+=50)batches.push({items:items.slice(n,n+50),saveHistory:false});
  const count=items.length;
  const tally=state=>rows.filter(r=>r.status===state).length;
  return {seller:old.seller,rows,job:count?{actor:'cozy_upgrade/prismmarket-pricewatch',count,batches}:null,
    count,maxUsd:usd(count),drops:tally('drop'),rises:tally('rise'),unchanged:tally('unchanged'),skipped:tally('review'),runStarted:false};
}
