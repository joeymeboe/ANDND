'use strict';
// Only reviewed local, pure game modules. No releases, deployed artifacts, clients, sockets or player data.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=process.cwd(),file=p=>path.resolve(root,p),load=p=>require(file(p));
const runtime=load('campaign/game-runtime.cjs'),C=runtime.Characters,K=C.house43.creator;
const combat=load('game/expedition65/combat.js'),party=load('game/party73.js'),options=load('game/optional-rules.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=p=>fs.readFileSync(file(p),'utf8');
const write=(p,v)=>fs.writeFileSync(file('private/architecture-audit/'+p),JSON.stringify(v,null,1)+'\n',{mode:0o600});
function actor(cls,id,variant={}){
 const d=K.defaults(cls);Object.assign(d.picks,variant);return K.adjust(d);
}
function roster(hero,ally,level=5,values={},variant={}){
 // The client enables the creator preview during assembly. The host adds award authorization, supplied explicitly.
 const fixture={...C,growth:{...C.growth,apply(a,s){return advance(a,s)}}};
 Object.assign(globalThis,{Characters:fixture,Combat65:combat,OptionalRules:options});
 try{return party.profiles({...actor(hero,'hero',variant.hero),ally:actor(ally,'ally',variant.ally)},{v:1,values},{},level)}
 finally{for(const name of ['Characters','Combat65','OptionalRules'])delete globalThis[name]}
}
function advance(a,s){return C.growth.apply(a,s,{level:a.level,queue:[{actor:a.id,level:s.level,cause:'fixture'}]})}
const classes=Object.keys(K.classes),slots=['hero','ally'];
const inputs=['AGENTS.md','private/architecture-audit/2.1/rules.json','game/creator-rules.js','game/creator-classes.js','game/house-choices43.js','game/creator-growth43.js','game/creator-spells43.js','game/creator-martial43.js','game/creator-caster43.js','game/mystic10.js','game/mystic-orders10.js','game/spell-data.js','game/optional-rules.js','game/party73.js','game/party73-house.js','game/party73-cards.js','game/party73-pugilist.js','game/expedition65/combat.js','campaign/game-runtime.cjs','campaign/mystic10/powers-rules.cjs',...fs.readdirSync(file('campaign/adventures')).map(x=>'campaign/adventures/'+x+'/manifest.json')];
function build(){
 const pins=Object.fromEntries(inputs.map(x=>[x,sha(read(x))]));
 const fields=[],cases=[],failures=[],holds={},grants=new Set(),sourceRows=[];
 function compare(raw,visible,cls,level,variant){
   const exposed=new Map(visible.fields.map(f=>[f.id,f]));
   for(const f of raw.fields){
     const v=exposed.get(f.id),all=Object.keys(f.options||{});
     for(const key of all){
       const reason=!v?'hidden':v.locked||v.disabled?.[key]||(!Object.hasOwn(v.options,key)?'filtered':null);
       fields.push({cls,level,variant,group:f.group,id:f.id,key,count:f.count,reason});
       if(reason)holds[reason]=(holds[reason]||0)+1;
     }
   }
 }
 for(const cls of classes){
   const d=K.defaults(cls),variants=[{}];
   for(const f of K.options(d).fields){
     if(f.count===1&&/(mystic-order|subclass|domain|patron|dragon|origin-cantrip)/.test(f.id))
       for(const id of Object.keys(f.options))if(!f.disabled?.[id]&&id!==d.picks[f.id]?.[0])variants.push({[f.id]:[id]});
   }
   for(const variant of variants)for(const slot of slots){
     const tag=Object.values(variant).flat()[0]||'default';let level=1;
     try{
       const current=actor(cls,slot,variant);
       if(slot==='hero')compare(C.creator2.options(current),K.options(current),cls,1,tag);
       let a=K.actor(current,slot);
       for(;level<=5;level++){
         if(level>1){
           const plan=C.house43.level(a,level);
           if(slot==='hero')compare(C.growth.options(a,level,plan.picks),plan,cls,level,tag);
           a=advance(a,{level,picks:plan.picks});
         }
         const p=C.profile(a),m=p.mystic;
         const earned={actions:p.actions,features:p.features,cantrips:a.cantrips,prepared:a.prepared,learned:a.learned,rituals:p.rituals,
             innate:p.innate,alwaysPrepared:a.alwaysPrepared,talents:m?.learning.talents,disciplines:m?.learning.disciplines,
             modes:m?.powers.flatMap(x=>x.supported.map(k=>x.id+'/'+k)),subclass:[a.subclass].filter(Boolean)};
         const ids=[...new Set(Object.values(earned).flat().filter(x=>typeof x==='string'))];
         ids.forEach(x=>grants.add(x));
         const sheet=party.sheetFrom(a,p,options.defaults().values,a.advances||[]);
         const held=combat.unavailable({...a,sheet});
         const inactive=ids.filter(x=>C.house43.inactive(x,a.subclass));
         cases.push({cls,slot,level,variant:tag,earned,resources:p.resourceLimits,slots:p.maxSlots,held,inactive,
           omittedFromProjection:Object.keys(earned).filter(k=>earned[k]?.length&&!Object.hasOwn(sheet,k)),
           droppedModes:m?.powers.flatMap(x=>x.held.map(k=>[x.id,k])),limits:m?.limit});
       }
     }catch(e){failures.push({cls,slot,level,variant:tag,error:e.name,message:e.message.slice(0,125)})}
   }
 }
 const raw=read('game/mystic10.js').match(/const data=(\{.*\});/);
 const mystic=raw?JSON.parse(raw[1]):null;
 if(mystic)for(const [i,t] of mystic.modes.entries())for(const [id,flags] of Object.entries(t))
   for(const kind of ['supported','held'])for(const mode of flags[kind]||[])sourceRows.push({level:i+1,id,kind,mode});
 const spells=[...read('game/spell-data.js').matchAll(/\bid:\s*'([\w-]+)'\s*,\s*name:\s*'[^'\n]+'\s*,\s*level:\s*(\d+)\s*,\s*action:\s*'([^']+)'\s*,\s*range:\s*'([^']+)'/g)].map(m=>({id:m[1],rank:+m[2],action:m[3],range:m[4]}));
 const exp={pins,classes,slots,contexts:['creation','earned','preparation','before combat','legal current target','invalid target','depleted','short rest','long rest','condition','pending choice','offline','replay','mirror','migration','conflict'],
  campaigns:inputs.filter(x=>x.endsWith('/manifest.json')).map(x=>{const {id,reader}=JSON.parse(read(x));return {id,reader}}),
  options:options.catalog.map(x=>({id:x.key,base:x.default,allowedByPartyProfiles:party.optionKeys.includes(x.key)})),
  variants:['open-field.1','LocalAdventure','ready party','legacy','new standard-2014 v1/v2','linked departure'],
  rules:['Actor must own an available grant. Apply legal target, timing, condition, component and remaining resource checks. Stored-only grants fail parity.',
    'House policy disabled and expedition unavailable are observations, never the denominator or evidence of lawful restrictions.',
    'Spell slots, permitted source classes, real inventory, concentration and range require source-specific review. Neither a label nor a name match proves execution.'],
  counts:{classes:classes.length,profiles:cases.length,choices:fields.length,uniqueChoices:new Set(fields.map(f=>f.key)).size,grants:grants.size,
    heldCases:cases.filter(x=>x.held.length).length,inactiveCases:cases.filter(x=>x.inactive.length).length,holds,failures:failures.length,modes:sourceRows.length,spellRows:spells.length},
  limits:['Creation and growth choices are conditional on visited paths, not all permutations. Levels 1–5 from creator. Higher progression and alternative history are open.',
    'Two slots use the same creation fields, checked through both generated actors. Variants include accessible order and other one-choice branches. Missing class/source declarations require further independent evidence.',
    'Mode grants and held flags include explicit source tables. Spell metadata is partial. Need resolution evidence and independent cost, target, timing and condition adjudication for each mode.'],
  status:'provisional',fields,cases,failures,sourceRows,spells};
 write('3.1/expected.json',exp);console.log(exp.counts,failures.slice(0,2));
}
if(require.main===module)build();
module.exports={read,write,load,roster,advance,actor,combat,party,options,K,C,classes,slots,sha};
