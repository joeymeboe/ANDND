'use strict';
// N136, extended from N126 — public, in-memory character rules and public reader inventory only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),load=f=>require(path.join(root,f+'.cjs'));
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const unit=process.argv[2];
assert(/^[a-z][a-z0-9-]+$/.test(unit||''),'Expected an unused overnight evidence name');
const dir=path.join(root,'evidence/production/spells/overnight',unit);
const out=(name,s)=>fs.writeFileSync(path.join(dir,name),s+'\n',{flag:'wx'});
const {Characters:C}=load('campaign/game-runtime'),H=C.house43,K=H.creator;
const catalog=load('campaign/spell-build/compile').catalog().library.entries,ids=new Set(catalog.map(x=>x.id));
const inventory=load('campaign/magic-spells-readers').inventory();
const playable=new Set(inventory.filter(x=>x.status==='playable').map(x=>x.id));
assert(playable.has('lightning-lure')&&playable.has('chaos-bolt'),'Needs integrated N118');
const sorted=a=>[...new Set(a)].sort(),has=(x,k)=>Object.hasOwn(x,k);
const source=read('campaign/session-desktop40.cjs');
// Read only literal release tables and ordered cutoffs. Abort on any unfamiliar shape.
const routeHolds={'ceremony-paladin':['ceremony','paladin']};
const withheldFor=(keys,id,cls)=>keys.some(k=>k===id||routeHolds[k]?.[0]===id&&routeHolds[k][1]===cls);
const table=(key,parents=[])=>{
 assert(!parents.includes(key),'Circular release table');
 const match=source.match(new RegExp('const '+key+'=\\[([^\\]]+)\\]'));
 assert(match,key);
 return match[1].split(',').flatMap(item=>{
   if(/^\.\.\.\w+$/.test(item))return table(item.slice(3),parents.concat(key));
   assert(/^'[a-z0-9-]+'$/.test(item),item);
   const id=item.slice(1,-1);
   assert(ids.has(id)||Object.hasOwn(routeHolds,id),id);
   return [id];
 });
};
const appVersion=Number(read('android/AndroidManifest.xml').match(/android:versionCode="(\d+)"/)[1]);
const bands=source.match(/heldSpells:(parseInt\(name.*?)(?=\})/)[1].split(':');
assert.equal(bands.pop(),'[]');
const held={current:[]};
let lower=62,previous;
for(const expr of bands){
 const [,cutoff,key]=expr.match(/^parseInt\(name\.slice\(7\),10\)<(\d+)\?(\w+)$/)||[];
 assert(Number(cutoff)>lower&&Number(cutoff)<=appVersion,expr);
 const excluded=table(key);
 assert.equal(new Set(excluded).size,excluded.length);
 if(previous)assert(excluded.every(id=>previous.includes(id)),expr);
 held['from'+(lower===62?60:lower)]=excluded;
 previous=excluded;
 lower=Number(cutoff);
}
assert(source.includes("name.startsWith('release57')?[...newSpells,...added]:added"));
assert.deepEqual(held.from60,table('added'));
held.release57=[...table('newSpells'),...held.from60];
assert(source.includes("heldSpells:[...newSpells,...added,'darkvision','prayer-of-healing']"));
held.legacy=[...held.release57,'darkvision','prayer-of-healing'];
const classes=Object.keys(K.classes),rows=new Map(),rejected=[],blocked=new Map();
const options=f=>Object.keys(f?.options||{}).filter(k=>k!=='none'&&!has(f.disabled||{},k));
const field=(plan,id)=>plan.fields.find(f=>f.id===id);
const spell=f=>f.group==='Spells'||f.id==='class-nature-cantrip';
const put=(cls,id,n,via,status,route='')=>{
 if(!ids.has(id))return;
 const k=[id,cls,n,via,status].join('/');
 if(!rows.has(k))rows.set(k,{id,cls,n,via,status,route});
};
function noteDisabled(f){
 for(const [id,reason] of Object.entries(f.disabled||{}))if(ids.has(id)){
   if(!blocked.has(id))blocked.set(id,new Set());
   blocked.get(id).add(reason);
 }
}
const active=(a,id)=>a.cantrips.includes(id)||a.prepared.includes(id);
function inspect(a,n,id,via,route){
 const mode=active(a,id)?'active':a.rituals?.includes(id)?'ritual':a.nextPrepared?.includes(id)?'rest':a.learned.includes(id)?'book':null;
 if(mode)put(a.cls,id,n,via,mode,route);else throw Error('Unmatched '+a.cls+' '+via+' '+id);
}
function automatic(a,n,prior,route){
 for(const id of a.alwaysPrepared||[])if(!prior?.alwaysPrepared?.includes(id))inspect(a,n,id,'automatic',route);
 for(const id of a.cantrips)if(!prior?.cantrips.includes(id)&&!Object.values(n===1?a.picks:a.advances.at(-1).picks).flat().includes(id))inspect(a,n,id,'bonus',route);
 const p=C.profile(a);
 for(const id of p.innate||[])if(!prior||!C.profile(prior).innate?.includes(id))put(a.cls,id,n,'innate','innate',route);
}
function attempt(key,fn){try{return fn()}catch(e){rejected.push(key+' · '+e.message);return null}}
const changed=(d,picks)=>K.adjust({...d,picks:{...d.picks,...picks}});
const gate=(a,n,picks)=>H.level(a,n,picks);
function apply(a,n,plan){
 const step={level:n,picks:plan.picks};H.checkAdvance(a,step);
 return C.growth.apply(a,step,{level:a.level,queue:[{level:n,cause:'synthetic-'+n}]});
}
const growthContexts=[];
function grow(a,n,picks,route,onlyGear=false){
 const cls=a.cls,plan=gate(a,n,picks);
 const next=apply(a,n,plan);
 if(!onlyGear)automatic(next,n,a,route);
 for(const f of plan.fields.filter(f=>spell(f)&&!f.id.endsWith('-replace'))){
   noteDisabled(f);
   const set=options(f).filter(id=>ids.has(id));
   if((!onlyGear||route==='silver-25')&&set.some(id=>withheldFor(held.legacy,id,cls)))growthContexts.push({a,n,picks,field:f.id,set});
   for(const id of set){
     if(onlyGear&&!priced.has(id))continue;
     if(rows.has([id,cls,n,f.id,'active'].join('/')))continue;
     const key=[cls,n,route,f.id,id].join('/');
     attempt(key,()=>{
       const choose={...plan.picks,[f.id]:[id,...plan.picks[f.id].filter(k=>k!==id)].slice(0,f.count)};
       const result=gate(a,n,choose);
       assert(result.picks[f.id]?.includes(id),'selection repaired');
       const built=apply(a,n,result);
       inspect(built,n,id,f.id,route);
     });
   }
 }
 return next;
}
const priced=new Set(['chromatic-orb','identify','protection-from-evil-and-good','illusory-script','ceremony']);
function create(d,route,gear=false){
 const cls=d.cls,first=K.actor(d),plan=K.options(d);
 if(!gear)automatic(first,1,null,route);
 for(const f of plan.fields.filter(spell)){
   noteDisabled(f);
   for(const id of options(f).filter(id=>ids.has(id))){
     if(gear&&!priced.has(id))continue;
     if(rows.has([id,cls,1,f.id,'active'].join('/')))continue;
     attempt([cls,route,1,f.id,id].join('/'),()=>{
       const picks={[f.id]:[id,...d.picks[f.id].filter(k=>k!==id)].slice(0,f.count)};
       if(f.id==='class-book')picks['class-prepared']=[id];
       const picked=changed(d,picks);
       assert(picked.picks[f.id].includes(id),'selection repaired');
       inspect(K.actor(picked),1,id,f.id,route);
     });
   }
 }
 const second=grow(first,2,{},route,gear);
 if(!second||gear)return;
 const p=gate(second,3,{});
 const branch=p.fields.find(f=>['growth-subclass','growth-land'].includes(f.id));
 const variants=branch?options(branch).map(x=>({[branch.id]:[x]})):[{}];
 if(cls==='warlock')variants.push({'growth-invocations':['book-of-ancient-secrets','armor-of-shadows']});
 for(const picks of variants)attempt(cls+'/3/'+route+'/'+JSON.stringify(picks),()=>grow(second,3,picks,[route,...Object.values(picks).flat()].filter(Boolean).join('+')));
 if(cls==='warlock')for(const [key,id] of Object.entries({'eldritch-sight':'detect-magic','fiendish-vigor':'false-life','armor-of-shadows':'mage-armor'})){
   const o=gate(first,2,{'growth-invocations':[key]});
   if(o.picks['growth-invocations'].includes(key)&&C.profile(apply(first,2,o)).features.includes(key))put(cls,id,2,'invocation','active',key);
 }
}
for(const cls of classes){
 const d=K.defaults(cls),paths=options(field(K.options(d),'class-subclass'));
 for(const p of paths.length?paths:[''])attempt(cls+'/'+p,()=>create(p?changed(d,{'class-subclass':[p]}):d,p));
}
// Legal rolled-funds fixtures for otherwise disabled components.
for(const [cls,gear] of [['sorcerer','diamond-50'],['wizard','diamond-50'],['wizard','pearl-100'],['bard','pearl-100'],['tarocchi','pearl-100'],
 ...(source.includes("'ceremony-paladin'")?[["paladin","silver-25"]]:[]),['cleric','silver-25'],['cleric','holy-water'],['wizard','holy-water'],['warlock','holy-water'],['paladin','holy-water'],
 ...['wizard','bard','warlock'].map(cls=>[cls,'lead-based-ink'])]){
 const d=K.defaults(cls),p={'gear-mode':['funds'],...K.rollFunds(cls,()=>4),'gear-buy-1':[gear]};
 if(gear==='silver-25')Object.assign(p,{'gear-buy-2':['vial'],'gear-buy-3':['water']});
 if(gear==='lead-based-ink')['paper','pen','dagger',...(cls==='wizard'?['book']:[])].forEach((v,i)=>p['gear-buy-'+(i+2)]=[v]);
 if(gear==='holy-water'&&d.picks['gear-guard'])p['gear-guard']=['none'];
 if(gear==='pearl-100')p['gear-buy-2']=['components'];
 if(cls==='wizard'&&gear==='pearl-100')p['gear-buy-3']=['book'];
 const paid=changed(d,p);
 if(K.actor(paid).inventory.some(t=>t.type===gear))attempt(cls+'/'+gear,()=>create(paid,gear,true));
}
// Origin and optional feat grants are a different funding path. A Fighter
// isolates the origin from any class spell list. Do not multiply by class.
const origins=new Map();
function origin(d,label){
 const a=K.actor(d,'hero',{racialFeat:true}),p=C.profile(a);
 const add=(id,source)=>{if(!origins.has(id))origins.set(id,new Set());origins.get(id).add(source)};
 for(const id of p.innate||[])add(id,label);
 for(const item of a.racialAward?.uses||[])add(item.spell,label+' (grant)');
}
const fighter=K.defaults('fighter');
const elf=(subrace,extras={})=>changed({...fighter,origin:'Elf'},{'origin-subrace':[subrace],...extras});
for(const race of ['Tiefling','Gnome'])origin(K.adjust({...fighter,origin:race}),race);
origin(elf('Drow'),'Drow');
for(const id of options(field(K.options(elf('High')),'origin-cantrip')))
 origin(elf('High',{'origin-cantrip':[id]}),'High Elf');
origin(elf('High',{'origin-fey-teleportation':['int']}),'Fey Teleportation');
origin(elf('Drow',{'origin-drow-high-magic':['detect-magic']}),'Drow High Magic');
const wood=read('game/racial-feat10.js').match(/const cantrips=({[^}]+})/)[1];
for(const [id] of Object.entries(require('node:vm').runInNewContext('('+wood+')'))){
 const d=elf('Wood',{'gear-mode':['funds'],...K.rollFunds('fighter',()=>4),'gear-buy-1':['components'],'gear-buy-2':['club'],'origin-wood-magic':[id]});
 if(d.picks['origin-wood-magic']?.includes(id))origin(d,'Wood Elf Magic');
}
const data=[...rows.values()];
const registered=new Set(load('campaign/spell-build/bind').ids);
const extra=sorted([...registered,...playable,...origins.keys()].filter(id=>!ids.has(id)));
const absent=sorted([...ids].filter(id=>!registered.has(id)));
const byId=new Map();
for(const r of data){if(!byId.has(r.id))byId.set(r.id,[]);byId.get(r.id).push(r)}
const byReader={},holds=[];
for(const [group,withheld] of Object.entries(held)){
 const suppressed=new Set(),survived=new Set();
 for(const {a,n,picks,field:key,set} of growthContexts){
   const f=field(H.level(a,n,picks,withheld),key),enabled=options(f);
   for(const id of set)if(withheldFor(withheld,id,a.cls)){
     (enabled.includes(id)?survived:suppressed).add([id,a.cls,n].join('/'));
   }
 }
 byReader[group]={withheld:withheld.filter(id=>ids.has(id)),classHolds:withheld.filter(key=>Object.hasOwn(routeHolds,key)),disabledGrowth:sorted(suppressed),leaks:sorted(survived)};
 holds.push(...survived);
}
// A mode can be missing from the inventory despite an operative optional feat.
// These are bounded exceptions, never general class grants.
const ability=read('campaign/session-powers43.cjs'),personal=read('campaign/personal-flames11.cjs');
const version=Number(read('campaign/dm-house43.cjs').match(/const readerVersion=(\d+)/)[1]);
assert(version>=11&&ability.includes('flames?.collect(E,s,emit)')&&personal.includes("id==='control-flames'"));
assert(ability.includes("const id='dispel-magic'")&&ability.includes('a.resources[dispel.pool]--'));
const exceptions={
 'control-flames':'Wood Elf Magic, extinguish own torch or candle',
 'dispel-magic':'Drow High Magic, end one permitted personal buff',
 'misty-step':'Fey Teleportation, tactical board only'
};
for(const k of Object.keys(exceptions))assert(origins.has(k),k);
const unlisted=Object.keys(exceptions).filter(id=>!playable.has(id));
const scan=fs.readdirSync(path.join(root,'campaign')).filter(f=>/^(personal-|session-|dm-house).*\.cjs$/.test(f));
const mentions={};
for(const name of scan){
 const src=read('campaign/'+name);
 for(const [,k] of src.matchAll(/'([a-z-]+)'/g))
   if(ids.has(k)&&!playable.has(k))(mentions[k]??=new Set()).add(name);
}
const review=Object.fromEntries(Object.entries(mentions).map(([k,v])=>[k,sorted(v)]));
const lines=[['id','rank','class','level','field','result','example','inventory','reader_holds']];
const matrix=[],gaps={},registry=[];
const groups={};
const mark=(arr,cls)=>sorted(arr.map(r=>r[cls])).join(', ');
for(const {id,level,classes:lists=[]} of catalog){
 const own=byId.get(id)||[],raw=inventory.filter(x=>x.id===id);
 const modes=sorted(raw.filter(x=>x.status==='playable').map(r=>r.mode));
 const access=n=>own.filter(r=>r.n===n),ready=n=>access(n).filter(r=>['active','ritual'].includes(r.status));
 const starts=mark(ready(1),'cls'),award=mark(ready(2),'cls'),end=mark(ready(3),'cls');
 const later=sorted(own.filter(r=>['book','rest'].includes(r.status)).map(r=>r.cls+'@'+r.n+':'+r.status));
 const originsList=sorted(origins.get(id)||[]);
 const status=!registered.has(id)?'unregistered':!modes.length?
   (own.length?'automatic-grant-no-route':originsList.length?'origin-without-general-route':blocked.has(id)?'disabled-choice':level>2?'above-slot-cap':'no-class-choice'):
   starts?'creation':award?'award-2':end?'end-only':later.length?'deferred-only':'no-class-witness';
 (groups[status]??=[]).push(id);
 const missing=(!modes.length||!starts&&!award)&&!has(exceptions,id);
 if(missing)(gaps[status]??=[]).push(id);
 for(const r of own)lines.push([id,level,r.cls,r.n,r.via,r.status,r.route,modes.length?'listed':'no cast',
    r.via.startsWith('growth-')?Object.keys(held).filter(g=>withheldFor(held[g],id,r.cls)).join('|'):'']);
 const detail={id,rank:level,status,exception:exceptions[id]||null,listed:modes,printedClasses:lists,origins:originsList,blocked:sorted(blocked.get(id)||[]),
   witnesses:own.map(({id,...r})=>r)};
 registry.push(detail);
 if(modes.length||own.length||originsList.length)matrix.push([id,level,status,starts,award,end,later.join(', '),exceptions[id]||originsList.join(', ')]);
}
const counts=Object.fromEntries(Object.entries(groups).map(([id,a])=>[id,a.length]));
const summary={appVersion,version,exceptions,unlisted,review,earlyClass:counts.creation+counts['award-2'],noEarlyEvidence:Object.values(gaps).flat().length,catalog:ids.size,registered:registered.size,inventory:playable.size,classes,witnesses:data.length,counts,extra,absent,rejected,holds};
console.log(JSON.stringify(summary).slice(0,820));
console.log(Object.fromEntries(Object.entries(groups).filter(([k])=>['award-2','end-only','deferred-only','no-class-witness','no-class-choice'].includes(k))));
const classView={};
for(const cls of classes){
 const matched=data.filter(r=>r.cls===cls);
 const states=(n,states)=>sorted(matched.filter(r=>r.n===n&&states.includes(r.status)&&playable.has(r.id)).map(r=>r.id));
 const ready=n=>states(n,['active','ritual']);
 const first=ready(1),second=ready(2).filter(id=>!first.includes(id)),last=ready(3).filter(id=>![...first,...second].includes(id));
 const deferred=n=>states(n,['rest','book']).filter(id=>![...first,...second,...(n===3?last:[])].includes(id));
 classView[cls]={first,second,last,rest2:deferred(2),rest3:deferred(3),unlisted:sorted(matched.filter(r=>!playable.has(r.id)).map(r=>r.id))};
}
const csv=rows=>rows.map(arr=>arr.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\n');
const json=(file,x)=>out(file+'.json',JSON.stringify(x,null,2));
lines.splice(1,lines.length-1,...lines.slice(1).sort((a,b)=>a.join('/').localeCompare(b.join('/'),'en')));
fs.mkdirSync(dir);
out('class-access.csv',csv(lines));
json('results',{summary,byReader,classView,gaps,registry});
const markdownTable=(head,body)=>[head,head.map(()=> '---'),...body].map(r=>'| '+r.map(x=>x===''?'—':x).join(' | ')+' |').join('\n');
out('classes.md',['# Earliest class choices','',
 'Each spell appears at the earliest active step for that class across the generated builds. Entries describe alternative builds. They need not fit together. Book and rest columns show inactive selections. Unlisted grants require separate review. See [spell lookup](access.md).','',
 markdownTable(['Class','Creation','Added at 2','First active at 3, visit over','Deferred at 2','Deferred at 3','Unlisted grants'],Object.entries(classView).map(([cls,sets])=>[cls,...Object.values(sets).map(v=>v.join(', '))]))].join('\n'));
out('access.md',['# Class access by spell','',
'Each column lists available choices or grants at that step. A class may repeat across steps. A book entry or scheduled preparation alone does not count as active. The level 3 award ends the visit. Origin samples are separate and can include held uses. A listed route still needs its own payment, target and timing.','',
markdownTable(['Spell ID','Rank','First class access or gap','Creation','Level 2','Level 3','Deferred','Separate origin sample'],matrix),'',
'## Earlier client restrictions','',
markdownTable(['Reader group','Disabled spell IDs','Checked class and award combinations'],Object.entries(byReader).map(([group,v])=>[group,[...v.withheld,...v.classHolds].join(', '),v.disabledGrowth.length])),'',
'## Registered IDs without evidence of pre-ending access after the three feat exceptions','',
...Object.entries(gaps).flatMap(([k,v])=>['### '+k+' ('+v.length+')','',v.join(', '),''])].join('\n'));
assert.equal(extra.length+absent.length+rejected.length+holds.length,0);
