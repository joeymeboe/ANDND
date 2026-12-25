'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const W=require('../../campaign/spell-build/integration/overnight-world-area.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {setup}=require('../spell-world/cast.cjs');
const {build}=require('../spell-world/encounter.cjs');
const {host,cleric,wizard}=require('../dm-spell-access.cjs');
const {healer}=require('./overnight-access.cjs');
const L=require('../../campaign/dm-spell-lists.cjs'),P=require('../../campaign/spell-preparation.cjs');
const {restore}=require('../../campaign/dm-spell-funding.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {bind,describe}=require('../../campaign/spell-build/bind.cjs');
const {admit}=require('../../campaign/spell-build/admission.cjs');
const {open}=require('../../campaign/spell-world/cast.cjs');
const {connect}=require('../../campaign/spell-reader.cjs');
const {open:journal}=require('../../campaign/session-journal40.cjs');
const {p}=require('../spell-world/scenes.cjs');
const {distance,key}=require('../../campaign/spell-world/geometry.cjs');
const {Characters}=require('../../campaign/game-runtime.cjs');
const House=require('../../campaign/dm-house-events43.cjs');
const stats={wis:3,cha:3,int:3};
function body(u,g){
  Object.assign(u,{place:g.id,saves:{wis:1,dex:1,con:1,int:1},scores:{int:12},conditionImmunities:[]});
}
function hands(actor){
  return {freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],items:[
    {owner:actor,id:'pouch',type:'components',quantity:1},
    {owner:actor,id:'pearl',type:'black-pearl-powder',quantity:1,copper:50000}]};
}
function gravitySource(){
  const r=wizard('hero');
  r.policy.books=['egw'];r.policy.subclass='subclass-egw-wizard-graviturgy';
  for(let n=2;n<=7;n++){
    r.policy.level=n;
    const v=L.view(library,r.policy),a=structuredClone(r.book.actor);
    a.level=n;a.subclass=r.policy.subclass;
    if(n===4)a.cantrips.push('sapping-sting');
    const options=v.entries.filter(t=>t.classes.includes('wizard')&&t.level>0&&t.level<=Math.ceil(n/2)&&
      !r.book.learned.flat().includes(t.id)&&t.id!=='gravity-sinkhole').map(t=>t.id);
    if(n===7)options.unshift('gravity-sinkhole');
    r.book=P.advance(v,r.book,a,options.slice(0,2));
  }
  r.book=P.prepare(L.view(library,r.policy),r.book,['gravity-sinkhole',...r.book.learned.flat().slice(0,9)],
    {kind:'long-rest',complete:true,bookAvailable:true,minutes:180}).state;
  return restore(library,host({hero:r,ally:cleric('ally')}),'hero');
}
const ranks={'hold-person':3,'hold-monster':6,'intellect-fortress':4,'charm-monster':5,fly:4};
function fixture(id){
  const {state:s,geometry:g}=setup('field','hero');
  const actor='hero',r=library.lookup(id),rank=ranks[id]??r.level,cls=r.classes[0];
  const cells=Array.from({length:7},(_,y)=>Array.from({length:5},(_,x)=>p(x,y))).flat();
  let links=cells.flatMap(from=>cells.filter(to=>distance(from,to)===5).map(to=>({from,to,feet:5,walk:true,spread:true})));
  g.cells=cells;g.links=links;g.observers.hero.cells=cells;
  g.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  g.permitted.hero=[id];
  s.places={[g.id]:{authorized:true,cells,links}};
  s.turnNo=s.turnSerial=1;
  s.units.second={...structuredClone(s.units.guardian),position:p(2,1)};
  g.observers.hero.ids.push('second');
  for(const u of Object.values(s.units))body(u,g);
  const group=['hero','ally'];
  const stamp={actor,stamp:s.sceneStamp,revision:s.revision};
  if(id==='gravity-sinkhole')s.walls={};
  s.gravity={...stamp,verified:true,grounded:true,contactFree:true,order:['guardian','second']};
  s.charmCombat={...stamp,fighting:{hero:false,ally:false}};
  s.compulsionHearing={...stamp,reviewed:true,heardBy:group};
  s.audible={hero:{hero:true,ally:true}};
  const c=s.casters.hero=id==='gravity-sinkhole'?gravitySource():derive(library,{actor,cls,
    level:['artificer','paladin','ranger'].includes(cls)?17:13,mods:stats,learned:[id],prepared:[id]});
  c.components=hands(actor);
  const choice={...stamp,reviewed:true,id,rank,targets:group,label:'Both adventurers'};
  if(W.areaIds.includes(id)){
    choice.targets=[];
    choice.point=['cone-of-cold','lightning-bolt'].includes(id)?p(2,4):p(3,0);
    choice.label='North';
  }
  if(id==='mass-cure-wounds')choice.point=p(3,5);
  if(id==='chain-lightning')Object.assign(choice,{targets:['guardian','second'],label:'Guardian then Echo'});
  if(id==='scorching-ray')Object.assign(choice,{targets:['guardian','second','guardian'],label:'Guardian, Echo, Guardian'});
  const geometryFor=()=>g,ground=(place,rev,k,cell)=>place===g.id&&rev===s.revision&&k===actor&&
    cells.some(x=>key(x)===key(cell))?cell.z===0:undefined;
  const result=W.join(library,geometryFor,[id],()=>[choice],ground);
  return {s,g,choice,ground,...result,engine:open(library,geometryFor,result.handlers)};
}
function quoted(id){
  const {s,choice,plans,engine}=fixture(id);
  const choices=plans(s);
  assert.equal(choices.length,1,id);
  const {target,...plan}=choices[0];
  assert.deepEqual(plan.targets,choice.targets);
  assert.equal(target,choice.label);
  const q={...plan,schema:1,actor:'hero',provider:'class',mode:'slot',trigger:null,revision:s.revision};
  engine.quote(s,q);
  return {id,cls:s.casters.hero.cls,rank:q.rank,mode:'field',explicitTargets:q.targets.length};
}
module.exports={fixture,quoted};

function paid(mode){
  const area=mode==='board',actor=area?'hero':'ally',other=area?'ally':'hero';
  const id=area?'flame-strike':'bless',rank=area?6:1;
  const records={[actor]:area?healer(actor,[id]):cleric(actor),[other]:wizard(other)};
  // Use the ordinary prepared route alone, independent of the feat grant.
  delete records[actor].feats;
  const history=host(records);
  const env=area?build(mode,actor,2):setup(mode,actor);
  const g=env.g??env.geometry,{encounter,...s}=env.initial??env.state;
  const {balances,spellItems,spellAwards,awardsActive}=history;
  Object.assign(s,{spellItems,spellAwards,awardsActive,places:{[g.id]:{authorized:true,cells:g.observers[actor].cells}}});
  for(const u of Object.values(s.units))body(u,g);
  for(const k of [actor,other])s.casters[k]={...restore(library,history,k),components:hands(k)};
  g.permitted[actor]=[id];
  const selection={id,actor,rank,stamp:s.sceneStamp,reviewed:true,revision:s.revision,
    ...area?{label:'North pillar',targets:[],point:p(3,1),boost:'radiant'}:
      {label:'Both adventurers',targets:[actor,other]}};
  if(area){
    s.units.shade.hidden=true;
    g.observers[actor].ids=g.observers[actor].ids.filter(k=>k!=='shade');
  }
  const geometryFor=()=>g;
  const options={library,geometryFor,eligibleIds:[id],...W.join(library,geometryFor,[id],()=>[selection])};
  const play='c'.repeat(32),rules='4'.repeat(64),K=Characters.creator2;
  const house=area?undefined:House.start({inventory:{entry:'room'}},{play,seed:9,
    partyBuild:K.party(K.defaults('wizard'),{...K.defaults('cleric'),name:'Echo'})});
  if(house)house.actor=actor;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'n22-area-'));
  const rolls=[];
  let store;
  function reader(){return connect({store,play,rules,state:s,house,frame:env.frame,ledger:{records,balances},options,
    draw:sides=>{rolls.push(sides);return 1}})}
  function request({actor,stamp,revision,actions},verb){
    const entries=actions.filter(a=>a.verb===verb);
    assert.equal(entries.length,1,JSON.stringify(actions));
    assert(entries[0].label.includes(selection.label)&&entries[0].label.includes('Slot '+rank));
    if(area)assert(entries[0].label.includes('radiant'));
    return {actor,stamp,revision,id:entries[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{
    store=journal(dir);
    const live=reader(),menu=live.start(),review=live.choose(request(menu,'ability')),confirm=request(review,'confirm');
    const pending=live.snapshot();
    assert.deepEqual(pending.state.spellLedger.balances,balances);
    selection.reviewed=false;
    assert.throws(()=>live.choose(confirm));
    selection.reviewed=true;
    assert.deepEqual(live.snapshot(),pending);
    assert.deepEqual(rolls,[]);
    const result=live.choose(confirm);
    store.close();store=journal(dir);
    const cold=reader();assert.deepEqual(cold.choose(confirm),result);
    const saved=cold.snapshot().state;
    assert.equal(saved.spellLedger.balances[actor].serial,balances[actor].serial+1);
    assert.deepEqual(saved.spellLedger.balances[other],balances[other]);
    const pool='slot-'+rank;
    assert.equal(restore(library,{...history,balances:saved.spellLedger.balances},actor).pools[pool].remaining,
      s.casters[actor].pools[pool].remaining-1);
    if(area){
      assert.deepEqual(rolls,[...Array(9).fill(6),20,20]);
      for(const k of ['guardian','shade'])assert.equal(saved.units[k].hp,s.units[k].hp-9);
      for(const k of [actor,other])assert.equal(saved.units[k].hp,s.units[k].hp);
    }else{
      assert.deepEqual(rolls,[]);
      assert.deepEqual(saved.effects.filter(e=>e.spell===id).map(e=>e.target),[actor,other]);
    }
    assert.doesNotMatch(JSON.stringify([menu,review,result]),/shade|spellLedger|approval|decision|rolls|balances/i);
    return {id,actor,mode,rank,debits:1,recipients:2,coldRetry:true,draws:rolls.length};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports.paid=paid;

function refusals(){
  const none=f=>assert.deepEqual(f.plans(f.s),[]);
  const revise=(f,patch)=>{
    const saved=structuredClone(f.choice);
    Object.assign(f.choice,patch);none(f);
    for(const k of Object.keys(patch))delete f.choice[k];
    Object.assign(f.choice,saved);
  };
  const blast=fixture('fireball');
  for(const patch of [{actor:'ally'},{revision:0},{id:'fire-bolt'},{stamp:'wrong'},{rank:8},{point:p(50,0)},
    {targets:['guardian']},{boost:'fire'},{decision:'invented'},{label:' '}])revise(blast,patch);
  delete blast.g.links;none(blast);
  const bolt=fixture('lightning-bolt');
  revise(bolt,{point:p(3,4)});bolt.g.includeBoltOrigin=true;none(bolt);
  const flame=fixture('flame-strike');
  revise(flame,{rank:6});revise(flame,{rank:6,boost:'cold'});
  const pair=W.measured(library,['flame-strike'],()=>['fire','radiant'].map(boost=>({...flame.choice,rank:6,boost})));
  const split=admit(library,()=>flame.g,W.combine(pair)).plans(flame.s);
  assert.deepEqual(split.map(p=>p.boost),['fire','radiant']);
  const terrain=fixture('erupting-earth');
  for(const survey of [undefined,()=>undefined,()=>false]){
    const a=W.join(library,()=>terrain.g,['erupting-earth'],()=>[terrain.choice],survey);
    assert.deepEqual(a.plans(terrain.s),[]);
  }
  terrain.g.isGround=()=>false;none(terrain);
  const ice=fixture('ice-storm');delete ice.s.turnNo;none(ice);
  const group=fixture('water-breathing');
  revise(group,{targets:['ally','ally']});revise(group,{targets:['ally']});
  group.g.observers.hero.willing=[];none(group);
  group.g.observers.hero.willing=['ally'];group.s.units.ally.willing=false;none(group);
  const chain=fixture('chain-lightning');
  const ray=chain.g.rays.find(r=>key(r.from)===key(chain.s.units.guardian.position)&&key(r.to)===key(chain.s.units.second.position));
  Object.assign(ray,{clear:false,visible:false,cover:null});none(chain);
  const multi=fixture('scorching-ray');
  revise(multi,{targets:['guardian','second']});multi.s.units.second.hidden=true;none(multi);
  const hold=fixture('hold-person');
  revise(hold,{rank:2});hold.s.units.ally.type='undead';none(hold);
  const gravity=fixture('gravity-sinkhole');gravity.s.gravity.order.pop();none(gravity);
  const bless=fixture('bless');
  const one=require('../../campaign/spell-build/integration/overnight-world.cjs').measured(library,['bless'],
    ()=>[{id:'hero',label:'Self'}]);
  const both=W.measured(library,['bless'],()=>[bless.choice]);
  assert.deepEqual(admit(library,()=>bless.g,W.combine(one,both)).plans(bless.s).filter(p=>p.rank===1)
    .map(p=>p.targets),[['hero'],['hero','ally']]);
  bless.s.casters.hero.pools['slot-1'].remaining=0;none(bless);
  for(const id of ['counterspell','heroes-feast','mage-hand','create-homunculus'])
    assert.throws(()=>W.measured(library,[id],()=>[]));
}
module.exports.refusals=refusals;

function freshness(){
  const sink=fixture('gravity-sinkhole');
  assert.equal(sink.plans(sink.s).length,1);
  sink.s.units.guardian.flying=true;
  assert.deepEqual(sink.plans(sink.s),[]);
  for(const id of ['ice-storm','chain-lightning']){
    const {s,g,ground,choice}=fixture(id);
    let changed=false;
    const {plans,handlers}=W.join(library,()=>g,[id],()=>[choice],(...args)=>
      changed&&key(args[3])===key(choice.point)?false:ground(...args));
    const engine=open(library,()=>g,handlers);
    const {target,...plan}=plans(s)[0];
    const q={schema:1,...plan,actor:'hero',provider:'class',mode:'slot',trigger:null,revision:s.revision};
    const ticket=engine.quote(s,q);
    if(id==='chain-lightning')s.units.second.position=p(1,1);
    changed=true;
    const before=structuredClone(s);
    assert.notDeepEqual(engine.quote(s,q),ticket);
    let draws=0;
    assert.throws(()=>engine.confirm(s,q,ticket,null,()=>{draws++;return 1}));
    assert.equal(draws,0);
    assert.deepEqual(s,before);
  }
}
module.exports.freshness=freshness;

function partition(){
  const prior=require('../../evidence/production/spells/overnight/world/coverage.json');
  const registered=require('../../campaign/spell-build/bind.cjs').ids;
  const earlier=[...prior.existing,...Object.keys(prior.measured),...Object.keys(prior.focused),prior.point.id];
  const withheld=registered.filter(id=>!earlier.includes(id)&&!W.ids.includes(id));
  const privateRows=withheld.filter(id=>describe(library.lookup(id)).decision);
  const other=withheld.filter(id=>!privateRows.includes(id)).sort();
  assert.deepEqual(other,['counterspell','create-homunculus','heroes-feast']);
  assert.deepEqual([...earlier,...W.areaIds,...withheld].sort(),[...registered].sort());
  assert(W.groupIds.every(id=>earlier.includes(id)));
  // Discover multi-subject descriptors independently, including upcasts.
  const groups=[];
  for(const id of earlier){
    const row=library.lookup(id),d=describe(row);
    if(!row.level)continue;
    const [handler]=bind(library,[id]),grant={id,rank:7,characterLevel:13};
    const {target}=d.adapter==='standard'?handler.spec(grant):
      (handler??require('../../campaign/spell-support.cjs')).spec(row,grant);
    if(target.max>1||id==='mass-cure-wounds')groups.push(id);
  }
  assert.deepEqual(groups.sort(),[...W.groupIds].sort());
  return {registered:registered.length,previousSubjectIds:earlier.length,newAreaIds:W.areaIds,
    additionalGroupModes:W.groupIds,totalSubjectIds:earlier.length+W.areaIds.length,
    privateDecisionExcluded:privateRows.length,privateList:'../world/coverage.json#excluded/private decision required',
    separateWindows:other};
}
module.exports.partition=partition;
if(require.main===module){
  const result=require('../../evidence/production/spells/overnight/area/coverage.json');
  assert.deepEqual(partition(),result.partition);
  assert.deepEqual(W.ids.map(quoted),result.quotes);
  refusals();freshness();
  assert.deepEqual(['board','field'].map(paid),result.paidReplay);
  console.log('PASS N2.2 measured area and group offers, stale and unsupported denials, two paid retries');
}
