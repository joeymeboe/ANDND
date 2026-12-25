'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('../spell-engine/pilot.cjs');
const {setup}=require('../spell-world/cast.cjs'),{build}=require('../spell-world/encounter.cjs');
const {ids,measured}=require('../../campaign/spell-build/integration/overnight-world.cjs');
const {admit}=require('../../campaign/spell-build/admission.cjs');
const {describe,ids:registered}=require('../../campaign/spell-build/bind.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const {connect}=require('../../campaign/spell-reader.cjs');
const {restore}=require('../../campaign/dm-spell-funding.cjs');
const {host,record,wizard}=require('../dm-spell-access.cjs');
const L=require('../../campaign/dm-spell-lists.cjs'),P=require('../../campaign/spell-preparation.cjs');
const K=require('../../campaign/game-runtime.cjs').Characters.creator2;
const House=require('../../campaign/dm-house-events43.cjs');
function authorized(s,g){
  for(const u of Object.values(s.units))u.place=g.id;
  s.places={[g.id]:{authorized:true,cells:g.observers.hero.cells,links:[]}};
  s.misleadOrigin={hero:'self'};
}
const subject=(id,label)=>({id,label});
const ally=subject('ally','Companion');
function geometry(){
  const targets=(_s,_k,id)=>[subject('book','Object'),subject('unknown','Unknown'),
    id==='goodberry'?subject('hero','Caster'):ally,subject('ally','Companion')];
  const policies=measured(library,ids,targets);
  const results={};
  for(const id of ['fireball','scorching-ray','chain-lightning','counterspell','lesser-restoration','mage-hand'])
    assert.throws(()=>measured(library,[id],targets));
  for(const mode of ['field','board','room']){
    const {state:s,geometry:g}=setup(mode,'hero');
    authorized(s,g);
    g.permitted.hero=[...ids];
    const proof={actor:'hero',revision:s.revision,stamp:s.sceneStamp};
    Object.assign(s,{audible:{hero:{ally:true}},turnSerial:1,
      charmCombat:{...proof,fighting:{ally:false}},compulsionHearing:{...proof,reviewed:true,heardBy:['ally']}});
    Object.assign(s.units.ally,{saves:{wis:2,con:1},conditionImmunities:[]});
    const get=(id,rank=library.lookup(id).level)=>policies.find(p=>p.id===id).offers(s,'hero',rank,g);
    for(const id of ids){
      const rows=get(id);
      if(id==='motivational-speech'&&mode!=='field'){assert.deepEqual(rows,[]);continue}
      assert.equal(rows.length,1,mode+' '+id);
      const {target,targets}=rows[0];
      assert.deepEqual(targets,id==='goodberry'?['hero']:target==='Self'?[]:['ally']);
      const entry=results[id]??={adapter:describe(library.lookup(id)).adapter,subject:targets.length?
        id==='goodberry'?'caster-explicit':'one-creature':'caster-implicit',modes:[]};
      entry.modes.push(mode);
    }
    if(mode!=='field')continue;
    assert.equal(get('hold-person',7).length,1);
    assert.deepEqual(get('hold-person',8),[]);
    s.units.ally.willing=false;assert.deepEqual(get('barkskin'),[]);
    s.units.ally.willing=true;s.units.ally.hidden=true;assert.deepEqual(get('bless'),[]);
    s.units.ally.hidden=false;s.charmCombat.revision++;s.compulsionHearing.stamp='old';
    assert.deepEqual(get('charm-monster'),[]);assert.deepEqual(get('compulsion'),[]);
    const line=g.rays.find(r=>r.from.q===2&&r.from.r===5&&r.to.q===3&&r.to.r===5);
    line.visible=false;assert.deepEqual(get('immolation'),[]);
    line.clear=false;line.cover=null;assert.deepEqual(get('aid'),[]);
    s.context=g.mode='travel';assert.deepEqual(get('blur'),[]);
  }
  return results;
}
function paid(mode){
  const r=record('hero','druid',3,'subclass-phb-druid-moon');
  r.book=P.create(L.view(library,r.policy),{...r.policy,mods:r.mods,cantrips:['guidance','druidcraft']},
    {prepared:['barkskin','darkvision','cure-wounds','healing-word','goodberry','entangle']});
  const history=host({hero:r,ally:wizard('ally')});
  const {records,balances,awardsActive,spellAwards,spellItems}=history;
  const env=mode==='board'?build(mode,'hero',2):setup(mode,'hero');
  const {encounter,...state}=env.initial??env.state,g=env.g??env.geometry;
  authorized(state,g);
  Object.assign(state,{awardsActive,spellAwards,spellItems});
  for(const k of ['hero','ally'])state.casters[k]={...restore(library,history,k),
    components:{freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],
      items:[{owner:k,type:'components',id:'pouch',quantity:1}]}};
  const id=mode==='board'?'barkskin':'darkvision',eligibleIds=[id],geometryFor=()=>g;
  g.permitted.hero=eligibleIds;
  if(mode==='field')g.observers.hero.willing=['ally'];
  const options={library,eligibleIds,geometryFor,...admit(library,geometryFor,measured(library,eligibleIds,()=>[ally]))};
  const play='b'.repeat(32),rules='5'.repeat(64),dir=fs.mkdtempSync(path.join(os.tmpdir(),'n2-world-'));
  const house=mode==='field'?House.start({inventory:{entry:'room'}},{play,seed:9,
    partyBuild:K.party(K.defaults('cleric'),{...K.defaults('cleric'),name:'Echo'})}):undefined;
  if(house)house.actor='hero';
  let store;
  function reader(){return connect({store,play,rules,state,frame:env.frame,house,ledger:{records,balances},options,
    draw:()=>assert.fail('unexpected die')})}
  function command({actor,stamp,revision,actions},verb){
    const rows=actions.filter(a=>a.verb===verb);
    assert.equal(rows.length,1,JSON.stringify(actions));
    assert(rows[0].label.includes('Companion · Slot 2'));
    return {actor,stamp,revision,id:rows[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{
    store=open(dir);
    const live=reader(),menu=live.start();
    const confirm=command(live.choose(command(menu,'ability')),'confirm');
    const pending=live.snapshot();
    assert.deepEqual(pending.state.spellLedger.balances,balances);
    if(mode==='field'){
      delete g.observers.hero.willing;assert.throws(()=>live.choose(confirm));
      g.observers.hero.willing=['ally'];
    }else{
      g.permitted.hero=[];assert.throws(()=>live.choose(confirm));g.permitted.hero=eligibleIds;
    }
    assert.deepEqual(live.snapshot(),pending);
    const result=live.choose(confirm);
    store.close();store=open(dir);
    const cold=reader();assert.deepEqual(cold.choose(confirm),result);
    const saved=cold.snapshot().state;
    assert.equal(saved.spellLedger.balances.hero.serial,balances.hero.serial+1);
    assert.deepEqual(saved.spellLedger.balances.ally,balances.ally);
    assert.equal(saved.effects.filter(e=>e.spell===id&&e.target==='ally').length,1);
    const pool=state.casters.hero.grants.find(x=>x.id===id&&x.rank===2).pool;
    assert.equal(restore(library,{...history,balances:saved.spellLedger.balances},'hero').pools[pool].remaining,
      state.casters.hero.pools[pool].remaining-1);
    assert.doesNotMatch(JSON.stringify([menu,result]),/spellLedger|shade|decision|approval|records/);
    return {mode,id,rank:2,debits:1,effects:1,coldRetry:true};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={geometry,paid};

const extra=require('../../campaign/spell-build/integration/overnight-world-focused.cjs');
function selectors(){
  const {derive}=require('../../campaign/spell-access.cjs');
  const {open:casting}=require('../../campaign/spell-world/cast.cjs');
  const result={};
  for(const id of extra.ids){
    const cure=id.endsWith('-restoration'),actor='hero',rank=library.lookup(id).level;
    const {state:s,geometry:g}=setup('field',actor);
    authorized(s,g);g.permitted.hero=[id];
    s.units.ally.exhaustion=1;
    s.units.ally.conditions=[{id:'known-poison',kind:'poisoned',magical:false}];
    s.units.ally.saves={dex:2};
    const c=s.casters.hero=derive(library,{actor,cls:cure?'cleric':'wizard',level:13,
      mods:{int:3,wis:3},learned:[id],prepared:[id]});
    c.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items:[
      {owner:actor,type:'components',id:'pouch',quantity:1},
      {owner:actor,type:'diamond-dust',id:'dust',quantity:1,copper:10000}]};
    const condition=id==='lesser-restoration'?'known-poison':'exhaustion';
    let candidates=[cure?{...ally,condition}:ally];
    const policies=extra.focused(library,[id],()=>candidates);
    const {handlers,plans}=admit(library,()=>g,policies);
    const rows=plans(s);
    assert.equal(rows.length,8-rank);
    const engine=casting(library,()=>g,handlers);
    for(const {target,...plan} of rows){
      assert.equal(plan.targets.length,id==='scorching-ray'?plan.rank+1:1);
      assert(plan.targets.every(k=>k==='ally'));
      assert(!target.includes(condition));
      engine.quote(s,{...plan,actor,schema:1,revision:s.revision,mode:'slot',provider:'class',trigger:null});
    }
    candidates=[{...ally,condition:'missing'}];assert.deepEqual(plans(s),[]);
    candidates=[{...ally,targets:['hero','ally']}];assert.deepEqual(plans(s),[]);
    if(cure){candidates=[ally];assert.deepEqual(plans(s),[])}
    result[id]={mode:'field',quotedRanks:rows.map(r=>r.rank),subject:cure?'one-reviewed-condition':
      id==='scorching-ray'?'all-rays-one-creature':'one-primary-only'};
  }
  return result;
}
module.exports.selectors=selectors;

const pointPolicy=require('../../campaign/spell-build/integration/overnight-world-point.cjs');
function quote(id){
  const {derive}=require('../../campaign/spell-access.cjs');
  const {open:casting}=require('../../campaign/spell-world/cast.cjs');
  const {state:s,geometry:g}=setup('field','hero');
  authorized(s,g);g.permitted.hero=[id];
  const actor='hero',row=library.lookup(id),cls=row.classes[0],rank=row.level;
  const proof={actor,revision:s.revision,stamp:s.sceneStamp};
  Object.assign(s,{audible:{hero:{ally:true}},turnSerial:1,
    charmCombat:{...proof,fighting:{ally:false}},compulsionHearing:{...proof,reviewed:true,heardBy:['ally']}});
  Object.assign(s.units.ally,{saves:{wis:2,dex:2,con:1},conditionImmunities:[]});
  const c=s.casters.hero=derive(library,{actor,cls,level:['paladin','ranger','artificer'].includes(cls)?17:
    cls==='warlock'?rank*2-1:13,mods:{int:3,wis:3,cha:3},learned:[id],prepared:[id]});
  c.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:['components','gem-encased-undead-eye','diamond-dust','platinum-plated-dragon-scale'].map(type=>
      ({type,id:type,quantity:1,copper:50000,owner:actor}))};
  const pick={...proof,...ally,point:s.units.hero.position,reviewed:true,label:'Companion near caster'};
  const policies=id===pointPolicy.id?pointPolicy.atPoint(library,()=>pick):
    measured(library,[id],()=>[id==='goodberry'?subject('hero','Caster'):ally]);
  const {plans,handlers}=admit(library,()=>g,policies);
  const {target,...plan}=plans(s).find(r=>r.rank===rank);
  assert(target);
  casting(library,()=>g,handlers).quote(s,{...plan,actor,schema:1,revision:s.revision,mode:'slot',provider:'class',trigger:null});
  if(id===pointPolicy.id){
    pick.point={q:50,r:10,z:0};assert.deepEqual(plans(s),[]);
    pick.point=s.units.hero.position;pick.revision++;assert.deepEqual(plans(s),[]);
  }
  if(id==='mislead'){delete s.misleadOrigin;assert.deepEqual(plans(s),[])}
  return {cls,rank};
}
module.exports.quote=quote;

function boundaries(){
  const {state:s,geometry:g}=setup('board','hero');
  authorized(s,g);
  g.permitted.hero=['bless','mislead'];
  const [one,self]=measured(library,g.permitted.hero,()=>[{...ally,targets:['hero','ally']},ally]);
  assert.deepEqual(one.offers(s,'hero',1,g),[{target:'Companion',targets:['ally']}]);
  assert.deepEqual(self.offers(s,'hero',5,g),[{target:'Self',targets:[]}]);
  delete s.places[g.id].links;assert.deepEqual(self.offers(s,'hero',5,g),[]);
}
const original='fire-bolt blight guidance resistance cure-wounds healing-word shield-of-faith death-ward heal regenerate'.split(' ');
function inventory(){
  const except={
    'private decision required':registered.filter(id=>describe(library.lookup(id)).decision).sort(),
    'different reaction window':['counterspell'],
    'long effect with its own completion and form or feast subjects':['create-homunculus','heroes-feast'],
    'ground and terrain change':['erupting-earth','ice-storm'],
    'spread, obstruction and ignition':['fireball','lightning-bolt'],
    'area with ordered displacement and contact evidence':['gravity-sinkhole'],
    'area with delayed or repeated effects':['vitriolic-sphere','synaptic-static'],
    'directional or area victims and cover':['cone-of-cold','circle-of-death'],
    'area plus explicit upcast damage selection':['flame-strike']
  };
  assert.deepEqual([...original,...ids,...extra.ids,pointPolicy.id,...Object.values(except).flat()].sort(),[...registered].sort());
  const measuredRows={};
  for(const id of ids){
    const row=library.lookup(id);
    measuredRows[id]={adapter:describe(row).adapter,subject:id==='goodberry'?'caster-explicit':
      row.range[1]==='self'||row.range[0]==='radius'?'caster-implicit':'one-creature',
      modes:id==='motivational-speech'?['field']:['field','board','room']};
  }
  const reviewed=[...ids,pointPolicy.id];
  const fieldQuotes=Object.fromEntries(reviewed.map(id=>{
    const row=library.lookup(id);return [id,{cls:row.classes[0],rank:row.level}];
  }));
  const focused=Object.fromEntries(extra.ids.map(id=>[id,{mode:'field',
    quotedRanks:Array.from({length:8-library.lookup(id).level},(_,i)=>library.lookup(id).level+i),
    subject:id.endsWith('-restoration')?'one-reviewed-condition':
      id==='scorching-ray'?'all-rays-one-creature':'one-primary-only'}]));
  return {task:'N2',edition:library.edition,scope:'Single subject selection only. Synthetic quotes do not establish character access, event support, host return or release.',
    measured:measuredRows,focused,point:{id:pointPolicy.id,mode:'field',subject:'one-recipient-reviewed-center'},
    fieldQuotes,paidReplay:['board','field'].map((mode,i)=>({mode,id:i?'darkvision':'barkskin',
      rank:2,debits:1,effects:1,coldRetry:true})),existing:original,excluded:except};
}
module.exports={...module.exports,boundaries,inventory};
if(require.main===module){
  const data=inventory();
  boundaries();
  assert.deepEqual(geometry(),data.measured);
  for(const [id,expected] of Object.entries(data.fieldQuotes))assert.deepEqual(quote(id),expected);
  assert.deepEqual(selectors(),data.focused);
  for(const expected of data.paidReplay)assert.deepEqual(paid(expected.mode),expected);
  assert.deepEqual(data,require('../../evidence/production/spells/overnight/world/coverage.json'));
  console.log('PASS N2 subject and selector geometry, field quotes, paid field/board cold replay and partition');
}
