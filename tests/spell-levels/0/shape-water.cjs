'use strict';
const assert=require('node:assert/strict');
const {fixture,scene,none}=require('../../spell-world/authority.cjs');
const {p,cold}=require('../../spell-world/travel.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {create}=require('../../../campaign/spell-session.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const {key}=require('../../../campaign/spell-world/geometry.cjs');
const Timing=require('../../../game/spell-timing.js');
const h=require('../../../campaign/spell-levels/0/shape-water.cjs');
function setup(actor){
  const f=fixture(actor,h.id,0,{build:h.handler}),{s,q,a}=f;
  const site=s.places.room;
  site.medium={};site.waterVolumes={};site.waterCapacity={};
  for(const [token,i] of [['pool',6],['bowl',2],['brook',4],['distant',7]]){
    site.waterVolumes[token]={kind:'water',instance:'portion-'+i,revision:1,position:p(i,0),
      sizeFeet:[5,5,5],measured:true,occupancyReviewed:true,bed:'land',flowing:token==='brook'};
    site.medium[key(p(i,0))]='water';
  }
  const above=p(6,0,1);
  site.cells.push(above);site.links.push({from:p(6,0),to:above,walk:false,spread:true,feet:5});
  for(const to of [above,p(3,0)]){
    site.medium[key(to)]='air';site.waterCapacity[key(to)]=[5,5,5];
  }
  q.targets=[];q.mode='cantrip';
  delete a.subject;delete a.touch;
  s.casters[actor].components.canSpeak=false;
  return f;
}
function select(f,s,token,kind,opts={}){
  const w=s.places.room.waterVolumes[token];
  for(const k of Object.keys(f.a))delete f.a[k];
  Object.assign(f.a,{token,kind,instance:w.instance,materialRevision:w.revision,waterVisible:true,...opts});
  f.q.revision=s.revision;f.q.point=cold(w.position);
}
function cast(f,s){
  const {q,engine,handlers}=f,prior=cold(s),quote=engine.quote(s,q);
  assert.equal(quote.pool,null);
  const book=segment(library,scene,s,handlers),cmd={kind:'confirm',choice:q,quote,replace:null};
  const rec=book.append(book.begin(),cmd,none),n=book.restore(cold(rec));
  assert.deepEqual(n,rec.state);assert.deepEqual(s,prior);
  assert.equal(n.turn.actions,0);assert.equal(n.last.local.id,h.id);
  assert.deepEqual(n.casters,s.casters);assert.deepEqual(n.units,s.units);assert.deepEqual(n.last.rolls,[]);
  assert.throws(()=>book.append(rec,cmd,none));
  return {n,digest:hash(rec)};
}
function later(s){
  const n=cold(s),k=n.turn.active;
  n.turn=Timing.next(Timing.next(s.turn,k==='hero'?'ally':'hero'),k);
  n.turnNo+=2;n.revision+=2;return n;
}
function preview(f,s){
  const {handlers,q}=f;
  const geometryFor=state=>{
    const {cells,links}=state.places.room;
    const ids=Object.keys(state.units).filter(k=>!state.units[k].hidden);
    return {id:'room',mode:'room',stamp:state.sceneStamp,feet:5,cells,links,
      observers:{[q.actor]:{ids,cells}},permitted:{[q.actor]:[h.id]},
      rays:cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})))};
  };
  const session=create({library,geometryFor,handlers,candidates:()=>[{choice:q,target:'Freeze water'}]});
  const first=session.menu({state:s,revision:1},'room');
  assert.equal(first.actions.length,1);assert.equal(first.actions[0].verb,'ability');
  const held=session.execute(s,first.resolve(first.stamp,first.actions[0].id),none);
  const review=session.menu({state:held,revision:2},'room');
  assert.deepEqual(review.actions.map(a=>a.verb),['confirm','cancel']);
  const shown=[first.actions,first.stamp,review.actions,review.stamp];
  assert(!/watcher|portion|occupied|pool|hidden/.test(JSON.stringify(shown)));
  return shown;
}
function run(actor){
  const f=setup(actor),{s,q,a,other,engine}=f;
  const report={actor,cls:s.casters[actor].cls,rank:0};
  const denied=(st=s)=>assert.throws(()=>engine.quote(st,q));
  const see=(st,token='pool')=>h.project(st,'room',token);
  select(f,s,'distant','freeze');denied();
  select(f,s,'pool','freeze');
  const orig=engine.quote(s,q);
  denied({...s,pendingContacts:[{reason:'enter'}]});
  for(const mutate of [w=>w.kind='oil',w=>w.sizeFeet[0]=5.1,w=>w.measured=false,
    w=>w.instance='replacement',w=>w.revision++,w=>w.occupancyReviewed=false]){
    const bad=cold(s);mutate(bad.places.room.waterVolumes.pool);denied(bad);
  }
  const changed=cold(s);changed.places.room.waterVolumes.pool.sizeFeet[0]=4;
  assert.throws(()=>engine.commit(changed,q,orig,null,none));
  s.blocked=6;denied();delete s.blocked;
  a.waterVisible=false;denied();a.waterVisible=true;
  const stale=cold(s);stale.units.watcher.position=p(6,0);denied(stale);
  const hidden=cold(stale);hidden.units.watcher.hidden=true;
  const twin=cold(hidden);twin.units.watcher.position=p(5,0);
  const shown=preview(f,twin);assert.deepEqual(preview(f,hidden),shown);report.preview=hash(shown);
  assert.throws(()=>engine.commit(hidden,q,orig,null,none));
  const failed=cast(f,hidden);
  assert.equal(see(failed.n),null);assert.equal(failed.n.effects.length,0);report.concealed=failed.digest;
  const ice=cast(f,s);report.freeze=ice.digest;
  assert(see(ice.n).frozen);assert(see(advance(ice.n,3599)).frozen);
  assert.equal(see(advance(ice.n,3600)),null);
  const altered=cold(ice.n);altered.places.room.waterVolumes.pool.instance='replacement';
  assert.equal(see(altered),null);
  const replaced=cold(ice.n);replaced.places.room.waterVolumes.pool.revision++;
  assert.equal(see(replaced),null);
  const medium=cold(ice.n);medium.places.room.medium[key(p(6,0))]='land';assert.equal(see(medium),null);
  const second=later(ice.n);
  select(f,second,'bowl','shape',{form:'ring',motion:'turn'});
  const shape=cast(f,second);report.shape=shape.digest;
  assert.deepEqual(see(advance(shape.n,6),'bowl'),{kind:'shape',form:'ring',motion:'turn',
    elapsed:6,until:shape.n.clock+3600});
  const full=later(shape.n);
  select(f,full,'brook','opacity',{opacity:0.25,uniform:true});denied(full);
  const suppressed=cold(full);suppressed.effects[0].suppressed=true;
  assert.equal(see(suppressed),null);denied(suppressed);
  const dismiss=(st,k=actor)=>h.dismiss(st,{actor:k,revision:st.revision,stamp:st.sceneStamp,
    instance:ice.n.last.local.instance,reviewed:true});
  assert.throws(()=>dismiss(ice.n));assert.throws(()=>dismiss(full,other));
  const released=dismiss(full);assert.equal(released.turn.actions,0);assert.equal(see(released),null);
  assert(see(released,'bowl'));assert.throws(()=>dismiss(later(released)));
  const open=later(released);
  select(f,open,'brook','opacity',{opacity:0.25,uniform:true});
  a.opacity=1.2;denied(open);a.opacity=0.25;
  const opaque=cast(f,open);report.opacity=opaque.digest;assert.equal(see(opaque.n,'brook').opacity,0.25);
  select(f,s,'pool','color',{color:'#447799',uniform:true});
  a.uniform=false;denied();a.uniform=true;
  const tint=cast(f,s);report.color=tint.digest;assert.equal(see(tint.n).color,'#447799');
  const up=p(6,0,1);
  select(f,s,'pool','move',{to:up,moveReviewed:true,contactFree:true});
  a.to=p(8,0);denied();a.to=up;
  const small=cold(s);small.places.room.waterCapacity[key(up)][0]=4;denied(small);
  const wall=cold(s);wall.places.room.links.at(-1).spread=false;denied(wall);
  const destination=cold(s);destination.places.room.medium[key(up)]='land';
  assert.throws(()=>engine.commit(destination,q,engine.quote(s,q),null,none));
  const move=cast(f,s),site=move.n.places.room;report.move=move.digest;
  assert.deepEqual(site.waterVolumes.pool.position,up);assert.equal(site.medium[key(up)],'water');
  assert.equal(site.medium[key(p(6,0))],'land');assert.equal(site.waterVolumes.pool.revision,2);
  assert.deepEqual(move.n.effects,[]);
  select(f,full,'brook','redirect',{to:p(3,0),moveReviewed:true,contactFree:true});
  const redirect=cast(f,full);report.redirect=redirect.digest;
  assert.deepEqual(redirect.n.places.room.waterVolumes.brook.flowTo,p(3,0));
  assert.deepEqual(redirect.n.effects,full.effects);assert.equal(redirect.n.effects.length,2);
  return report;
}
if(require.main===module)console.log(JSON.stringify(['hero','ally'].map(run),null,2));
