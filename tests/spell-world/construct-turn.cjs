'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {handlers,fixture,scene}=require('../dm-spell-local.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {cold}=require('./knowledge.cjs');
const {p}=require('./geometry.cjs');
const {area}=require('../../campaign/spell-world/movement.cjs');
const {execute}=require('../../campaign/spell-world/constructs.cjs');
const C=require('../../campaign/spell-engine/controlled.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const rule=handlers.find(h=>h.id==='animate-objects'),none=()=>assert.fail('Unexpected roll');
function run(actor,attack){
  const {state:s,q,other}=fixture(rule,actor,5,'room','cast'),member='medium';
  q.targets=[member];s.offer.subjects=q.targets;delete s.units.huge;
  s.turnNo=1;s.areas={mud:area([p(2,1)],{difficult:true})};
  s.units.rival={place:'room',position:p(5,1),kind:'creature',hp:20,maxHp:20,ac:12,conditions:[]};
  const engine=create(library,scene,[rule]);
  const paid=engine.commit(s,q,engine.quote(s,q),null,none),instance=paid.revision;
  const order=attack?{kind:'attack',permitted:true,target:'rival'}:
    {kind:'move',permitted:true,place:'room',destination:p(4,1)};
  const instructed=C.command(paid,{revision:paid.revision,actor,targets:[member],instance,turn:1,order});
  const review={reviewed:true,round:1,instance,caster:actor,target:member};
  const reassigned=C.event(instructed,{...review,controller:actor,kind:'assign',to:other,revision:instructed.revision});
  const current=C.event(reassigned,{...review,revision:reassigned.revision,kind:'round',order:[member]});
  const open=C.event(current,{...review,revision:current.revision,kind:'offer',controller:other});
  const from=open.units.medium.position,path=[p(2,1),p(3,1),p(4,1)];
  const cmd={...review,actor,member,from,path,place:'room',kind:attack?'strike':'move',pathReviewed:true,
    receiver:'rival',turn:1,sensesReviewed:true,magical:false,endTurn:true,contactFree:true,
    reactionsClear:true,targetVerified:true,revision:open.revision,controller:other,stamp:s.sceneStamp};
  const frame=(v,k)=>({...scene(v),actor:k,id:'room',revision:v.revision});
  const before=cold(open);
  for(const patch of [{controller:actor},{reactionsClear:false},{contactFree:false},{endTurn:false},
    {pathReviewed:false},{round:2},{path:[p(4,1)]},{path:[...path,p(5,1),p(4,1)]},
    {path:[p(2,1),from,p(2,1),from,...path.slice(0,2)]}]){
    assert.throws(()=>execute(open,{...cmd,...patch},frame,none));
  }
  assert.throws(()=>execute(open,cmd,v=>frame(v,actor),none));
  const fixed=cold(open);fixed.units.medium.mode='fixed';assert.throws(()=>execute(fixed,cmd,frame,none));
  const blocked=cold(open);blocked.areas.wall=area([p(2,1)],{barrier:true});
  assert.throws(()=>execute(blocked,cmd,frame,none));
  const suppressed=cold(open);suppressed.effects[0].suppressed=true;
  assert.throws(()=>execute(suppressed,cmd,frame,none));
  let count=0;
  const out=execute(cold(open),cmd,frame,attack?()=>[11,3,5][count++]:none);
  eq(open,before);eq(out.revision,open.revision+1);eq(out.controlled.order,[]);eq(out.turn,open.turn);
  eq(out.units.medium.position,p(4,1));eq(out.lastConstruct.walk.feet,20);eq(out.casters,paid.casters);
  eq(out.units.rival.hp,attack?11:20);eq(count,attack?3:0);
  assert.throws(()=>execute(out,{...cmd,revision:out.revision},frame,none));
  const ended=Links.advance(cold(out),60);
  eq(ended.units.medium.kind,'object');eq(ended.units.medium.position,p(4,1));
  assert(!ended.controlled);
  return {actor,controller:other,kind:cmd.kind,feet:20,rolls:count,retainedPosition:true,orderConsumed:true};
}
console.log(JSON.stringify([run('hero',true),run('ally',false)]));
