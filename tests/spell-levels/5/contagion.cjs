'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/cast.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const Timing=require('../../../game/spell-timing.js');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const Support=require('../../../campaign/spell-support.cjs');
const Saves=require('../../../campaign/spell-engine/saves.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
const C=require('../../../campaign/spell-levels/5/contagion.cjs');
const cold=s=>JSON.parse(JSON.stringify(s));
const no=()=>assert.fail('unexpected die');
const roll=value=>(sides,i)=>{assert.equal(sides,20);assert.equal(i,0);return value};
const variants=[['blinding-sickness','wis'],['filth-fever','str'],['flesh-rot','cha'],
  ['mindfire','int'],['seizure','dex'],['slimy-doom','con']];
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,C.id);
  assert.equal(record.cls,'cleric');assert.deepEqual(record.ranks,[5,6,7]);
  const other=actor==='hero'?'ally':'hero';
  function fixture(disease='filth-fever',rank=5,mode='room'){
    const {state:s,scene,geometry,choice}=setup(mode,actor);
    geometry.permitted[actor]=[C.id];
    s.casters[actor]={...cold(caster),components:{canSpeak:true,freeHands:1,armorProficient:true,
      items:[],focusTypes:[]}};
    s.units[other].saves={con:2,int:2,str:2,dex:2,wis:2,cha:2};s.turnNo=1;
    const q={...choice,id:C.id,rank,targets:[other],decision:'choice'};
    s.localChoice={actor,rank,stamp:s.sceneStamp,token:q.decision,reviewed:true,revision:q.revision,
      spell:C.id,delegated:true,disease};
    return {s,q,scene,engine:create(library,scene,[C])};
  }
  function cast(f=fixture(),value=5){
    const {s,q,engine}=f;
    return engine.commit(s,q,engine.quote(s,q),null,roll(value));
  }
  function turn(s){
    return {...s,turnNo:s.turnNo+1,turn:Timing.next(s.turn,other)};
  }
  const event=(s,kind='end-turn')=>({kind,actor:other,caster:actor,revision:s.revision,
    turn:s.turnNo,reviewed:true,stamp:s.sceneStamp,instance:2});
  function saves(s,values){
    for(const v of values){
      const active=turn(s);
      s=C.endTurn(active,event(active),roll(v));
    }
    return s;
  }
  for(const mode of ['board','room','field'])test(actor+' '+mode+' · paid touch, mixed saves and all six diseases',()=>{
    for(const rank of record.ranks)for(const [disease,ability] of variants){
      const {s,q,engine,scene}=fixture(disease,rank,mode);
      const original=cold(s),quote=engine.quote(s,q),log=segment(library,scene,s,[C]);
      const record=log.append(log.begin(),{kind:'confirm',choice:q,quote,replace:null},roll(5));
      const paid=log.restore(cold(record));
      assert.deepEqual(paid,record.state);assert.deepEqual(s,original);
      assert.equal(paid.last.events[0].attack.total,14);assert.deepEqual(paid.units,s.units);
      assert.equal(paid.casters[actor].pools[quote.pool].remaining,s.casters[actor].pools[quote.pool].remaining-1);
      assert.equal(paid.turn.actions,0);assert.equal(paid.effects[0].rank,rank);
      assert(Conditions.traits(paid,other).poisoned);assert.equal(C.traits(paid,other),null);
      const tied=saves(paid,[14,15,15,14]);
      assert(Conditions.traits(tied,other).poisoned);assert.equal(C.traits(tied,other),null);
      assert.equal(tied.lastContagion.passes,2);assert.equal(tied.lastContagion.failures,2);
      const clean=saves(tied,[15]);assert.deepEqual(clean.effects,[]);
      const ill=saves(cold(tied),[14]),r=ill.effects[0],t=C.traits(ill,other);
      assert.deepEqual(ill,saves(tied,[14]));assert.deepEqual(ill.casters,paid.casters);
      assert(!Conditions.traits(ill,other).poisoned);
      assert.equal(r.condition,'disease');assert(r.naturalDisease&&r.magical);assert.equal(r.until,604800);
      assert.equal(t.disease,disease);assert.equal(t.checkAbility,ability);
      assert.equal(t.saveAbility,ability==='cha'?null:ability);
      assert.equal(!!Conditions.traits(ill,other).blinded,ability==='wis');
      for(const name of ['str','dex','cha'])
        assert.equal(C.attackDisadvantage(ill,other,name),Number(ability===name&&name!=='cha'));
    }
  });
  test(actor+' · miss, stale binding, immunity, repeat and cure boundaries',()=>{
    const f=fixture(),{s,q,engine}=f,quote=engine.quote(s,q);
    for(const patch of [{actor:other},{stamp:'old'},{reviewed:false},{disease:'unknown'},{disease:'seizure'}]){
      const bad=cold(s);Object.assign(bad.localChoice,patch);
      assert.throws(()=>engine.commit(bad,q,quote,null,no));
    }
    assert.throws(()=>engine.quote(s,{...q,targets:['guardian']}));
    assert.throws(()=>engine.quote(s,{...q,targets:[other,other]}));
    const miss=cast(f,4),paid=cast(f);
    assert(!miss.last.events[0].attack.passes);assert.deepEqual(miss.effects,[]);
    assert.deepEqual(miss.casters,paid.casters);
    const protectedTarget=fixture();protectedTarget.s.units[other].conditionImmunities=['poisoned'];
    const immune=cast(protectedTarget);assert(immune.last.events[0].immune);assert.deepEqual(immune.effects,[]);
    const first=turn(paid),e=event(first);
    for(const patch of [{instance:3},{caster:other},{reviewed:false},{stamp:'elsewhere'},
      {disease:'mindfire'},{turn:4}])assert.throws(()=>C.endTurn(first,{...e,...patch},no),/spell ruling/);
    const once=C.endTurn(first,e,roll(2));
    assert.throws(()=>C.endTurn(once,event(once),no),/spell ruling/);
    const deciding=turn(saves(once,[2])),choice={...event(deciding),freshChoice:true};
    const blocked=cold(deciding);blocked.units[other].conditionImmunities=['disease'];
    assert(C.endTurn(blocked,choice,roll(2)).lastContagion.prevented);
    const pending=C.endTurn(deciding,choice,roll(2));
    const ill=C.choose(pending,{...event(pending,'choose-disease'),actor,target:other,disease:'seizure'});
    assert.equal(C.traits(ill,other).disease,'seizure');
    const dispel=x=>Links.event(x,{kind:'dispel',actor,reviewed:true,revision:x.revision,
      target:other,rank:5,mod:4},no);
    assert.deepEqual(dispel(paid).effects,[]);assert.deepEqual(dispel(ill).effects,[]);
    assert(C.traits(Links.advance(ill,604799),other));
    assert.deepEqual(Links.advance(ill,604800).effects,[]);
    for(const x of [cold(ill),cold(paid)]){
      const sheet={id:'unrelated',kind:'poisoned'};
      x.units[other].conditions.push(sheet);
      Support.apply(x,{actor,id:'lesser-restoration',targets:[other],condition:x.effects[0].conditionId},{},no);
      assert.deepEqual(x.effects,[]);assert.deepEqual(x.units[other].conditions,[sheet]);
    }
    Support.apply(ill,{actor,id:'heal',targets:[other]},{heal:{flat:70,count:0,sides:0}},no);
    assert.deepEqual(ill.effects,[]);
  });
  if(actor==='hero')test('Contagion r21 · fresh caster choice, delegated fallback and a dispellable pause',()=>{
    const f=fixture(),quote=f.engine.quote(f.s,f.q);
    delete f.s.localChoice.delegated;
    assert.throws(()=>f.engine.quote(f.s,f.q));
    delete f.s.localChoice.disease;
    assert.throws(()=>f.engine.commit(f.s,f.q,quote,null,no));
    const deciding=turn(saves(cast(f),[2,2]));
    const legacy=cold(deciding);legacy.effects[0].choice='filth-fever';
    assert.throws(()=>C.endTurn(legacy,{...event(legacy),disease:'mindfire'},no),/spell ruling/);
    const paused=C.endTurn(legacy,event(legacy),roll(2));
    assert.deepEqual(paused,C.endTurn(deciding,event(deciding),roll(2)));
    assert(paused.effects[0].awaitingDisease);assert.equal(paused.effects[0].failures,3);
    assert(!Conditions.traits(paused,other).poisoned);assert.equal(C.traits(paused,other),null);
    assert.throws(()=>C.endTurn(paused,event(paused),no),/spell ruling/);
    const choose={kind:'choose-disease',actor,target:other,instance:2,revision:paused.revision,
      reviewed:true,stamp:paused.sceneStamp,disease:'mindfire'};
    for(const patch of [{actor:other},{reviewed:false},{instance:3},{revision:1},{stamp:'stale'}])
      assert.throws(()=>C.choose(paused,{...choose,...patch}));
    const chosen=C.choose(cold(paused),choose);
    assert.equal(C.traits(chosen,other).disease,'mindfire');
    assert.equal(chosen.effects[0].until,604800);assert.deepEqual(chosen.lastContagion.rolls,[]);
    assert.deepEqual(chosen.casters,paused.casters);
    assert.throws(()=>C.choose(chosen,{...choose,revision:chosen.revision}));
    const gone=Links.event(paused,{kind:'dispel',actor,target:other,reviewed:true,revision:paused.revision,rank:5,mod:4},no);
    assert.deepEqual(gone.effects,[]);assert.throws(()=>C.choose(gone,{...choose,revision:gone.revision}));
    const delegated=saves(cast(),[2,2,2]);
    assert.equal(C.traits(delegated,other).disease,'filth-fever');
    assert(delegated.effects[0].naturalDisease&&delegated.effects[0].magical);
  });
  test(actor+' · disease consumers and reviewed combat hooks',()=>{
    const ill=name=>saves(cast(fixture(name)),[2,2,2]);
    const rot=ill('flesh-rot'),hit={id:other};
    damage(rot,hit,{type:'force',sum:3},{},no);
    assert.equal(hit.delta.damage,6);
    assert.deepEqual(Saves.save(rot,other,'cha',13,0,()=>12).die,[12]);
    assert.deepEqual(Support.abilityCheck(rot,other,{ability:'cha',mod:2,dc:13},()=>10).die,[10,10]);
    const fever=ill('filth-fever');
    assert.deepEqual(Saves.save(fever,other,'str',13,0,()=>10).die,[10,10]);
    const onset=ill('mindfire'),mind=turn(onset),start={...event(mind,'start-turn'),combat:true};
    assert.throws(()=>C.confusion(onset,{...event(onset,'start-turn'),combat:true},no),/spell ruling/);
    for(const [die,behavior] of [[1,'random-movement'],[3,'idle'],[8,'random-melee'],[9,'ordinary']]){
      const next=C.confusion(mind,start,n=>n===10?die:6);
      assert.equal(next.lastContagion.behavior,behavior);assert(!next.lastContagion.reactions);
      assert.equal(next.lastContagion.directionFace,die===1?6:undefined);
      assert.throws(()=>C.confusion(next,{...start,revision:next.revision},no),/spell ruling/);
    }
    const doom=ill('slimy-doom');
    doom.effects.push({spell:'bless',target:other,caster:other,rank:1,instance:4,start:0,until:60,concentration:true});
    const receipt={...event(doom,'damage'),amount:3,serial:7,nextTurn:doom.turnNo+1};
    assert.throws(()=>C.stun(doom,{...receipt,amount:0}));
    const stunned=C.stun(doom,receipt);
    assert.equal(stunned.effects.length,1);assert(!Conditions.traits(stunned,other).canAct);
    assert.throws(()=>C.stun(stunned,{...receipt,revision:stunned.revision}));
    const last=turn(stunned),done=C.endTurn(last,event(last),no);
    assert(Conditions.traits(done,other).canAct);assert(C.traits(done,other).stunOnDamage);
  });
}
