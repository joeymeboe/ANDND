'use strict';
// Reuse the public earned actors and the actual shared decision reader.
const {assert,point:p,cold,setup,view,paid,run}=require('./dm-spell-instant.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {earned}=require('./dm-spell-earned.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const counter=require('../campaign/spell-levels/3/counterspell.cjs');
const timing=require('../game/spell-timing.js'),Focus=require('../campaign/spell-focus.cjs');
const Links=require('../campaign/spell-engine/links.cjs'),C=require('../campaign/spell-engine/conditions.cjs');
const worlds=s=>({...view(s),id:'room',entities:Object.entries(s.units).map(([id,u])=>({
  id,kind:u.kind??'creature',position:u.position,team:id==='guardian'?'enemy':'ally'}))});
const no=()=>assert.fail('unexpected draw'),fail=()=>1,pass=()=>20;
const clock=(s,n,handler)=>{
  const next=Links.advance(s,n);
  return handler?.reconcile?handler.reconcile(s,next):next;
};
function turn(s,k){
  return {...cold(s),revision:s.revision+1,turnNo:s.turnNo+1,turnSerial:s.turnSerial+1,
    turn:timing.next(s.turn,k)};
}
function action(s,kind,fields={}){
  return {kind,actor:s.turn.active,turn:s.turnNo,instance:2,revision:s.revision,stamp:s.sceneStamp,
    contactFree:true,reviewed:true,place:'room',...fields};
}
function configure(f){
  const {s,actor,other,q}=f;
  s.turn=timing.start(actor,[actor,other,'guardian']);s.turnNo=s.turnSerial=1;
  for(const u of Object.values(s.units))Object.assign(u,{size:'medium',saves:{dex:0,str:0,con:0}});
  s.units[other].position=p(12);s.units.guardian.willing=false;
  const a=s.localChoice;
  Object.assign(a,{place:'room',contactFree:true});
  q.decision=a.token;q.targets=['guardian'];
  if(q.id==='grasping-vine'){
    Object.assign(a,{origin:p(5),ground:true,target:'guardian'});
  }else if(q.id==='watery-sphere'){
    q.targets=[];
    Object.assign(a,{origin:p(9),ground:true,complete:true,exitChoices:true,
      order:['guardian'],exits:{guardian:p(11)}});
  }else{
    s.units.guardian.position=p(5);
    Object.assign(a,{target:'guardian',willing:false});
  }
  return f;
}
function cast(h,k='hero',r=4){return configure(setup(h,k,r))}
function later(s,fn,e,die=fail){
  const before=cold(s),out=fn(s,e,worlds(s),die);
  assert.deepEqual(s,before);
  assert.deepEqual(out,fn(cold(s),cold(e),worlds(s),die));
  assert.equal(out.revision,s.revision+1);
  assert.deepEqual(out.casters,s.casters);
  assert.throws(()=>fn(out,e,worlds(out),no));
  return out;
}
function boundary(h){
  const rows=[];
  for(const actor of ['hero','ally']){
    const {s,q,other}=cast(h,actor);
    s.casters[other]={...cold(earned(other,counter.id).caster),components:s.casters[other].components};
    s.counterOffers={[other]:[actor]};
    const engine=create(library,worlds,[h,counter]),approval=engine.quote(s,q);
    const before=cold(s);
    for(const invalidate of [a=>a.localChoice.reviewed=false,a=>a.localChoice.contactFree=false,
      a=>a.localChoice.rank++,a=>a.localChoice.actor=other,a=>a.sceneStamp+='x',
      a=>a.units.guardian.saves.str++,a=>a.places.room.authorized=false]){
      const stale=cold(s);invalidate(stale);
      assert.throws(()=>engine.commit(stale,q,approval,null,no));
    }
    assert.throws(()=>engine.quote(s,{...q,point:p(3)}));
    assert.throws(()=>engine.quote(s,{...q,decision:'another'}));
    const pending=engine.commit(s,q,approval,null,no);
    assert(pending.interrupt);
    const offers=engine.offers(pending);
    const veto=engine.respond(cold(pending),offers.find(o=>o.approval?.rank===4),no);
    assert(veto.last.countered&&!veto.effects.length);
    const pass=offers.find(o=>o.kind==='pass');
    const stale=cold(pending);stale.localChoice.reviewed=false;
    assert.throws(()=>engine.respond(stale,pass,no));
    const out=engine.respond(pending,pass,fail);
    assert.deepEqual(out,engine.respond(cold(pending),cold(pass),fail));
    assert.equal(out.last.local.id,h.id);
    for(const t of [pending,veto,out])
      assert.equal(t.casters[actor].pools['slot-4'].remaining,before.casters[actor].pools['slot-4'].remaining-1);
    assert.deepEqual(s,before);
    assert.equal(Focus.current(out,actor).spell,h.id);
    const exp=clock(out,60,h);
    assert.equal(Focus.current(exp,actor),null);
    assert(!exp.effects.some(t=>t.spell===h.id));
    const drop=cold(out);Focus.release(drop,actor);drop.revision++;
    const released=h.reconcile?h.reconcile(out,drop):drop;
    assert.deepEqual(released.effects,[]);
    if(h.reconcile)assert.deepEqual(released.waterEnds,exp.waterEnds);
    rows.push({id:h.id,actor,veto:veto.last.countered,resumed:out.last.local.instance,
      expires:exp.clock,release:released.effects.length});
  }
  return rows;
}
if(require.main===module){
  const results=['grasping-vine','otilukes-resilient-sphere','watery-sphere']
    .flatMap(id=>boundary(require('../campaign/spell-levels/4/'+id+'.cjs')));
  console.log(JSON.stringify({results}));
}
module.exports={assert,configure,cast,clock,later,action,turn,p,cold,run,paid,no,pass,fail,worlds,Focus,C};
