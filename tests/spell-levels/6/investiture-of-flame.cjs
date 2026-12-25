'use strict';
// C1. Two earned casts per spell. Reuse B1's paid slot and cold replay
// checks, then exercise one later host action on a measured practice lane.
const assert=require('node:assert/strict');
const {host,fixture,Timing,cold,confirm,noRoll,advance,focus}=require('../3/feign-death.cjs');
const {field}=host('spell-world/targets');
const p=q=>({q,r:0,z:0}),cells=Array.from({length:14},(_,i)=>p(i));
const links=cells.flatMap((from,i)=>[cells[i-1],cells[i+1]].filter(Boolean).map(to=>
  ({from,to,walk:true,spread:true,feet:5})));
function scene(s,actor,blind=false){
  const entities=Object.entries(s.units).map(([id,u])=>({id,position:u.position,kind:'creature',
    team:id==='guardian'?'enemy':'ally'}));
  const rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:!blind,clear:true,cover:0})));
  const view=field({id:'lane',feet:5,cells,rays,entities,revision:s.revision,
    observers:{[actor]:{ids:['hero','ally'],cells}}});
  return {...view,links};
}
function each(rule,point,run,prepare=()=>{}){
  for(const [actor,rank,mode] of [['hero',6,'board'],['ally',7,'room']]){
    const f=fixture(rule,actor,rank,mode),{state,other,q,engine}=f;
    q.targets=[];state.sceneStamp='lane.1';
    assert.equal(f.ref,'class-wizard/26');
    assert.throws(()=>engine.quote(state,{...q,targets:[actor]}));
    assert.throws(()=>engine.quote(state,{...q,decision:'attack'}));
    const s=confirm(f,noRoll);
    const e=rule.active(s,actor);
    assert.equal(e.dc,state.casters[actor].dc);
    assert.equal(e.until,600);assert.equal(e.rank,rank);
    assert.equal(s.turn.actions,0);
    for(const [id,x] of [[actor,0],[other,1],['guardian',3]])Object.assign(s.units[id],{
      position:p(x),place:'lane',saves:{con:0,dex:0},size:'medium',grounded:true,hp:100,maxHp:100});
    s.turn=Timing.next(s.turn,actor);s.turnNo++;
    const event={actor,stamp:s.sceneStamp,instance:e.instance,revision:s.revision,...(point?{point}:{})};
    prepare(s,actor,other,event);
    const view=scene(s,actor),before=cold(s);
    assert(!view.known(actor,'guardian'));
    const aim=rule.aim(s,view,event);
    assert(aim.result.ids.includes('guardian'));
    for(const bad of [{instance:1},{revision:0},{stamp:'old'},{targets:['guardian']}]){
      assert.throws(()=>rule.use(s,view,{...event,...bad},noRoll));
    }
    const gone=focus.resolve(s,{reason:'release',instance:e.instance,actor,revision:s.revision},noRoll);
    assert(!rule.active(gone,actor));
    const expired=cold(s);
    advance(expired,600);assert(!rule.active(expired,actor));
    const suppressed=cold(s);suppressed.effects[0].suppressed=true;
    assert.throws(()=>rule.aim(suppressed,view,event));
    function apply(st){
      const saves=aim.result.ids.map(key=>key==='guardian'?1:20);
      return rule.use(st,view,event,n=>n===20?saves.shift():3);
    }
    const next=apply(s);
    assert.deepEqual(next,apply(cold(s)));
    assert.deepEqual(s,before);
    assert.equal(next.revision,s.revision+1);assert.deepEqual(next.casters,s.casters);
    assert(!next.turn.otherCast&&next.turn.bonus);assert.equal(next.turn.actions,0);
    assert.throws(()=>rule.use(next,scene(next,actor),{...event,revision:next.revision},noRoll));
    const hits=next.lastInvestiture.hits;
    assert.equal(hits.find(h=>h.id==='guardian').save.passes,false);
    run({actor,other,s,next,event,view,hits});
  }
  console.log('PASS',rule.id,'two paid casts, action, cold replay, denial and expiry');
}
function run(){
  const rule=host('spell-levels/6/investiture-of-flame');
  each(rule,p(1),({actor,other,s,next,event,view,hits})=>{
    assert.deepEqual(hits.map(h=>h.delta.damage),[6,12]);
    assert.deepEqual(next.lastInvestiture.rolls.map(r=>r.sides),[8,8,8,8,20,20]);
    assert.deepEqual(rule.resist(s,actor),['cold']);assert.deepEqual(rule.immune(s,actor),['fire']);
    assert.deepEqual(rule.light(s,actor),{origin:p(0),bright:30,dim:30});
    assert.throws(()=>rule.aim(s,view,{...event,point:p(2)}));
    s.turn=Timing.next(s.turn,other);s.turnNo++;
    const q={actor,instance:event.instance,revision:s.revision,stamp:s.sceneStamp,subject:other,
      mover:other,reason:'enter',turn:s.turnNo,from:p(2),verified:true};
    assert.throws(()=>rule.contact(s,view,{...q,mover:actor},noRoll));
    const once=rule.contact(s,view,q,d=>{assert.equal(d,10);return 3});
    const repeat={...q,revision:once.revision};
    assert.equal(rule.contact(once,scene(once,actor),repeat,noRoll),once);
    const ended=rule.contact(once,scene(once,actor),{...repeat,reason:'end'},()=>4);
    assert.equal(ended.units[other].hp,93);
    assert.equal(rule.contact(ended,scene(ended,actor),{...repeat,reason:'end',revision:ended.revision},noRoll),ended);
  });
}
module.exports={each,host,Timing,cold,focus,scene,p,cells,links};
if(require.main===module)run();
