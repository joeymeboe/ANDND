'use strict';
// Public World-only boundaries. Use real group writers and owner cleanup,
// without adding any new spell grant, point selection or command path.
const {ready,team,cross}=require('../../campaign/spell-world/roster.cjs');
const {assert,cold,site,point,roster,add,commit,sha}=require('../dm-spell-ceremony.cjs');
const Called=require('../../campaign/dm-spell-called.cjs');
const Conjure=require('../../campaign/dm-spell-conjuration.cjs');
const Beast=require('../../campaign/spell-levels/2/summon-beast.cjs');
const Flock=require('../../campaign/spell-levels/2/flock-of-familiars.cjs');
const Celestial=require('../../campaign/spell-levels/7/conjure-celestial.cjs');
const Summons=require('../../campaign/spell-rulings/summons.cjs');
const {land}=require('../../campaign/spell-world/space.cjs');
const {advance}=require('../../campaign/spell-engine/links.cjs');
const eq=assert.deepEqual;
const v=site(Beast.handler(s=>({opaque:s.localChoice})),'ally',6,'board');
const {actor,other}=v,grant=v.s.casters[actor].grants.find(t=>t.id===Beast.id&&t.rank===6);
v.s.summonSheets={animal:{...Beast.profile(6,'air'),allowed:[Beast.id],reviewed:true,
  attack:grant.attack,dc:grant.dc}};
Object.assign(v.a,{subjects:[],profile:'animal',form:'air',positions:[point(2)]});
add(v,'gilded-acorn',20000);
v.s.places.hall=cold(v.s.places.room);
const s=commit(v),group=s.last.local.group,member=s.summons[group].members[0];
const pre=cold(s);
function denied(state,change){
  const q=cold(state);change(q);
  assert.throws(()=>ready(q),/Unresolved spell roster/);
}
function boundary(state,id,spell,settle){
  assert(ready(state)&&ready(cold(state),3599));eq(team(state,id),'ally');
  assert.throws(()=>ready(state,3600));assert.throws(()=>ready(state,3601));
  denied(state,x=>x.effects=[]);denied(state,x=>x.effects[0].target=id);
  denied(state,x=>x.effects[0].suppressed=true);denied(state,x=>x.effects[0].instance++);
  denied(state,x=>x.units[id].hp=0);denied(state,x=>delete x.units[id]);
  denied(state,x=>delete x.units[x.effects[0].caster]);
  const expired=advance(state,3600);
  eq(expired.effects,[]);assert(expired.units[id]);assert.throws(()=>ready(expired));
  const older=sha(expired),done=settle(expired);
  assert(ready(done)&&!done.units[id]);eq(sha(expired),older);
  return {spell,live:sha(state),expired:older,settled:sha(done)};
}
const reports=[boundary(s,member,Beast.id,Summons.reconcile)];
denied(s,x=>x.units[member].rank++);denied(s,x=>x.summons[group].place='hall');denied(s,x=>x.effects[0].group='substitution');
denied(s,x=>{delete x.summons;delete x.effects});
function crossing(state,from,to){
  const ids=new Set([actor,member]);
  const landing=land(state,state.revision,to,[{id:actor,position:point(0)},{id:member,position:point(2)}]);
  assert(landing.arrived);
  const next=landing.state,copy=cold(next);
  assert.throws(()=>ready(next));assert.throws(()=>cross(state,next,new Set([actor]),from,to));
  assert.throws(()=>cross(state,next,ids,'stale',to));
  eq(copy,next);
  const stale=cold(next);stale.summons[group].instance++;
  assert.throws(()=>cross(state,stale,ids,from,to));
  const n=cross(state,next,ids,from,to);assert.strictEqual(n,next);
  copy.summons[group].place=to;eq(n,copy);assert(ready(n));
  eq(Summons.member(n,n.summons[group],member).place,to);
  return n;
}
const moved=crossing(s,'room','hall'),returned=crossing(cold(moved),'hall','room');
eq(returned.summons,s.summons);eq(s,pre);
const split=cold(s);
// Deliberately malformed multi-member input exercises the split guard.
// Actual Beast offers still create a single member.
split.summons[group].members.push('extra');
split.units.extra={...cold(split.units[member]),position:point(4)};
const partial=cold(split);partial.units[member].place='hall';
assert.throws(()=>cross(split,partial,new Set([member]),'room','hall'));
eq(partial.summons[group].place,'room');
const base=cold(v.s);
const flock=cold(base);
Called.register(flock,{id:Flock.id,actor,rank:2,instance:2},['owl','frog','bat'].map((id,i)=>({id,
  unit:{kind:'creature',place:'room',position:point(i+1),owner:actor,familiar:true,team:'ally',hp:1}})),
  3600,{stored:[],order:'independent'});
const end=(h,t)=>h.finishGroup(t,{actor,stamp:t.sceneStamp,revision:t.revision,reviewed:true,authorized:true,
  instance:2,spell:h.id,detachApproved:true,cause:'expiry'});
reports.push(boundary(flock,'owl',Flock.id,t=>end(Flock,t)));
denied(flock,t=>t.calls[0].members.pop());denied(flock,t=>t.units.bat.called++);
const celestial=cold(base),[row]=roster(1,'celestial',4);
Conjure.create(celestial,{actor,id:Celestial.id,rank:7,instance:2},[row],()=>12);
Object.assign(celestial.units[row.id],{friendly:true,alliedToParty:true});
reports.push(boundary(celestial,row.id,Celestial.id,t=>end(Celestial,t)));
denied(celestial,t=>t.units[row.id].origin.instance++);
const disputed=cold(celestial);disputed.units[row.id].alliedToParty=false;
assert.throws(()=>team(disputed,row.id));disputed.units[row.id].team='neutral';eq(team(disputed,row.id),'neutral');
const permanent=cold(base),pony={kind:'creature',owner:actor,loyal:true,hp:12,place:'room',position:point(1)};
Called.register(permanent,{id:'find-steed',actor,instance:3,rank:2},[{id:'pony',unit:pony}],null);
permanent.steedBonds={[actor]:{instance:3,absent:false,bond:{member:'pony',spell:'find-steed'}}};
eq(team(permanent,'pony'),'ally');
const absent=cold(permanent);absent.steedBonds[actor].absent=true;assert.throws(()=>team(absent,'pony'));
for(const [id,i] of [['simulacrum',4],['create-magen',5]]){
  permanent.units[id]={owner:actor,replica:i,kind:'creature',type:'construct'};
  assert.throws(()=>team(permanent,id));permanent.units[id].team='ally';eq(team(permanent,id),'ally');
}
assert(ready(permanent,99999));eq(team(permanent,other),undefined);
const unrelated={units:{fox:{kind:'creature',species:'bestial-spirit'}},summons:{old:{spell:'summon-fey'}}};
assert(ready(unrelated));eq(team(unrelated,'fox'),undefined);
const unchanged=cold(permanent);
cross(permanent,unchanged,new Set([actor]),'room','hall');eq(unchanged,permanent);
console.log(JSON.stringify({reports,roundTrip:sha(returned),permanent:sha(permanent)},null,2));
