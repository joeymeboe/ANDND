'use strict';
// Synthetic room, actual earned class grants and private decision journal.
const {assert,eq,cold,hash,p,event,change,replay,none,advance}=require('../3/catnap.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const A=require('../../spell-world/authority.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const h=require('../../../campaign/spell-levels/2/immovable-object.cjs');
const token={item:'token',objectInstance:'prop-one'};
function scene(s,k){
  const frame=A.scene(s,k);
  for(const u of frame.entities)if(s.units[u.id].kind==='object')u.kind='object';
  return frame;
}
function fixture(actor,rule,rank,mode='slot',counter=false){
  const {id}=rule,pocket=id==='wristpocket';
  const {s,q,other,handlers}=A.fixture(actor,id,rank,{counter,build:()=>rule});
  q.targets=pocket?[]:['token'];q.mode=mode;
  if(mode==='ritual')s.context='field';
  const items=s.casters[actor].components.items;
  if(pocket)items[0]={id:'book',type:'book',quantity:1,owner:actor};
  else items[0].type='gold-dust';
  const holder=pocket?actor:null;
  s.units[other].checks={str:10};
  s.units[actor].held=pocket?['token']:[];
  if(pocket)s.units[actor].items.push('token');
  s.units.token={kind:'object',instance:'prop-one',place:'room',position:p(pocket?0:1,0),heldBy:holder,
    carriedBy:holder,wornBy:null,weightLb:pocket?5:10,occupies:false,airborne:false,destroyed:false};
  s.localChoice={token:q.decision,revision:s.revision,actor,stamp:s.sceneStamp,reviewed:true,spell:id,rank,
    place:'room',...token,...pocket?{exclusive:true}:{touch:true,passwordRef:'approved',designees:['watcher']}};
  const engine=create(library,scene,handlers);
  const journal=()=>segment(library,scene,s,handlers,{execute(before,c,draw){
    if(c.kind==='respond')return engine.respond(before,c.command,draw);
    if(c.kind==='elapsed')return engine.progress(before,c.revision,c.seconds,c.interrupt,draw);
    eq(c.kind,'confirm');return engine.commit(before,c.choice,c.quote,c.replace,draw);
  }});
  return {s,q,other,engine,journal};
}
function deny(f,mutate){
  const s=cold(f.s),q=cold(f.q);mutate(s,q);
  assert.throws(()=>f.engine.quote(s,q));
}
function paid(f,reply){
  const {s,q,engine,other}=f,{actor,rank}=q,raw=cold(s),quote=engine.quote(s,q);
  const ritual=q.mode==='ritual',reader=f.journal(),command={kind:'confirm',choice:q,quote,replace:null};
  eq(quote.seconds,ritual?606:0);eq(quote.pool,ritual?null:'slot-'+rank);
  eq(quote.material,q.id===h.id?'material':null);
  const stale=cold(s);stale.units.token.instance='prop-two';
  assert.throws(()=>engine.commit(stale,q,quote,null,none));
  assert.throws(()=>engine.quote(s,{...q,decision:'other'}));
  deny(f,t=>t.units.token.weightLb+=0.1);deny(f,t=>t.localChoice.reviewed=false);
  deny(f,t=>t.units[other].items.push('token'));deny(f,t=>t.units.token.destroyed=true);
  deny(f,t=>t.casters[actor].grants=[]);deny(f,t=>t.units.twin=cold(t.units.token));
  let rec=reader.append(reader.begin(),command,none);
  eq(reader.restore(cold(rec)),rec.state);
  if(ritual){
    eq(rec.state.units,s.units);eq(rec.state.pending.remaining,606);
    const elapsed={kind:'elapsed',revision:rec.state.revision,seconds:606,interrupt:false};
    const interrupted=reader.append(rec,{...elapsed,seconds:6,interrupt:true},none);
    const stop=reader.restore(cold(interrupted));
    eq(stop.pending,null);eq(stop.units,s.units);eq(stop.casters,s.casters);eq(stop.effects,[]);
    const bad=cold(rec.state);bad.units.token.heldBy=other;
    assert.throws(()=>engine.progress(bad,bad.revision,606,false,none));
    rec=reader.append(cold(rec),elapsed,none);
  }else if(reply){
    const pending=rec.state;
    assert(pending.interrupt);eq(pending.units,s.units);eq(pending.effects,[]);
    const response=engine.offers(pending).find(x=>x.kind===reply&&
      (reply==='pass'||x.approval.rank===Math.max(3,rank)));
    assert(response);
    if(reply==='pass'){
      const changed=cold(pending);changed.units.token.instance='prop-two';
      assert.throws(()=>engine.respond(changed,response,none));
    }
    rec=reader.append(rec,{kind:'respond',command:response},none);
    const pool='slot-'+Math.max(3,rank);
    eq(rec.state.casters[other].pools[pool].remaining,s.casters[other].pools[pool].remaining-Number(reply==='counter'));
  }
  const next=reader.restore(cold(rec)),pools=cold(s.casters[actor].pools);
  if(!ritual)pools['slot-'+rank].remaining--;
  eq(next.casters[actor].pools,pools);eq(next.clock,s.clock+quote.seconds);
  if(!ritual)eq(next.turn.actions,0);
  eq(next.casters[actor].components.items[0].quantity,Number(q.id!==h.id));
  eq(s,raw);eq(rec.state,next);assert.throws(()=>reader.append(rec,command,none));
  const changed=cold(rec);changed.state.revision++;assert.throws(()=>reader.restore(changed));
  if(reply==='counter'){eq(next.effects,[]);eq(next.units,s.units);assert(next.last.countered)}
  else{eq(next.effects.length,1);eq(next.last.local.id,q.id);eq(next.effects[0].instance,next.revision)}
  return {next,receipt:hash(rec)};
}
function dispel(s,k,target){
  const a={reviewed:true,revision:s.revision,actor:k,kind:'dispel',target,rank:7,mod:4};
  const n=replay(s,t=>Links.event(t,a,none));eq(n.effects,[]);return n;
}
function suppress(s){
  const a={kind:'suppress',source:s.effects[0],reviewed:true,revision:s.revision,by:'mask',until:s.clock+30};
  const n=Links.event(s,a,none);assert(n.effects[0].suppressed);
  return n;
}
function test(actor='hero',rank=2){
  const f=fixture(actor,h,rank),{other}=f;
  deny(f,t=>t.units.token.position=p(2,0));deny(f,t=>t.localChoice.touch=false);
  deny(f,t=>t.casters[actor].components.items[0].copper=2499);
  deny(f,t=>t.casters[actor].components.items[0].type='dust');
  deny(f,t=>t.blocked=1);deny(f,t=>t.localChoice.designees=[actor]);
  const {next:n,receipt}=paid(f);
  eq(n.units,f.s.units);
  const e=n.effects[0],bonus=rank<4?0:rank<6?5:10,capacityLb=[4000,8000,20000][bonus/5];
  const duration=rank<4?3600:rank<6?86400:null;
  eq(e.dc,n.casters[actor].grants.find(g=>g.id===h.id&&g.rank===rank).dc+bonus);
  eq(e.capacityLb,capacityLb);eq(e.until,duration?n.clock+duration:null);
  assert(h.fixed(n,'token',other)&&!h.fixed(n,'token',actor)&&!h.fixed(n,'token','watcher'));
  const t=change(n,other);
  const a=event(t,other,'force',actor,{...token,movementApproved:true,contactFree:true,clear:true,
    airborne:false,path:[p(2,0),p(3,0)]});
  const fail=replay(t,x=>h.move(x,a,()=>1));
  eq(fail.units,t.units);eq(fail.turn.actions,0);eq(fail.lastObjectMove.check.passes,false);
  const win=replay(t,x=>h.move(x,a,()=>e.dc-10));
  eq(win.lastObjectMove.check.total,e.dc);eq(win.turn.actions,0);eq(win.units.token.position,p(3,0));
  assert.throws(()=>h.move(win,{...a,revision:win.revision},none));
  for(const v of [{path:[p(3,0)]},{path:[...a.path,p(4,0)]},{objectInstance:'substitute'},
    {movementApproved:false},{kind:'ordinary',paid:true},{contactFree:false}]){
    assert.throws(()=>h.move(t,{...a,...v},none));
  }
  const speak={...a,kind:'speak',matched:'approved',audible:true};
  for(const v of [{matched:'guess'},{audible:false},{actor:'watcher'},{instance:0}]){
    assert.throws(()=>h.speak(t,{...speak,...v}));
  }
  const unlocked=replay(t,x=>h.speak(x,speak));
  assert(!h.fixed(advance(unlocked,59),'token',other)&&h.fixed(advance(unlocked,60),'token',other));
  const ordinary={...a,kind:'ordinary',paid:true,revision:unlocked.revision};
  const own={...ordinary,actor,revision:n.revision};
  eq(h.move(n,own,none).units.token.position,p(3,0));
  assert.throws(()=>h.move(n,{...own,paid:false},none));
  const spent={...a,revision:fail.revision};
  assert.throws(()=>h.move(fail,spent,()=>20));
  const blocked=cold(t);blocked.walls.block={place:'room',walk:true,edges:['1,0,0>2,0,0']};
  assert.throws(()=>h.move(blocked,a,()=>20));
  const moved=h.move(unlocked,ordinary,none);
  eq(moved.units.token.position,p(3,0));eq(moved.turn,unlocked.turn);
  const masked=suppress(n);assert(!h.fixed(masked,'token',other)&&h.fixed(advance(masked,30),'token',other));
  const expired=advance(n,duration??172800);
  eq(h.fixed(expired,'token',other),!duration);
  const ended=dispel(n,actor,'token');assert(!h.fixed(ended,'token',other));eq(n.units,ended.units);
  const air=fixture(actor,h,rank);
  air.s.localChoice.passwordRef=null;air.s.places.room.cells.push(p(1,0,1));
  Object.assign(air.s.units.token,{position:p(1,0,1),airborne:true});
  const {next:above}=paid(air);
  const load=event(above,actor,'load',actor,{...token,loadApproved:true,pounds:capacityLb});
  assert.throws(()=>h.speak(above,{...speak,revision:above.revision}));
  eq(h.support(above,load).lastObjectLoad.fell,false);
  const heavy={...load,pounds:capacityLb+1,clear:true,contactFree:true,floor:true,landing:p(1,0)};
  assert.throws(()=>h.support(above,{...heavy,landing:p(2,0)}));
  const fall=replay(above,x=>h.support(x,heavy));
  assert(fall.lastObjectLoad.fell&&!fall.units.token.airborne);eq(fall.units.token.position,p(1,0));
  return {spell:h.id,actor,rank,mode:'slot',dc:e.dc,capacityLb,duration,receipt,move:hash(win),fall:hash(fall)};
}
module.exports={fixture,paid,deny,token,suppress,dispel,test};
if(require.main===module){
  const cases=[];
  if(!process.argv.includes('--all'))cases.push(test());
  else for(const actor of ['hero','ally']){
    const w=require('./wristpocket.cjs');
    for(let i=2;i<=7;i++)cases.push(test(actor,i),w.test(actor,i));
    cases.push(w.test(actor,2,'ritual'));
    for(const spell of [h,require('../../../campaign/spell-levels/2/wristpocket.cjs')])
      for(const reply of ['pass','counter']){
        const r=paid(fixture(actor,spell,2,'slot',true),reply);
        cases.push({spell:spell.id,actor,rank:2,reply,receipt:r.receipt});
      }
  }
  console.log(JSON.stringify(cases,null,2));
}
