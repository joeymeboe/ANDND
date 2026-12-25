// Public synthetic scenes only. The real policy is never changed.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const policy=require('../campaign/dm-house-lifecycle43.cjs');
const rest=require('../campaign/session-rest43.cjs');
const K=C.creator2,G=C.growth,party=['hero','ally'];
const copy=structuredClone;
const permit=s=>s.members.hero.place==='fixture';
const fake=rest.forTests(E,permit),real=rest.create(E);
function sample(hero='fighter',ally='wizard',level=3){
  const partyBuild=K.party(K.defaults(hero),{...K.defaults(ally),name:'Vale of Test'});
  const s=E.start({inventory:{entry:'fixture'}},{play:'synthetic-rest',seed:43,partyBuild});
  for(const k of party){
    for(let n=2;n<=level;n++){
      const a=s.sheets[k];s.sheets[k]=G.apply(a,{level:n,picks:G.options(a,n,{}).picks},{level:n-1,queue:[{level:n,cause:'fixture',actor:k}]});
    }
    const a=s.sheets[k];
    a.hp=1;a.wind=a.surge=0;a.slots=[0,0,0];
    for(const key of Object.keys(a.resources))a.resources[key]=0;
    C.profile(a);
  }
  return s;
}
function offers(s,r=fake){
  const before=copy(s),out=[];
  r.options(s,(op,key,label,verb)=>out.push({op,key,label,verb,mode:null}));
  assert.deepEqual(s,before);
  for(const row of out){assert.equal(row.op,'rest');assert.equal(row.verb,'ability')}
  return out;
}
function pick(s,id,kind='short',r=fake){
  const row=offers(s,r).find(c=>c.key.id===id&&c.key.kind===kind);
  assert(row,'Missing '+kind+' '+id);
  return row;
}
function rejected(s,c,r=fake){
  const before=copy(s),rows=[];
  assert.throws(()=>r.perform(s,c,rows));
  assert.deepEqual(s,before);assert.deepEqual(rows,[]);
}
function apply(s,c,r=fake){
  const rows=[],saved=JSON.parse(JSON.stringify(s)),again=[];
  r.perform(s,c,rows);
  r.perform(saved,JSON.parse(JSON.stringify(c)),again);
  assert.deepEqual(saved,s);assert.deepEqual(again,rows);
  assert(rows.length);
  for(const k of party)C.profile(s.sheets[k]);
  return rows;
}
test('same room without following, separate rooms and combat',()=>{
  const s=sample();s.grouped=false;delete s.following;
  const candidate=offers(s,real);
  assert.equal(candidate.length,2);
  s.members.ally.place='elsewhere';assert.deepEqual(offers(s,real),[]);
  rejected(s,candidate[0],real);
  s.members.ally.place=s.members.hero.place;s.fight={};assert.deepEqual(offers(s,real),[]);
  delete s.fight;rejected(s,{...candidate[0],approved:true},real);
});
test('one hour restores eligible class resources, then each party member decides after every die',()=>{
  const s=sample(),initial=copy(s.sheets);
  const begin=pick(s,'begin');assert.match(begin.label,/1 hour/);
  const effects=apply(s,begin);
  assert.equal(s.clock,3600);assert.equal(s.dice,0);
  assert.deepEqual(effects.map(x=>x.audience),[['hero'],['ally']]);
  assert.equal(s.sheets.hero.wind,1);assert.equal(s.sheets.hero.surge,1);
  assert.equal(s.sheets.ally.recovery,1);assert.deepEqual(s.sheets.ally.slots,[0,0,0]);
  rejected(s,begin);
  const first=pick(s,'die');assert.match(first.label,/1d10\+2/);
  rejected(s,{...first,key:{...first.key,owner:'ally'}});
  rejected(s,{...first,key:{...first.key,amount:2}});
  rejected(s,{...first,label:'Changed'});rejected(s,{...first,permission:true});
  const [row]=apply(s,first);
  assert.equal(row.data.sides,10);assert.equal(s.sheets.hero.hp,1+row.data.roll+2);
  assert.equal(s.sheets.hero.hitDice,2);assert.equal(s.dice,1);
  assert.equal(s.sheets.ally.hp,initial.ally.hp);rejected(s,first);
  apply(s,pick(s,'die'));assert.equal(s.sheets.hero.hitDice,1);
  const pass=pick(s,'finish');apply(s,pass);rejected(s,pass);
  const ally=pick(s,'die');assert.equal(ally.key.owner,'ally');assert.match(ally.label,/1d6/);
  apply(s,ally);assert.equal(s.sheets.ally.hitDice,2);
  const slots=offers(s).filter(c=>c.key.id==='arcane-recovery');
  assert.deepEqual(slots.map(c=>c.key.recover),[[1,0,0],[2,0,0],[0,1,0]]);
  rejected(s,{...slots[0],key:{...slots[0].key,recover:[1,1,0]}});
  apply(s,slots[2]);assert.deepEqual(s.sheets.ally.slots,[0,1,0]);assert.equal(s.sheets.ally.recovery,0);
  rejected(s,slots[0]);
  const close=pick(s,'finish');apply(s,close);assert(!s.restChoices);rejected(s,close);
  assert.equal(s.clock,3600);assert.equal(s.dice,3);rejected(s,begin);
  apply(s,pick(s,'begin'));apply(s,pick(s,'finish'));
  assert(!offers(s).some(c=>c.key.id==='arcane-recovery'));
});
test('both orders can opt out completely, spellbook and missing slots constrain recovery, no duplicate natural recovery',()=>{
  for(const owner of party){
    const s=sample();s.actor=owner;
    s.members.ally.equipment.book=0;
    apply(s,pick(s,'begin'));
    for(const k of [owner,owner==='hero'?'ally':'hero']){
      assert(!offers(s).some(c=>c.key.id==='arcane-recovery'));
      const c=pick(s,'finish');assert.equal(c.key.owner,k);apply(s,c);
    }
    assert.equal(s.dice,0);assert(!s.restChoices);assert.equal(s.actor,owner);
    for(const k of party){assert.equal(s.sheets[k].hp,1);assert.equal(s.sheets[k].hitDice,3)}
  }
  const s=sample('wizard','druid'),a=s.sheets.hero,d=s.sheets.ally;
  a.slots=[3,2,0];d.resources['natural-recovery']=1;
  apply(s,pick(s,'begin'));
  assert.deepEqual(offers(s).filter(c=>c.key.id==='arcane-recovery').map(c=>c.key.recover),[[1,0,0]]);
  apply(s,pick(s,'finish'));
  const first=pick(s,'natural-recovery');apply(s,first);rejected(s,first);
  assert.deepEqual(s.sheets.ally.slots,[1,0,0]);assert.equal(s.sheets.ally.resources['natural-recovery'],0);
  assert.equal(s.sheets.ally.resources['wild-shape'],2);
  apply(s,pick(s,'finish'));assert(!s.restChoices);
});
test('short and long rests preserve consequences and reset the right resources across playable classes',()=>{
  const classes=Object.keys(K.classes);
  for(let i=0;i<classes.length;i+=2){
    const s=sample(classes[i],classes[i+1]);
    for(const k of party){
      const a=s.sheets[k],m=s.members[k];
      a.hitDice=0;a.recovery=0;
      m.drain=1;m.strain=1;m.injured=true;m.exhaustion=1;
      const max=C.profile(a).ammoMax;
      if(Object.keys(max).length)a.ammo={...max,[Object.keys(max)[0]]:0};
    }
    const before=copy(s);
    apply(s,pick(s,'begin'));
    for(const k of party){
      const a=s.sheets[k],p=C.profile(a);
      assert.equal(a.hp,1);assert.equal(a.hitDice,0);
      assert.deepEqual(a.slots,a.cls==='warlock'?p.maxSlots:[0,0,0]);
      for(const [id,n] of Object.entries(a.resources)){
        const limit=p.resourceLimits[id];assert.equal(n,limit.reset==='short-rest'?limit.max:0,id);
      }
      assert.equal(pick(s,'finish').key.owner,k);apply(s,pick(s,'finish'));
    }
    const long=pick(s,'begin','long');assert.match(long.label,/8 hours/);
    apply(s,long);assert.equal(s.clock,32400);assert.equal(s.lastLong,s.clock);
    for(const k of party){
      const a=s.sheets[k],p=C.profile(a);
      assert.equal(a.hp,p.maxHp-1);assert.equal(a.hitDice,1);
      assert.deepEqual(a.slots,p.maxSlots);assert.deepEqual(a.prepared,a.nextPrepared);
      if(a.cls==='wizard')assert.equal(a.recovery,1);
      for(const [id,n] of Object.entries(a.resources))assert.equal(n,p.resourceLimits[id].max,id);
      assert.deepEqual(a.inventory,before.sheets[k].inventory);assert.deepEqual(a.ammo,before.sheets[k].ammo);
      assert.deepEqual(s.members[k],before.members[k]);
    }
  }
});
test('both durations remain available after a long rest and old offers expire',()=>{
  const s=sample(),first=pick(s,'begin','long');
  apply(s,first);rejected(s,first);assert.equal(offers(s,real).length,2);
});
test('loss of authority at a committed event interrupts without inventing elapsed time or granting recovery',()=>{
  for(const kind of ['short','long']){
    const s=sample(),before=copy(s.sheets),until=kind==='short'?1501:28601;
    s.members.hero.light={kind:'torch',until};
    s.inspirations=[{caster:'hero',target:'ally',left:10}];
    // The synthetic schedule closes when the real event engine expires the
    // light. The actual room policy remains untouched, including on replay.
    const window=rest.forTests(E,s=>!!s.members.hero.light);
    const order=pick(s,'begin',kind,window);const rows=apply(s,order,window);
    assert.equal(s.clock,until);assert(!s.restChoices);assert(!s.lastLong);
    assert.equal(s.members.hero.light,null);assert(!s.inspirations);
    assert.deepEqual(s.sheets,before);assert.equal(s.dice,0);
    assert.deepEqual(rows.map(r=>r.cause),['light.expired','rest.interrupted']);
    assert.equal(rows[1].data.elapsed,until);rejected(s,order,window);
    assert.deepEqual(offers(s,window),[]);
  }
});
test('inactive timers stay silent and a new encounter or split party precludes a grant',()=>{
  const s=sample();s.members.hero.light={kind:'torch',until:3601};
  apply(s,pick(s,'begin'));assert.equal(s.members.hero.light.until,3601);
  for(const change of [s=>s.members.ally.place='other',s=>s.members.ally.fallen=true,
    s=>s.sheets.ally.hp=0,s=>s.fight={},s=>s.ending=true,s=>s.withdrawn=true,s=>s.pending={} ]){
    const x=sample();const c=pick(x,'begin');change(x);assert.deepEqual(offers(x),[]);rejected(x,c);
  }
  const battle=rest.forTests({...E,tick(x,seconds,rows){
    E.tick(x,Math.min(seconds,66),rows);x.fight={active:true};
  }},permit);
  const state=sample(),before=copy(state.sheets);
  const rows=apply(state,pick(state,'begin','long',battle),battle);
  assert.equal(state.clock,66);assert(state.fight);assert.deepEqual(state.sheets,before);
  assert.deepEqual(rows.map(r=>r.cause),['rest.interrupted']);assert(!state.lastLong);
});
