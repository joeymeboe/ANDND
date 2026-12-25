'use strict';
// One paid synthetic cast per rank. Alternate seats and scenes instead of
// repeating every combination. Resume the spell-specific decisions from JSON.
const {site,assert,point,cold,view,sha}=require('./dm-spell-ceremony.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const Timing=require('../game/spell-timing.js');
const Links=require('../campaign/spell-engine/links.cjs');
const Conditions=require('../campaign/spell-engine/conditions.cjs');
function scene(s){
  const v=view(s);
  v.id='room';
  for(const row of v.entities)row.kind=s.units[row.id].kind??'creature';
  return v;
}
function fixture(h,rank){
  const actor=rank%2?'hero':'ally',context=['room','board','field'][rank%3];
  const f=site(h,actor,rank,context),{s,a}=f;
  f.engine=create(library,scene,[h]);
  f.h=h;
  a.contactFree=true;s.turnNo=1;s.areas={};s.turn.reactions.guardian=true;
  for(const [k,u] of Object.entries(s.units)){
    Object.assign(u.saves,{dex:0,wis:0});u.scores.str=12;
    Object.assign(u,{size:'medium',remaining:30,skills:{athletics:2,acrobatics:3},
      hostileTo:k==='guardian'?[actor]:[]});
  }
  if(h.id==='bigbys-hand'){
    const {cells,links}=s.places.room;
    for(let i=0;i<32;i++){
      cells.push({q:i,r:1,z:0});
      for(const n of [i-1,i+1])if(n>=0&&n<32)
        links.push({from:{q:i,r:1,z:0},to:{q:n,r:1,z:0},feet:5,walk:true,spread:true});
    }
  }
  return f;
}
const low=n=>n===20?1:3;
const high=n=>n===20?20:2;
const absent=()=>assert.fail('unexpected draw');
function next(out,k){
  const s=cold(out);s.turnNo++;s.revision++;s.turn=Timing.next(s.turn,k);
  return s;
}
let refusals=0;
function refuse(fn){
  assert.throws(fn,err=>!(err instanceof assert.AssertionError||err instanceof TypeError));refusals++;
}
function event(s,kind,extra={}){
  const r=s.effects.find(x=>x.spell===s.last.local.id);
  return {instance:r.instance,caster:r.caster,stamp:s.sceneStamp,place:r.place,actor:s.turn.active,
    revision:s.revision,kind,turn:s.turnNo,reviewed:true,contactFree:true,...extra};
}
function follow(fn,s,kind,extra={},die=absent){
  return fn(s,event(s,kind,extra),scene(s),die);
}
function run(h,build,check){
  const outputs=[];
  for(let rank=h.level;rank<=7;rank++){
    const f=fixture(h,rank),{s,q,engine,actor,other}=f;
    const draw=build(f,rank)??low;
    const before=cold(s),approval=engine.quote(s,q);
    if(rank===h.level){
      const changed=cold(s);
      changed.localChoice.contactFree=false;
      refuse(()=>engine.commit(changed,q,approval,approval.replace,absent));
      assert(!JSON.stringify(approval).includes('passwordRef'));
    }
    const out=engine.commit(s,q,approval,approval.replace,draw);
    assert.deepEqual(before,s);assert.equal(out.last.local.id,q.id);
    assert.equal(out.casters[actor].pools['slot-'+rank].remaining,s.casters[actor].pools['slot-'+rank].remaining-1);
    assert.deepEqual(out.casters[other],s.casters[other]);assert.equal(out.turn.actions,0);
    const resumed=cold(out);
    assert.deepEqual(out,resumed);
    const after=check(f,resumed,rank);
    outputs.push({actor,context:s.context,rank,draws:out.last.rolls.length,digest:sha(out),follow:sha(after??out)});
  }
  console.log(JSON.stringify({id:h.id,outputs,refusals}));
}
module.exports={run,assert,cold,point,scene,low,high,absent,next,refuse,event,follow,Links,Conditions};
if(require.main===module){
  // The shared counter engine receives one new kind of paid projection.
  const h=require('../campaign/spell-levels/5/bigbys-hand.cjs');
  const counter=require('../campaign/spell-levels/3/counterspell.cjs');
  const {caster}=require('./dm-spell-mage.cjs');
  const {s,q,a,actor,other}=fixture(h,7);
  a.origin=point(2);a.command={mode:'move',target:null,path:[]};
  s.counterOffers={[other]:[actor]};s.casters[other]=caster(other,counter.id);
  const engine=create(library,scene,[h,counter]);
  const waiting=engine.commit(s,q,engine.quote(s,q),null,absent);
  assert(waiting.interrupt&&!waiting.effects.length);
  const choices=engine.offers(waiting);
  const veto=engine.respond(cold(waiting),choices.find(x=>x.approval?.rank===7),absent);
  assert(veto.last.countered&&!veto.effects.length);
  const pass=engine.respond(cold(waiting),choices.find(x=>x.kind==='pass'),absent);
  assert.equal(pass.effects[0].object.hp,120);assert.equal(pass.casters[actor].pools['slot-7'].remaining,0);
  const released=Links.event(pass,{revision:pass.revision,reviewed:true,kind:'dismiss',
    source:pass.effects[0],actor},absent);
  assert(!released.effects.length);
  console.log(JSON.stringify({id:h.id,intercept:sha(veto),pass:sha(pass),release:sha(released)}));
}
