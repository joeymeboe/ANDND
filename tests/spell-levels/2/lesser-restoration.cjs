// 6.3/individual/44. 2014 PHB p. 255. Synthetic cleric and druid profiles.
// The three context labels use a shared measured scene, never a live reader.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const levels=require('../../spell-levels.cjs');
const {library,scene}=require('../../spell-engine/pilot.cjs');
const prep=require('../../../campaign/spell-preparation.cjs');
const access=require('../../../campaign/spell-access.cjs');
const timing=require('../../../game/spell-timing.js');
const focus=require('../../../campaign/spell-focus.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {open}=require('../../../campaign/session-journal40.cjs');
const {quote,commit}=require('../../../campaign/spell-decision.cjs').create(library,scene);
const id='lesser-restoration',seats=['hero','ally'];
const kinds=['disease','blinded','deafened','paralyzed','poisoned'];
const cold=x=>JSON.parse(JSON.stringify(x));
const noRoll=()=>assert.fail('Lesser Restoration should never draw');
const other=actor=>actor==='hero'?'ally':'hero';
const base=['cure-wounds','detect-magic','detect-poison-and-disease','healing-word',
  'purify-food-and-drink','enhance-ability','find-traps','hold-person','locate-object',
  'protection-from-poison','daylight','dispel-magic','feign-death','meld-into-stone',
  'protection-from-energy','water-walk'];
function profile(actor,cls,ready){
  const sheet={actor,cls,level:13,mods:{wis:4},cantrips:['guidance']};
  const initial=prep.create(library,sheet,{prepared:[...base,'create-or-destroy-water']});
  const selected=ready?prep.prepare(library,initial,[...base,id],
    {kind:'long-rest',complete:true,minutes:60}).state:initial;
  return {...access.derive(library,prep.input(library,selected)),components:{
    freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],items:[]}};
}
function start(actor,cls='cleric',ready=true){
  let s={turn:timing.start(actor),revision:1,context:'board',clock:0,units:{},effects:[],
    casters:{[actor]:profile(actor,cls,ready),[other(actor)]:profile(other(actor),'cleric',true)}};
  for(const [i,k] of [...seats,'guardian'].entries()){
    s.units[k]={type:'humanoid',hp:8,maxHp:12,willing:k!=='guardian',
      conditions:[],position:{q:i%2,r:Math.floor(i/2)}};
  }
  // Two independent active concentrations. The adjacent subject is a third creature.
  for(const k of [actor,other(actor)]){
    const q={schema:1,actor:k,id:'guidance',provider:'class',mode:'cantrip',rank:0,
      targets:[k],revision:s.revision,trigger:null};
    s=commit(s,q,quote(s,q),null,noRoll);
    s.turn=timing.next(s.turn,other(k));
  }
  s.units.guardian.conditions=conditions('blinded');
  return s;
}
function conditions(kind){
  return [{id:'first',kind},{id:'chosen',kind},{id:'unrelated',kind:'charmed'}];
}
function request(s,rank=2,target='guardian'){
  return {schema:1,actor:s.turn.active,id,provider:'class',mode:'slot',rank,targets:[target],
    condition:'chosen',revision:s.revision,trigger:null};
}
function exercise(s,q){
  const {actor,rank,targets:[target]}=q,before=structuredClone(s),a=quote(s,q);
  assert.deepEqual(quote(s,q),a);
  assert.deepEqual(s,before);
  assert.equal(a.conditionKind,s.units[target].conditions[1].kind);
  assert.deepEqual([a.kind,a.seconds,a.pool,a.material,a.replace,a.ending,a.healing],
    ['action',0,'slot-'+rank,null,null,null,null]);
  const next=commit(s,q,cold(a),null,noRoll);
  const expected=structuredClone(s);
  expected.casters[actor].pools['slot-'+rank].remaining--;
  expected.units[target].conditions.splice(1,1);
  assert.deepEqual(next.units,expected.units);
  assert.deepEqual(next.casters,expected.casters);
  assert.deepEqual(next.effects,s.effects);
  for(const k of seats)assert.deepEqual(focus.current(next,k),{spell:'guidance',
    instance:k===actor?2:3,pending:false});
  assert.deepEqual(next.turn,{...s.turn,actions:0,otherCast:true});
  assert.equal(next.revision,s.revision+1);
  assert.deepEqual(next.last,{choice:q,rolls:[]});
  const end=u=>({conditions:u.conditions.map(c=>c.id),hp:u.hp});
  levels.compare(2,{edition:library.edition,actor,spell:id,grant:s.casters[actor].cls,route:'ordinary',
    context:s.context,trigger:'action',mode:'slot',rank,target,cost:{slot:rank,actions:1,seconds:0},
    rolls:[],end:{conditions:['first','unrelated'],hp:8},visible:[],reject:'removed-condition'},
    {actor:next.last.choice.actor,cost:{slot:s.casters[actor].pools[a.pool].rank,
      actions:s.turn.actions-next.turn.actions,seconds:next.clock-s.clock},
      rolls:next.last.rolls,end:end(next.units[target]),visible:next.last.visible??[]});
  assert.throws(()=>commit(next,q,a,null,noRoll),/stale decision/);
  const restored=cold(next);
  restored.turn=timing.next(restored.turn,actor);
  const again=request(restored,2,target);
  assert.throws(()=>quote(restored,again),/effect|condition/i);
  assert.equal(quote(restored,{...again,condition:'first'}).pool,'slot-2');
  assert.deepEqual(s,before);
}

test('base level, edition, owner, components and casting time',()=>{
  const {definition:r,scope,edition}=levels.one(id);
  assert.deepEqual([scope.owner,r.source,r.page,r.level,edition],['6.3','phb',255,2,library.edition]);
  assert.deepEqual(r.components,['V','S']);
  assert.deepEqual(r.casting,[[1,'action']]);
  assert.deepEqual(r.range,['point','touch',null]);
  assert.deepEqual(r.duration,[['instant',null,null]]);
});
for(const actor of seats){
  for(const cls of ['cleric','druid'])test(actor+' '+cls+' · prepared access, 90 removals and two party targets',()=>{
    const denied=start(actor,cls,false);
    assert(denied.casters[actor].lists.learned.includes(id));
    assert.throws(()=>quote(denied,request(denied)),/grant/);
    const s=start(actor,cls);
    for(const context of ['board','room','field'])for(const kind of kinds)for(let rank=2;rank<=7;rank++){
      s.context=context;
      s.units.guardian.conditions=conditions(kind);
      exercise(s,request(s,rank));
    }
    for(const target of seats){
      s.units[target].conditions=conditions('poisoned');
      exercise(s,request(s,2,target));
    }
  });
  test(actor+' · no charge on changed condition, target, cost, grant or components',()=>{
    const s=start(actor),q=request(s),a=quote(s,q);
    function refuse(change,reason){
      const [state,choice,offer]=structuredClone([s,q,a]);
      change(state,choice,offer);
      const before=structuredClone(state);
      assert.throws(()=>commit(state,choice,offer,null,noRoll),reason);
      assert.deepEqual(state,before);
    }
    const invalid=/effect|condition/i;
    refuse(x=>x.units.guardian.conditions.splice(1,1),invalid);
    refuse(x=>x.units.guardian.conditions[1].kind='charmed',invalid);
    refuse(x=>x.units.guardian.conditions[1].kind='poisoned',/confirmation changed|condition/i);
    refuse(x=>x.units.guardian.conditions.push({id:'chosen',kind:'charmed'}),invalid);
    const empty=structuredClone(s);
    empty.units.guardian.conditions[1].id='';
    assert.throws(()=>quote(empty,{...q,condition:''}),invalid);
    refuse((x,c,p)=>p.conditionKind='poisoned',/confirmation changed/);
    refuse((x,c)=>c.condition='first',/confirmation changed/);
    refuse((x,c)=>delete c.condition,invalid);
    refuse((x,c)=>c.condition='exhaustion',invalid);
    refuse((x,c)=>c.condition='unrelated',invalid);
    refuse(x=>x.units.guardian.position.r=2,/target/);
    refuse(x=>x.units.guardian.hidden=true,/target/);
    refuse(x=>x.units.guardian.dead=true,invalid);
    for(const targets of [[],['hero','ally'],['guardian','guardian']])
      refuse((x,c)=>c.targets=targets,/target/);
    for(const patch of [{rank:1},{rank:8},{mode:'ritual'},{provider:'gift'}])
      refuse((x,c)=>Object.assign(c,patch),/grant/);
    refuse((x,c,p)=>p.pool='slot-1',/confirmation changed/);
    refuse(x=>x.casters[actor].pools['slot-2'].remaining=0,/grant/);
    refuse(x=>x.casters[actor].components.canSpeak=false,/verbal/);
    refuse(x=>x.casters[actor].components.freeHands=0,/free hand/);
    refuse(x=>x.turn.actions=0,/action unavailable/);
    refuse(x=>x.turn.active=other(actor),/turn/);
    refuse(x=>x.revision++,/stale decision/);
    // The stable identifier survives ordering changes, unlike a list index.
    s.units.guardian.conditions.unshift({id:'different',kind:'blinded'});
    const out=commit(s,q,a,null,noRoll);
    assert.deepEqual(out.units.guardian.conditions.map(c=>c.id),['different','first','unrelated']);
  });
  test(actor+' · lost reply, SQLite reopen, one slot and one removal on replay',()=>{
    const s=start(actor),choice=request(s,7),a=quote(s,choice);
    const command={kind:'confirm',choice,quote:a,replace:null};
    const clean=commit(s,choice,a,null,noRoll);
    const journal=segment(library,scene,s),dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-lr-'));
    const play='a'.repeat(32),operation='b'.repeat(32);
    let db;
    try{
      db=open(dir);
      const first=db.create(play,journal.begin());
      const paid=journal.append(first.snapshot,command,noRoll);
      db.commit(play,first.revision,operation,paid);
      db.close();db=open(dir);
      const saved=db.read(play),copy=structuredClone(saved);
      const resumed=segment(library,scene,cold(s)).restore(saved.snapshot);
      assert.deepEqual(resumed,clean);
      assert.equal(resumed.casters[actor].pools['slot-7'].remaining,0);
      assert.deepEqual(resumed.units.guardian.conditions.map(c=>c.id),['first','unrelated']);
      assert.deepEqual(resumed.effects,s.effects);
      assert.deepEqual(saved.snapshot.events,[{command,rolls:[]}]);
      assert.deepEqual(db.commit(play,first.revision,operation,paid),saved);
      assert.throws(()=>journal.append(saved.snapshot,command,noRoll),/stale decision/);
      assert.deepEqual(db.read(play),copy);
      const bad=cold(saved.snapshot);
      bad.events[0].command.choice.condition='first';
      assert.throws(()=>journal.restore(bad),/confirmation changed/);
    }finally{db?.close();fs.rmSync(dir,{recursive:true,force:true})}
  });
}
