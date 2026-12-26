'use strict';
// The live creator keeps its definitions inside a private IIFE. Read the
// trusted definition block, without exporting the shop or running a draft.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
function catalog(){
 const file=path.resolve(__dirname,'../../game/creator-gear.js'),source=fs.readFileSync(file,'utf8');
 const parts=source.split('  return Object.freeze({pricedMelee,itemWeight,');
 if(parts.length!==2||!parts[0].includes('const CreatorGear=(()=>')||!parts[0].includes('Object.keys(catalog)')||
    !/^[\w,]+\}\);\s*\}\)\(\);\s*$/.test(parts[1]))throw Error('Review creator catalog boundary');
 // No globals, module loader, filesystem or caller-supplied scripts.
 const code=parts[0]+'return JSON.stringify({items:Object.values(catalog),light:[...light]});})();CreatorGear;';
 const data=JSON.parse(vm.runInNewContext(code,{},{
   filename:'creator-gear definitions',timeout:500,contextCodeGeneration:{strings:false,wasm:false}
 }));
 return {...data,sha256:createHash('sha256').update(source).digest('hex')};
}
const patterns=[
 [/crossbow$/,'crossbow'],[/bow$/,'bow'],[/axe$/,'axe'],[/hammer$|^maul$/,'hammer'],
 [/club$/,'club'],[/^(spear|pike|javelin|lance|trident|dart)$/,'spear'],
 [/^(halberd|glaive)$/,'polearm'],[/^(sickle|scimitar)$/,'curve'],
 [/sword$|^dagger$|^rapier$/,'blade'],[/^(mace|morningstar)$/,'mace'],
 [/staff$/,'staff'],[/pick$/,'pick'],[/^(whip|flail|sling|blowgun|net)$/,'$1']
];
function family(item){
 if(item.shield)return 'shield';
 if(item.armor)return 'armor';
 for(const [pattern,tag] of patterns){
   const m=pattern.exec(item.type);
   if(m)return tag==='$1'?m[1]:tag;
 }
 switch(item.attack.ammo){
   case 'arrows':return 'bow';
   case 'bolts':return 'crossbow';
   case 'bullets':return 'sling';
   case 'needles':return 'blowgun';
 }
 if(item.attack.kind==='melee'&&!item.attack.special){
   if(item.attack.damageType==='piercing')return item.attack.reach>5?'spear':'blade';
   if(item.attack.damageType==='bludgeoning')return 'mace';
   if(item.attack.damageType==='slashing')return item.attack.reach>5?'polearm':'blade';
 }
}
const families=new Set([...patterns.map(x=>x[1]).slice(0,-1),'whip','flail','sling','blowgun','net']);
function inventory(data,overrides={}){
 const seen=new Set(),rows=[],excluded=[],unmapped=[];
 const isId=s=>typeof s==='string'&&s.length<=48&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(s);
 if(!overrides||Object.getPrototypeOf(overrides)!==Object.prototype)throw Error('Expected equipment override object');
 for(const item of [...data.items].sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:0)){
   const id=item.type;
   if(!isId(id)||['constructor','prototype'].includes(id)||seen.has(id))throw Error('Duplicate or invalid catalog ID '+id);
   seen.add(id);
   const count=[item.shield,item.attack,item.armor].filter(Boolean).length;
   if(!count){excluded.push(id);continue}
   if(count!==1)throw Error('Conflicting equipment slots for '+id);
   if(typeof item.name!=='string'||!/^[A-Za-z][A-Za-z0-9 -]*$/.test(item.name))throw Error('Invalid gear label');
   const o=Object.hasOwn(overrides,id)?overrides[id]:{};
   if(!o||Object.getPrototypeOf(o)!==Object.prototype||Object.keys(o).some(k=>!['family','accent','base','length'].includes(k)))
     throw Error('Unknown override for '+id);
   for(const k of ['accent','base'])if(k in o&&(typeof o[k]!=='string'||!/^#[0-9a-f]{6}$/i.test(o[k])))throw Error('Invalid override color');
   if('length' in o&&(!item.attack||!Number.isFinite(o.length)||o.length<=0))throw Error('Invalid weapon length');
   const tag=Object.hasOwn(o,'family')?o.family:family(item);
   if(!tag&&!Object.hasOwn(o,'family')){unmapped.push({id,reason:'No recognized visual family'});continue}
   const a=item.attack;
   if(a?!families.has(tag):tag!==(item.shield?'shield':'armor'))throw Error('Incompatible gear family '+id);
   if(a&&(!['melee','ranged'].includes(a.kind)||!Number.isFinite(a.die)||a.die<0))throw Error('Invalid weapon '+id);
   if('length' in o&&(!['blade','curve','bow','spear','polearm'].includes(tag)||['dart','sickle','javelin'].includes(id)))
     throw Error('No length setting for '+id);
   if('base' in o&&tag==='net')throw Error('No base setting for '+id);
   if(item.armor&&![1,2,3].includes(item.armor.category))throw Error('Invalid armor '+id);
   const meta={label:item.name,slot:a?'main':item.shield?'off':'body',kind:a?a.kind:tag,family:tag};
   if(a)Object.assign(meta,{twoHanded:!!a.twoHanded,light:data.light.includes(id)});
   rows.push({id,item,meta,art:o});
 }
 for(const id of Object.keys(overrides))if(!rows.some(x=>x.id===id))throw Error('Unused gear override '+id);
 return {rows,excluded,unmapped};
}
module.exports={catalog,inventory};
