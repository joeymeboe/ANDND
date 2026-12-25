'use strict';
// Public source + synthetic state only. No desktop, account, saves or QA journals.
const {C,K,load,read,write,advance,roster,combat,classes,slots,options,sha}=require('./census.cjs');
const assert=require('node:assert/strict');
const E=load('campaign/dm-house-events43.cjs'),room=load('campaign/mystic10/powers-room.cjs');
const mine=load('game/expedition65/world.js'),create=load('game/pack-adventure66.js').create;
const village=create(load('campaign/adventures/pool-road-preview/pack.json')),standard=create(load('campaign/compiler64/control.json'));
const scenarios=[['mine',mine,['charge']],['standard fixture',standard,['keeper','key','hatch','rat']],
 ['Village',village,['e2','enter','pray','back-enter',...Array.from({length:19},(_,i)=>'leg-'+(i+1)),'fire','tale','insult']]];
const result={house:[],battles:[],errors:[],options:[],menus:[],linked:[],controls:[],basis:sha(read('private/architecture-audit/3.1/expected.json'))};
const map={status:'measured',cells:[{at:[1,0,0],neighbors:[[1,1,0]]},{at:[1,1,0],neighbors:[[1,0,0]]}]};
const api={C,E,feet:load('campaign/session-room-attacks.cjs').feet,zone:()=>map,foeName:()=>'Test',ward:()=>false,endSanctuary:()=>{},fallenFoe:()=>{}};
const spec={hp:42,dex:0,label:'Test',resist:[],immune:[]};
function paired(seat){return seat==='hero'?['mystic','pugilist']:['pugilist','mystic']}
function grow(cls,seat,level){
 let a=K.actor(K.defaults(cls),seat);
 for(let n=2;n<=level;n++)a=advance(a,{level:n,picks:C.house43.level(a,n).picks});
 return a;
}
function house(k,level){
 const [first,other]=paired(k);
 const s=E.start({inventory:{entry:'lab'}},{play:'b'.repeat(32),seed:7,partyBuild:K.party(K.defaults(first),K.defaults(other))});
 s.actor=k;s.members[k].position=[1,0,0];s.members[k].light={kind:'test',until:600};
 s.fight={place:'lab',slot:'test',party:[k],hp:[42],origins:[[1,1,0]],effects:{[k]:{}},order:[k],index:0};
 s.sheets[k]=grow('mystic',k,level);
 const explore=structuredClone(s);delete explore.fight;
 const field=[];load('campaign/mystic10/powers-rules.cjs').collect(C,E,explore,(op,params,label,group,handler)=>field.push({params,handler}),()=>false);
 const ward=field.find(x=>x.params.id==='exp-exaltation'&&x.params.target===k&&x.params.cost===1);
 assert(ward);const fieldLog=[];ward.handler.run(fieldLog);
 assert.equal(explore.sheets[k].resources.psi,s.sheets[k].resources.psi-1);
 assert(explore.buffs.some(b=>b.spell==='exp-exaltation'&&b.hp===6));
 const offers=[];room.options(api,s,spec,(action,key,label,params)=>offers.push({action,key,...params}));
 const cmd=offers.find(c=>c.mode==='exp-exaltation'&&c.cost===1);assert(cmd);
 const before=structuredClone(s),rows=[],pool=s.sheets[k].resources.psi;
 assert.throws(()=>room.advance(api,s,s.fight,spec,{...cmd,cost:6},rows));assert.deepEqual(before,s);
 room.advance(api,s,s.fight,spec,cmd,rows);
 assert.equal(s.sheets[k].resources.psi,pool-1);assert(rows.length);assert(s.buffs.some(b=>b.hp===6&&b.spell==='exp-exaltation'));
 const repeat=JSON.parse(JSON.stringify(before)),log=[];
 room.advance(api,repeat,repeat.fight,spec,cmd,log);assert.deepEqual(log,rows);assert.deepEqual(repeat,s);
 result.house.push({seat:k,level,exploration:{cmd:ward.params,after:explore.sheets[k].resources.psi,temp:6,log:fieldLog.length},context:'combat',offers:[...new Set(offers.map(x=>x.mode))],cmd,pool,remaining:s.sheets[k].resources.psi,effect:s.buffs?.map(b=>({spell:b.spell,hp:b.hp})),logRows:rows.length,deterministic:true,overLimitRejected:true});
}
function check(reader,s){
 const raw=JSON.stringify(reader.save(s)),next=reader.restore(raw);
 assert.deepEqual(s,next);assert.deepEqual(reader.view(s).actions,reader.view(next).actions);
 return next;
}
function enter(reader,route,party,seed=40){
 let s=reader.start({seed,party});
 for(const id of route){assert(reader.view(s).actions.some(a=>a.id===id),id);s=reader.act(s,id)}
 assert.equal(s.mode,'combat');return s;
}
function forSeat(reader,state,seat){
 let s=state;
 for(let n=0;n<4&&s.active!==seat;n++){
   if(!reader.view(s).actions.some(a=>a.id==='end'))return null;
   s=reader.act(s,'end');
 }
 return s.active===seat?s:null;
}
function battle(name,reader,route,k){
 const profile=roster(...paired(k));
 let explore=reader.start({seed:reader===mine?1:40,party:profile});
 if(reader===mine){
   for(const id of ['sneak','pick:hero','go:vault'])explore=reader.act(explore,id);
   for(let i=0;i<25&&explore.mode==='combat';i++){
     const ids=reader.view(explore).actions.map(x=>x.id);
     explore=reader.act(explore,ids.find(id=>id.startsWith('psi:blast:5:'))||ids.find(id=>id.startsWith('attack:'))||'end');
   }
   assert.equal(explore.mode,'explore');
   if(reader.view(explore).actions.some(x=>x.id==='long'))explore=reader.act(explore,'long');
 }
 if(k!==explore.active){
   const sw=reader.view(explore).actions.find(a=>['lead:'+k,'switch:'+k].includes(a.id));
   assert(sw,'no switch');explore=reader.act(explore,sw.id);
 }
 const candidate=reader.view(explore),a=explore.actors.find(a=>a.id===k);
 assert.equal(explore.active,k);assert(a.sheet.disciplines.includes('exp-mantle-of-pride')&&a.resources.psi>=1&&!a.tempHp);
 assert(!candidate.actions.some(x=>/exaltation/i.test(x.label)));
 assert(candidate.actions.some(x=>x.id==='psi:joy:1:'+k));
 const step=check(reader,reader.act(explore,'psi:joy:1:'+k));
 const used=step.actors.find(x=>x.id===k);assert.equal(used.resources.psi,a.resources.psi-1);assert.equal(used.tempHp,3);
 result.controls.push({name,k,context:'exploration',unavailable:combat.unavailable(a),missing:'exp-exaltation',psiBefore:a.resources.psi,prior:explore.commands,positive:'psi:joy:1:'+k,psiAfter:used.resources.psi,tempHp:used.tempHp,coldRestore:true});
 const original=check(reader,enter(reader,route,profile));
 for(const cls of ['mystic','pugilist']){
   const seat=cls==='mystic'?k:slots.find(x=>x!==k);
   const s=forSeat(reader,original,seat);assert(s,'unavailable turn '+seat);
   const a=s.actors.find(x=>x.id===seat),rows=reader.view(s).actions;
   const cmd=rows.find(x=>cls==='mystic'?x.id.startsWith('psi:blast:1:'):x.id==='brace');
   const held=combat.unavailable(a);
   const entry={name,seat,cls,level:a.level,held,available:rows.filter(x=>x.kind!=='walk').map(x=>x.id),resolved:false};
   result.battles.push(entry);
   if(cls==='mystic'){
     assert(a.sheet.disciplines.includes('exp-mantle-of-pride'));
     assert(held.includes('Mantle Of Pride'));assert(!rows.some(r=>/exaltation/i.test(r.label)));
     entry.lost='exp-exaltation';entry.disciplineSaved=true;
   }
   const snapshot=structuredClone(s);
   assert.throws(()=>reader.act(s,'not-a-command'));assert.deepEqual(snapshot,s);
   if(!cmd){entry.open='No eligible control target';continue}
   const next=check(reader,reader.act(s,cmd.id));
   const resource=cls==='mystic'?'psi':'moxie',used=next.actors.find(x=>x.id===seat);
   assert.equal(used.resources[resource],a.resources[resource]-1);
   assert.deepEqual(snapshot,s);assert.notDeepEqual(next.log,s.log);
   const tampered=reader.save(next);tampered.expected='invalid';
   try{reader.restore(tampered);entry.tamper='check field not authoritative'}catch{entry.tamper='rejected'}
   Object.assign(entry,{resolved:true,cmd:cmd.id,resource,before:a.resources[resource],after:used.resources[resource],
        tempHp:used.tempHp||0,saved:true,restoredMenu:true,invalidCommandRejected:true});
 }
}
function link(k){
 const pair=paired(k);
 const h={version:1,play:'c'.repeat(32),revision:90,head:'a'.repeat(64),digest:'0'.repeat(63)+'1',
   clock:50217,resolution:'refusal',ending:'Escaped',actor:k,options:{carry:'unlimited'},partyBuild:K.party(...pair.map(x=>K.defaults(x))),
   sheets:{},profiles:{},members:{},loads:{},awards:{members:{}},owners:{},counts:{},loot:{},log:[]};
 for(const [i,id] of slots.entries()){
   const a=grow(pair[i],id,3);a.hp--;a.hitDice--;
   for(const r in a.resources)if(a.resources[r])a.resources[r]--;
   h.sheets[id]=a;h.profiles[id]=C.profile(a);h.loads[id]={load:h.profiles[id].loadHundredths};
   h.members[id]={status:'alive',emerged:true,equipment:{},strain:0,drain:0};
   h.awards.members[id]={level:3,queue:[]};
 }
 const arrival=check(village,village.fromHouse(h)),f=arrival.actors.find(x=>x.id===k);
 assert.deepEqual(f.resources,h.sheets[k].resources);assert.equal(f.hp,h.sheets[k].hp);
 const moved=check(village,village.act(arrival,'e2',{operationId:'example'}));
 assert.deepEqual(village.act(moved,'e2',{operationId:'example'}),moved);
 assert.throws(()=>village.act(moved,'enter',{operationId:'example'}));
 const negative={};
 for(const [key,value] of [['ending',null],['resolution',null]]){
   assert.throws(()=>village.fromHouse({...h,[key]:value}));negative[key]='refused';
 }
 const pending=structuredClone(h);pending.awards.members[k].queue=[{level:4}];assert.throws(()=>village.fromHouse(pending));
 result.linked.push({seat:k,negative,level:3,spentPreserved:true,pendingRefused:true,identicalRetry:true,conflictingRetryRefused:true,
    initialActions:village.view(arrival).actions.filter(a=>a.kind!=='walk').map(a=>a.id),held:combat.unavailable(f)});
}
function probe(topic,fn){try{fn()}catch(e){result.errors.push({topic,why:e.message.slice(0,160),at:e.stack.split('\n').find(x=>x.includes('actions.cjs'))?.split('/').at(-1)})}}
for(const k of slots){
 for(const n of [1,3,5])probe('House '+k+n,()=>house(k,n));
 for(const args of scenarios)probe(args[0]+' '+k,()=>battle(...args,k));
 probe('linked '+k,()=>link(k));
}
for(const cls of classes)for(const k of slots){
 const pair=k==='hero'?[cls,'fighter']:['fighter',cls];
 probe('matrix '+cls+k,()=>{
   const group=roster(...pair);
   for(const [name,reader,route] of scenarios){
     const s=forSeat(reader,enter(reader,route,group),k);
     result.menus.push({cls,seat:k,name,actions:s?reader.view(s).actions.filter(x=>x.kind!=='walk').map(a=>a.id):null,
       turn:!!s,held:combat.unavailable(group[slots.indexOf(k)])});
   }
 });
}
for(const o of options.catalog){
 const value=typeof o.default==='boolean'?!o.default:o.key==='carry'?'unlimited':undefined;
 if(value===undefined)continue;
 let accepted=true;try{roster('mystic','pugilist',5,{[o.key]:value})}catch{accepted=false}
 result.options.push({id:o.key,accepted,value});
}
result.limits=['Synthetic measured room uses real options and advance with disposable actors and combat setup. No private House save, UI, journal or connection.','Default level-five party profiles have fixture awards. Control pack and Village start use production reducers. No equivalence claims for other grants, triggers and conditions.','Only explicit matched loss is evidence of a missing power. Missing menu IDs elsewhere may reflect legality.'];
const inventory=JSON.parse(read('private/architecture-audit/3.1/expected.json'));
result.census=inventory.catalog.owners.map(({id})=>({id,status:id==='exp-exaltation'?'confirmed loss, see controls and battles':'unresolved',next:'Trace applicable eligibility, exact trigger, target, owner, effect and saved state. A menu hit alone is insufficient.'}));
result.counts={profiles:inventory.cases.length,comparisons:result.menus.length,abilityIdentities:result.census.length,unresolved:result.census.filter(x=>x.status==='unresolved').length};
write('3.2/actions.json',result);console.log({house:result.house.length,battles:result.battles.length,resolved:result.battles.filter(x=>x.resolved).length,linked:result.linked.length,menus:result.menus.length,errors:result.errors.length},result.errors.slice(0,4));
