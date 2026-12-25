// Fixed 2014 expectation vectors, independent of the registered handlers.
// Synthetic party, neutral cells, deterministic rolls and no campaign state.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('./spell-source-join.cjs'),A=require('../campaign/spell-access.cjs');
const Prep=require('../campaign/spell-preparation.cjs'),Timing=require('../game/spell-timing.js');
const ids=['hero','ally',...Array.from({length:8},(_,i)=>'other'+i)];
const engine=require('../campaign/spell-decision.cjs').create(L,()=>{
  const cells=ids.map((_,i)=>({q:i%5,r:Math.floor(i/5)}));
  return {cells,entities:ids.map((id,i)=>({id,kind:'creature',team:'ally',position:cells[i]})),
    known:()=>true,knownPoint:()=>true,ray:()=>({visible:true,clear:true,cover:0})};
});
const ranks={'detect-magic':1,bless:1,'shield-of-faith':1,'cure-wounds':1,'healing-word':1,
  'lesser-restoration':2,'mass-healing-word':3,'death-ward':4,'greater-restoration':5,heal:6,regenerate:7};
const durations={'detect-magic':600,bless:60,'shield-of-faith':600,'death-ward':28800,regenerate:3600};
const gift={id:'gift',spell:'cure-wounds',ability:'cha',rank:1,max:1,reset:'long'};
function setup(actor='hero',level=13){
  const c={actor,level,cls:'cleric',mods:{wis:4,cha:2},cantrips:['guidance','resistance','sacred-flame']};
  const prepared=level===13?[...Object.keys(ranks),'aid','command','bane','sanctuary','guiding-bolt','silence']:
    L.entries.filter(r=>r.classes.includes('cleric')&&r.level>0&&r.level<=Math.ceil(level/2))
      .slice(0,level+4).map(r=>r.id);
  const build=Prep.input(L,Prep.create(L,c,{prepared}));
  const p=A.derive(L,{...build,features:[gift]});
  p.components={canSpeak:true,freeHands:1,armorProficient:true,focusTypes:['emblem'],
    items:[{id:'symbol',type:'emblem',quantity:1,held:true},{id:'dust',type:'diamond-dust',quantity:1,copper:10000}]};
  const units=Object.fromEntries(ids.map(id=>[id,{willing:true,hp:1,maxHp:200,type:'humanoid',
    conditions:[{id:'ill',kind:'disease'}],exhaustion:2}]));
  return {context:'field',clock:0,revision:1,effects:[],casters:{[actor]:p},units,turn:Timing.start(actor)};
}
function ask(s,id,rank,targets=['ally']){
  return {schema:1,revision:s.revision,actor:s.turn.active,id,mode:rank?'slot':'cantrip',
    provider:'class',rank,targets,trigger:null};
}
function pay(s,q,offer){
  const kept=structuredClone(s),draw=sides=>sides;
  let after=engine.commit(s,q,offer,null,draw);
  assert.throws(()=>engine.commit(after,q,offer,null,draw));
  assert.equal(after.turn.actions,offer.kind==='bonus'?1:0);
  assert.equal(after.turn.bonus,offer.kind!=='bonus');
  if(offer.seconds){
    assert.deepEqual(after.casters,s.casters);
    assert.deepEqual(after.units,s.units);
    const canceled=engine.progress(after,after.revision,1,true,draw);
    assert.deepEqual(canceled.casters,s.casters);
    after=engine.progress(after,after.revision,offer.seconds,false,draw);
    assert.equal(after.clock,offer.seconds);
  }
  const expected=structuredClone(s.casters);
  if(offer.pool)expected[q.actor].pools[offer.pool].remaining--;
  if(q.id==='greater-restoration')expected[q.actor].components.items[1].quantity--;
  assert.deepEqual(after.casters,expected);
  assert.deepEqual(s,kept);
  return after;
}
test('56 legal slot combinations per seat match scaling, cost, targets and turn timing',()=>{
  for(const actor of ['hero','ally']){
    const s=setup(actor);
    let checked=0;
    for(const [id,base] of Object.entries(ranks))for(let rank=base;rank<=7;rank++){
      const n=id==='bless'?rank+2:id==='mass-healing-word'?6:1;
      const q=ask(s,id,rank,id==='detect-magic'?[]:n===1?['ally']:ids.slice(0,n));
      if(id==='lesser-restoration')q.condition='ill';
      if(id==='greater-restoration')q.condition='exhaustion';
      const offer=engine.quote(s,q);
      assert.equal(offer.rank,rank);
      assert.equal(offer.pool,'slot-'+rank);
      assert.equal(offer.material,id==='greater-restoration'?'dust':null);
      assert.throws(()=>engine.quote(s,{...q,rank:base-1}));
      assert.throws(()=>engine.quote(s,{...q,rank:8}));
      if(n>1)assert.throws(()=>engine.quote(s,{...q,targets:ids.slice(0,n+1)}));
      const bonus=['shield-of-faith','healing-word','mass-healing-word'].includes(id);
      assert.equal(offer.kind,id==='regenerate'?'minute':bonus?'bonus':'action');
      assert.equal(offer.seconds,id==='regenerate'?60:0);
      const out=pay(s,q,offer);
      if(rank===7){
        const ready={...out,turn:Timing.next(out.turn,actor)};
        assert.throws(()=>engine.quote(ready,{...q,revision:ready.revision}));
      }
      if(bonus){
        assert.throws(()=>engine.quote(out,ask(out,'cure-wounds',1)));
        assert.equal(engine.quote(out,ask(out,'guidance',0)).pool,null);
      }
      const [count,sides,flat]=({'cure-wounds':[rank,8,4],'healing-word':[rank,4,4],
        'mass-healing-word':[rank-2,4,4],heal:[0,0,rank===6?70:80],regenerate:[4,8,15]})[id]||[0,0,0];
      assert.deepEqual(offer.healing,flat?{min:flat+count,max:flat+count*sides}:null);
      assert.deepEqual(out.last.rolls,Array.from({length:count},()=>({sides,value:sides})));
      for(const key of ids)assert.equal(out.units[key].hp,1+(q.targets.includes(key)?flat+count*sides:0));
      if(id==='lesser-restoration')assert.deepEqual(out.units.ally.conditions,[]);
      if(id==='greater-restoration')assert.equal(out.units.ally.exhaustion,1);
      if(durations[id]){
        assert.deepEqual(out.effects.map(e=>e.target),id==='detect-magic'?[actor]:q.targets);
        for(const e of out.effects)assert.equal(e.until-e.start,durations[id]);
      }
      checked++;
    }
    assert.equal(checked,56);
  }
});
test('feature charge uses its own ability, ordinary slots remain independent',()=>{
  const s=setup(),q={...ask(s,'cure-wounds',1),mode:'use',provider:'feature-gift'};
  const offer=engine.quote(s,q);
  assert.deepEqual(offer.healing,{min:3,max:10});
  assert.equal(offer.pool,'feature-gift');
  assert.throws(()=>engine.quote(s,{...q,rank:2}));
  const out=pay(s,q,offer);
  assert.equal(out.units.ally.hp,11);
  out.turn=Timing.next(out.turn,'hero');
  assert.throws(()=>engine.quote(out,{...q,revision:out.revision}));
  assert.equal(engine.quote(out,ask(out,'cure-wounds',1)).pool,'slot-1');
  const ritual={...ask(s,'detect-magic',1,[]),mode:'ritual'};
  const preview=engine.quote(s,ritual);
  assert.equal(preview.pool,null);
  assert.equal(preview.seconds,606);
  assert.equal(pay(s,ritual,preview).effects[0].until,1206);
});
test('non-scaling cantrips stay free across character thresholds',()=>{
  for(const level of [1,4,5,10,11,16,17])for(const id of ['guidance','resistance']){
    const s=setup('ally',level),q=ask(s,id,0),offer=engine.quote(s,q);
    assert.equal(offer.pool,null);
    assert.throws(()=>engine.quote(s,{...q,rank:1,mode:'slot'}));
    const out=pay(s,q,offer);
    assert.equal(out.effects[0].until,60);
    assert.equal(out.turn.actions,0);
  }
});
