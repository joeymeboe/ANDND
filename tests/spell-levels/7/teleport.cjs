'use strict';
const {site,assert,point:p,cold,view,sha}=require('../../dm-spell-ceremony.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const h=require('../../../campaign/spell-levels/7/teleport.cjs');
const eq=assert.deepStrictEqual;
const table={circle:[0,0,0,100],object:[0,0,0,100],familiar:[5,8,11,76],casual:[33,10,10,47],
  once:[43,10,20,27],description:[43,10,20,27],false:[50,50,0,0]};
const categories=['mishap','similar','off','target'];
for(const [kind,freq] of Object.entries(table)){
  const expected=freq.flatMap((n,i)=>Array(n).fill(categories[i]));
  eq(expected,Array.from({length:100},(_,i)=>h.outcome(kind,i+1)));
}
function fixture(k,familiarity,mode,object=false){
  const f=site(h,k,7,mode),{s,a,q,other}=f;
  s.places.room.plane='material';
  s.teleportRoutes={post:{place:'room',actor:k,authorized:true,known:true,revision:4,plane:'material',
    feet:100,position:p(20),familiarity,sequence:'door',item:'badge'}};
  s.circles={door:{place:'room',position:p(20),approved:true,permanent:true}};
  s.circleKnowledge={[k]:['door']};
  s.teleportObjects={badge:{holder:k,from:'post',withinSixMonths:true,verified:true}};
  s.casters[k].components.items.push({id:'badge',owner:k,type:'marker',quantity:1});
  s.units[other].position=p(2);
  Object.assign(a,{kind:'journey',route:'post',routeRevision:4,surveyed:true,contactFree:true});
  q.targets=[k,other];
  if(object){
    q.targets=['token'];
    s.units.token={place:'room',position:p(1),kind:'object',unattended:true,feet:[10,3,3],hp:20,maxHp:20};
    const map=s=>{const v=view(s);v.entities.find(x=>x.id==='token').kind='object';return v};
    f.engine=create(library,map,[h]);
  }
  return f;
}
const draw=values=>(n,i)=>{eq(n,values[i][0]);return values[i][1]};
function stage(f,rolls){
  const {s,q,engine}=f,quote=engine.quote(s,q),before=sha(s);
  assert(!JSON.stringify(quote).includes('familiarity'));
  const out=engine.commit(s,q,quote,null,draw(rolls));
  eq(out,engine.commit(cold(s),cold(q),cold(quote),null,draw(rolls)));eq(sha(s),before);
  eq(out.casters[q.actor].pools['slot-7'].remaining,0);eq(out.turn.actions,0);
  assert(out.travelPending);eq(out.last.local.id,h.id);return out;
}
function event(s){
  const t=s.travelPending;
  return {actor:t.actor,revision:s.revision,instance:t.instance,attempt:t.attempts.length,stamp:s.sceneStamp,reviewed:true};
}
function aim(s,result,n){
  return {...event(s),route:'post',kind:'arrival',approved:true,projectionVerified:true,contactFree:true,
    result,to:{place:'room',position:p(n)},positions:s.travelPending.from.map((v,i)=>p(n+i))};
}
const rows=[];
for(const actor of ['hero','ally'])for(const context of ['board','room','field']){
  const f=fixture(actor,'familiar',context);
  const m=stage(f,[[100,5],[10,2],[10,4],[10,3]]);
  for(const k of f.q.targets)eq(m.units[k].hp,111);
  assert.throws(()=>h.land(m,aim(m,'target',20)));
  function again(s,rolls){
    const e={...event(s),kind:'reroll'},n=h.reroll(s,e,draw(rolls),view(s));
    eq(n,h.reroll(cold(s),e,draw(rolls),view(s)));eq(n.casters,s.casters);
    assert.throws(()=>h.reroll(n,e,draw(rolls),view(n)));return n;
  }
  if(context==='field'){
    for(const mutate of [t=>t.teleportRoutes.post.authorized=false,t=>t.units[f.other].instance='replacement',
      t=>t.units[f.other].position=p(6),t=>t.units.guardian.heldBy=actor]){
      const v=cold(m);mutate(v);
      assert.throws(()=>h.reroll(v,{...event(v),kind:'reroll'},()=>100,view(v)));
    }
  }
  const r=again(m,[[100,1],[10,3],[10,4],[10,5]]);
  const o=again(r,[[100,14],[10,2],[10,5],[8,3]]);
  const e={...aim(o,'off',22),feetTimes100:1000,direction:3};
  assert.throws(()=>h.land(o,{...e,direction:2}));
  const n=h.land(o,e);eq(n,h.land(cold(o),cold(e)));assert(!n.travelPending);
  eq(n.units[actor].position,p(22));eq(n.units[f.other].position,p(23));eq(n.units[actor].hp,99);
  eq(n.lastJourney.attempts.length,3);assert.throws(()=>h.land(n,e));
  rows.push({actor,context,case:'two-mishaps-off',digest:sha(n)});
  if(context!=='field')continue;
  const object=stage(fixture(actor,'false',context,true),[[100,51]]);
  const d=aim(object,'similar',15);
  assert.throws(()=>h.land(object,d));
  const taken=cold(object);taken.units.token.heldBy=actor;
  assert.throws(()=>h.land(taken,{...d,similarityApproved:true}));
  const revoked=cold(object);revoked.teleportRoutes.post.known=false;
  assert.throws(()=>h.land(revoked,{...d,similarityApproved:true}));
  const moved=h.land(object,{...d,similarityApproved:true});eq(moved.units[actor].position,p(0));
  eq(moved.units.token.position,p(15));rows.push({actor,context,case:'false-object',digest:sha(moved)});
  for(const mode of ['circle','object']){
    const path=fixture(actor,mode,context),cast=stage(path,[[100,1]]);
    assert.throws(()=>h.land(cast,aim(cast,'target',10)));
    const arrived=h.land(cast,aim(cast,'target',20));eq(arrived.units[actor].position,p(20));
    rows.push({actor,context,case:mode,digest:sha(arrived)});
    if(mode==='circle')path.s.circleKnowledge[actor]=[];
    else path.s.teleportObjects.badge.withinSixMonths=false;
    assert.throws(()=>path.engine.quote(path.s,path.q));
  }
  for(const change of [s=>s.units[f.other].willing=false,s=>s.units[f.other].hidden=true,
    s=>s.units[f.other].position=p(3),s=>s.teleportRoutes.post.plane='other',s=>s.teleportRoutes.post.known=false]){
    const bad=cold(f.s);change(bad);assert.throws(()=>f.engine.quote(bad,f.q));
  }
  const bad=fixture(actor,'familiar',context,true);
  bad.s.units.token.feet[0]=11;assert.throws(()=>bad.engine.quote(bad.s,bad.q));
}
console.log(JSON.stringify({distribution:table,rows}));

