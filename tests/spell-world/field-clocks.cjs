// Long casts cannot jump through a temporary loss of concentration just
// because a condition will have expired before completion.
'use strict';
const assert=require('node:assert/strict');
const {Characters:C}=require('../../campaign/game-runtime.cjs');
const K=C.creator2,E=require('../../campaign/dm-house-events43.cjs');
const {attach,reader}=require('../../campaign/spell-world/field.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {setup}=require('./cast.cjs'),{cold,hash}=require('./knowledge.cjs');
const T=require('../../game/spell-timing.js');
const rows=[],no=()=>assert.fail('unexpected draw');
const extra=['resumed-mask','stacked-mask','missed-action','between-turns'];
for(const actor of ['hero','ally'])for(const kind of process.argv.includes('--interruptions')?extra:
  ['self','companion','suppressed','held','late']){
  const other=actor==='hero'?'ally':'hero';
  const {state:s,choice,geometry:g}=setup('field',other);
  const partyBuild=K.party(K.defaults(actor==='hero'?'wizard':'cleric'),
    {...K.defaults(actor==='ally'?'wizard':'cleric'),name:'Echo'});
  const h=E.start({inventory:{entry:'room'}},{partyBuild,play:'b'.repeat(32),seed:9});
  h.actor=actor;g.actor=actor;g.permitted[actor]=['detect-magic'];s.turn=T.start(actor);
  const q={...choice,actor,id:'detect-magic',mode:'ritual',rank:1,targets:[]};
  const onset=kind==='late'?606:60;
  s.effects.push({caster:other,instance:3,target:kind==='companion'?other:actor,spell:'fixture',
    condition:kind==='held'?'restrained':'stunned',conditionId:'timer',start:onset,until:onset+6,
    suppressed:kind==='suppressed'});
  if(kind.endsWith('-mask')){
    Object.assign(s.effects.at(-1),{start:0,condition:'paralyzed',suppressed:true,
      linkMask:{prior:null,sources:[{by:'one',until:kind==='stacked-mask'?43:60},
        ...(kind==='stacked-mask'?[{by:'two',until:60}]:[])]}});
  }
  if(kind==='missed-action'||kind==='between-turns')
    Object.assign(s.effects.at(-1),{condition:'other-plane-insanity',start:56,until:kind==='missed-action'?62:59});
  const initial=attach(s,h),r=reader({library,geometryFor:()=>g,candidates:()=>[{choice:q,target:'Party'}]},E.tick);
  const j=segment(library,null,initial,[],r);
  let record=j.begin();
  function push(cmd){
    record=cold(j.append(record,cmd,no));assert.deepEqual(j.restore(record),record.state);
    return record.state;
  }
  for(const verb of ['ability','confirm']){
    const m=r.menu({state:record.state,revision:record.events.length},'play');
    push(m.resolve(m.stamp,m.actions.find(a=>a.verb===verb).id));
  }
  const start=record.state,stop=['self','late','resumed-mask','stacked-mask','missed-action'].includes(kind);
  assert.equal(start.pending.remaining,606);
  const full={kind:'elapsed',revision:start.revision,seconds:606,interrupt:false};
  if(stop)assert.throws(()=>r.execute(start,full,no),/Changed field decision/);
  const cmd=r.elapsed(start,606);
  assert.deepEqual(cmd,{...full,seconds:stop?onset:606,interrupt:stop});
  if(stop){
    assert.throws(()=>r.execute(start,{...cmd,interrupt:false},no));
    if(onset<606)assert.throws(()=>r.execute(start,{...cmd,seconds:66},no));
    const branch=r.execute(cold(start),r.elapsed(start,onset-6),no);
    const clipped=r.elapsed(cold(branch),branch.pending.remaining);
    assert.equal(clipped.seconds,6);assert.equal(clipped.interrupt,true);
    const partial=r.execute(cold(branch),r.elapsed(branch,5),no);
    assert.deepEqual(r.elapsed(cold(partial),partial.pending.remaining),
      {kind:'elapsed',revision:partial.revision,seconds:1,interrupt:true});
    const same=r.execute(cold(branch),clipped,no);
    assert.equal(same.clock,onset);assert(!same.pending);
    assert(!same.effects.some(e=>e.spell==='detect-magic'));
  }
  const end=push(cmd);
  assert.equal(end.clock,cmd.seconds);assert.equal(end.fieldHost.clock,end.clock);
  assert(!end.pending);assert.deepEqual(end.casters,start.casters);
  assert.equal(end.effects.some(x=>x.spell==='detect-magic'),!stop);
  assert.deepEqual(end.fieldHost.awards,h.awards);
  assert.throws(()=>r.execute(end,cmd,no));
  rows.push({actor,kind,clock:end.clock,interrupted:stop,restored:hash(record)});
}
console.log(JSON.stringify(rows));
