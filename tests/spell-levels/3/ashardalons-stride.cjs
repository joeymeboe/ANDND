'use strict';
const assert=require('node:assert/strict');
const {fixture,follow,denied,release,p,cold,none,turn,scene,each}=require('./call-lightning.cjs');
const {hash}=require('../../../campaign/spell-world/surfaces.cjs');
const h=require('../../../campaign/spell-levels/3/ashardalons-stride.cjs');
function run(actor,rank){
  const a={self:actor},f=fixture(h,actor,rank,a),{s,other,q,engine}=f;
  a.self=other;denied(f);a.self=actor;
  s.units[other].position=p(2,0);
  const loose={...cold(s.units.watcher),position:p(1,1),occupies:false,kind:'object',
    heldBy:null,wornBy:null,carriedBy:null};
  s.units.loose=loose;s.units.worn={...loose,wornBy:actor};
  s.units.held={...loose,heldBy:other};s.units.remote={...loose,place:'hall'};
  s.units.watcher.position=p(2,1);s.units.watcher.immune=['fire'];
  const quote=engine.quote(s,q),reader=f.journal(),confirm={kind:'confirm',choice:q,quote,replace:null};
  const bad=cold(s);bad.turn.bonus=false;
  assert.throws(()=>engine.commit(bad,q,quote,null,none));
  const rec=reader.append(reader.begin(),confirm,none),n=reader.restore(cold(rec));
  assert.deepEqual(n,rec.state);assert.throws(()=>reader.append(rec,confirm,none));
  assert.equal(n.casters[actor].pools['slot-'+rank].remaining,s.casters[actor].pools['slot-'+rank].remaining-1);
  assert.equal(n.turn.actions,1);assert(!n.turn.bonus&&n.turn.bonusCast);
  assert.equal(n.units[other].hp,100);
  const bonus=[20,25,30,35,40][rank-3],heat=(rank-2)*3;
  assert.deepEqual(h.mobility(n,actor),{extra:bonus,preventsOpportunity:true});
  const state=h.begin(n,actor,30);assert.equal(state.units[actor].remaining,30+bonus);
  const cmd=(t,to)=>follow(t,actor,{kind:'walk',to});
  const step=(t,to,draw)=>h.step(t,cmd(t,to),scene(t,actor),draw);
  const first=step(cold(state),p(1,0),()=>3);
  assert.deepEqual(first,step(state,p(1,0),()=>3));
  assert.deepEqual(first.events.map(e=>e.id),[other,'watcher','loose']);
  assert.equal(first.world.units[other].hp,100-heat);
  assert.equal(first.world.units.loose.hp,100-heat);
  for(const key of ['watcher','held','remote','worn'])assert.equal(first.world.units[key].hp,100);
  const back=step(first.world,p(0,0),none),again=step(back.world,p(1,0),none);
  assert.equal(again.world.units[other].hp,100-heat);
  const gone=h.refresh(release(again.world,actor));
  assert.equal(gone.units[actor].remaining,15);assert(!h.mobility(gone,actor).preventsOpportunity);
  assert.throws(()=>step(gone,p(0,0),none));
  const later=turn(back.world,other);
  const forced=follow(later,actor,{kind:'forced',feet:5,to:p(1,0)});
  const extra=h.step(later,forced,scene(later,actor),()=>3);
  assert.equal(extra.world.units[other].hp,100-2*heat);
  assert.equal(extra.world.units[actor].remaining,later.units[actor].remaining);
  assert.equal(h.mobility({...state,clock:160},actor).extra,0);
  return {id:h.id,actor,rank,journal:hash(rec),bonusSpent:1,slotSpent:1,extraFeet:bonus,
    heat,repeat:0,afterRelease:15};
}
if(require.main===module)each(h,run);
