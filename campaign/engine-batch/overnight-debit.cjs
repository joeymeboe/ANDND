'use strict';
// Public fixtures only. The caller selects an existing ID and quoted rank,
// never a play, saved state, component proof or delivery destination.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fixture,ids}=require('./overnight-quotes.cjs');
const {open}=require('../session-journal40.cjs');
const {connect}=require('../spell-reader.cjs');
const {restore}=require('../dm-spell-funding.cjs');
const prior=require('../../evidence/production/spells/overnight/quotes/report.json');
const index=new Map(prior.rows.map(r=>[r.id,r]));
assert.equal(index.size,ids.length);
assert(ids.every(id=>index.has(id)));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const token=x=>digest(x).slice(0,32);
function one(rows){
  assert.equal(rows.length,1);
  return rows[0];
}
function request(v,row){
  return {actor:v.actor,revision:v.revision,stamp:v.stamp,id:row.id,
    operation:token([v.revision,v.stamp,row.id])};
}
function timer(play){
  // Supply the normal public clock owner for the elapsed reader. No House
  // projection is installed. Only the spell history grants and pays spells.
  const K=require('../game-runtime.cjs').Characters.creator2;
  const partyBuild=K.party(K.defaults('cleric'),{...K.defaults('wizard'),name:'Echo'});
  return require('../dm-house-events43.cjs').start({inventory:{entry:'field'}},{play,seed:9,partyBuild});
}
function checkPayment(library,before,after,q,approval){
  const {id,rank,mode}=q,actor='hero';
  assert(!after.pending&&!after.review&&!after.interrupt&&!after.last?.wasted);
  assert.deepEqual({...after.last.choice,revision:q.revision},q);
  const start=before.casters.hero,end=after.casters.hero;
  const grant=one(start.grants.filter(x=>x.id===id&&x.mode===mode&&x.rank===rank&&x.provider===q.provider));
  assert.equal(grant.pool,approval.pool);
  const expected=structuredClone(start.pools);
  if(mode==='slot'){
    assert(grant.pool&&expected[grant.pool].rank===rank&&expected[grant.pool].remaining>0);
    expected[grant.pool].remaining--;
  }else assert(['ritual','cantrip'].includes(mode)&&!grant.pool);
  assert.deepEqual(end.pools,expected);
  const {components,...profile}=end;
  assert.deepEqual(restore(library,{...after,...after.spellLedger},actor),profile);
  assert.deepEqual(after.spellLedger.records,before.spellLedger.records);
  assert.deepEqual(after.spellLedger.balances.ally,before.spellLedger.balances.ally);
  assert.deepEqual(after.casters.ally,before.casters.ally);
  assert.deepEqual(after.spellItems,before.spellItems);
  assert.deepEqual(after.spellAwards,before.spellAwards);
  const source=library.lookup(id);
  const delta=structuredClone(start.components);
  let consumed=0;
  for(const item of delta.items)if(item.id===approval.material){
    assert(source.consumes&&item.owner===actor&&item.quantity>=1);
    item.quantity--;consumed++;
  }
  assert.equal(consumed,source.consumes?1:0);
  assert.deepEqual(components,delta);
  return {slots:mode==='slot'?1:0,consumed};
}
function execute(id,rank=index.get(id)?.level,ritual=false){
  assert(index.get(id)?.quoted.includes(rank));
  const mode=ritual?'ritual':rank?'slot':'cantrip';
  const {state:input,opts:options}=fixture(id);
  const {library}=options,row=library.lookup(id),actor='hero';
  const {fieldHost,fieldOrigin,spellLedger:ledger,...state}=input;
  const g=options.geometryFor(state,actor);
  const rules=digest(['N3.5',library.edition,id,rank,mode]),play=token([rules]);
  const timed=ritual||row.casting.some(([,unit])=>['minute','hour'].includes(unit));
  const house=timed?timer(play):fieldHost;
  const grant=one(state.casters.hero.grants.filter(x=>x.id===id&&x.rank===rank&&x.mode===mode));
  if(ritual&&state.casters.hero.cls==='wizard'){
    // Only the separate supplemental ritual test owns this book.
    assert(row.tags.includes('ritual')&&grant.provider==='class'&&ledger.records.hero.book);
    state.casters.hero.components.items.push({owner:actor,type:'book',id:'book',quantity:1});
  }
  const special=state.casters.hero.components.items.find(x=>x.id==='special');
  const material=special?{type:special.type,cp:special.copper,
    label:options.items[special.type]??null,required:!!row.consumes}:null;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-debit-'));
  let store,draws=0,stage='open';
  const roll=sides=>{assert(Number.isSafeInteger(sides)&&sides>1);draws++;return Math.min(sides,3)};
  const coldDraw=()=>assert.fail('retry asked for a new roll');
  function reader(draw){
    return connect({store,play,rules,state,ledger,house,options,draw});
  }
  try{
    store=open(dir);
    const live=reader(roll);
    stage='offer';
    const menu=live.start();
    assert.equal(menu.actor,actor);
    const term=mode==='slot'?'Slot '+rank:ritual?'Ritual':'Cantrip';
    const action=one(menu.actions.filter(a=>a.verb==='ability'&&a.label.split(' · ').includes(term)));
    if(material?.required)assert(material.label&&action.label.includes('Consumes 1 × '+material.label));
    stage='review';
    const v=live.choose(request(menu,action));
    const confirm=request(v,one(v.actions.filter(a=>a.verb==='confirm')));
    const reviewed=store.read(play);
    const before=reviewed.snapshot.record.state;
    const {choice:q,ticket:{approval}}=before.review;
    assert.equal(q.id,id);assert.equal(q.actor,actor);assert.equal(q.rank,rank);assert.equal(q.mode,mode);
    assert.deepEqual(before.spellLedger,ledger);
    assert.deepEqual(before.casters,state.casters);
    assert.deepEqual(before.turn,state.turn);
    stage='withdrawal';
    const original=g.permitted.hero;
    try{
      g.permitted.hero=[];
      assert.throws(()=>live.choose(confirm));
    }finally{g.permitted.hero=original}
    assert.equal(draws,0);
    assert.deepEqual(store.read(play),reviewed);
    stage='commit';
    let result=live.choose(confirm);
    let retry=r=>r.choose(confirm);
    if(timed){
      stage='completion';
      assert(result.casting&&result.casting.remaining===approval.seconds);
      const started=store.read(play).snapshot.record.state;
      assert.deepEqual(started.casters,state.casters);
      assert.deepEqual(started.spellLedger,ledger);
      const revision=result.revision,operation=token([rules,'clock']);
      retry=r=>r.advance(revision,operation);
      result=retry(live);
    }
    stage='debit';
    const saved=store.read(play);
    assert.equal(saved.revision,timed?3:2);
    const after=saved.snapshot.record.state;
    assert.equal(after.clock-before.clock,approval.seconds);
    const payment=checkPayment(library,before,after,q,approval);
    assert.equal(saved.snapshot.record.events.reduce((n,e)=>n+e.rolls.length,0),draws);
    stage='cold-replay';
    store.close();store=open(dir);
    const cold=reader(coldDraw);
    // Rebuild the menu, commands, dice and resulting state from persisted
    // events. A retry must return the original result without a new receipt.
    assert.deepEqual(retry(cold),result);
    assert.deepEqual(store.read(play),saved);
    return {id,rank,mode,cls:before.casters.hero.cls,level:before.casters.hero.characterLevel,
      ...payment,material,seconds:approval.seconds,draws,withdrawn:true,coldRetry:true,
      receipts:saved.revision,seal:digest(saved.snapshot.record)};
  }catch(error){
    error.checkpoint={id,rank,mode,stage};
    throw error;
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports=Object.freeze({execute,ids});
