'use strict';
// One synthetic field case per distinct rite. All payments are made by
// the shared decision reader, including cancellation and ritual timing.
const {assert,cold,sha,site,add,point}=require('../../dm-spell-ceremony.cjs');
const {worlds}=require('../../dm-spell-containment.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const h=require('../../../campaign/spell-levels/1/ceremony.cjs');
const engine=create(library,worlds,[h]),no=()=>assert.fail('unexpected draw');
const rows=[];
let refusals=0;
function deny(fn){assert.throws(fn);refusals++}
function build(rite,actor='hero',ritual=false){
  const f=site(h,actor,1),{s,q,a,other}=f;
  s.rites={complete:true,records:[]};
  for(const [k,u] of Object.entries(s.units))Object.assign(u,{riteIdentity:'person-'+k,type:'humanoid'});
  const u=f.u=s.units[other],caster=s.units[actor];
  u.position=point(1);
  q.targets=rite==='wedding'?[actor,other]:[other];
  if(ritual)q.mode='ritual';
  Object.assign(a,{rite,approved:true,touch:true,subjects:q.targets.slice(),people:q.targets.map(k=>s.units[k].riteIdentity)});
  add(f,'powdered-silver',2500);
  if(rite==='atonement'){
    Object.assign(u,{willing:true,alignment:'NE',originalAlignment:'LG'});
    Object.assign(a,{alignmentConfirmed:true,insightReviewed:true});
    caster.insight=4;
  }
  if(rite==='coming-of-age')u.youngAdult=true;
  if(rite==='dedication'){caster.deity='fixture';u.serviceRequested=caster.deity}
  if(rite==='funeral-rite')Object.assign(u,{dead:true,hp:0,corpse:true,intactIdentity:true});
  if(rite==='bless-water')Object.assign(u,{kind:'object',container:'vial',quantity:1,
    contents:'water',custodyVerified:true});
  if(rite==='wedding'){
    Object.assign(caster,{adult:true,willing:true,consentsTo:u.riteIdentity});
    Object.assign(u,{adult:true,willing:true,consentsTo:caster.riteIdentity});
  }
  return f;
}
function reject(f,fn){
  const t=cold(f.s);
  fn(t.units[f.other],t.localChoice,t);
  deny(()=>engine.quote(t,f.q));
}
function authorize(f){
  const {s,q,a,actor}=f,quote=engine.quote(s,q);
  const n=engine.commit(s,q,quote,null,no);
  assert.deepEqual(n.casters,s.casters);
  const seconds=q.mode==='ritual'?4200:3600;
  assert.equal(n.pending.remaining,seconds);
  n.riteInterval={token:a.token,actor,stamp:n.sceneStamp,place:a.place,from:s.clock,through:s.clock+seconds,
    verified:true,revision:n.revision,people:a.people,maxFeet:10};
  return n;
}
function finish(f,n,draw=no){
  const {s,q,actor,a}=f;
  const done=engine.progress(n,n.revision,n.pending.remaining,false,draw);
  assert.equal(done.last.local.id,h.id);
  const caster=done.casters[actor];
  assert(!caster.components.items.some(i=>i.type==='powdered-silver'&&i.quantity));
  assert.equal(caster.pools['slot-1'].remaining,s.casters[actor].pools['slot-1'].remaining-Number(q.mode==='slot'));
  rows.push({actor,rite:a.rite,mode:q.mode,seconds:done.clock,digest:sha(done)});
  return done;
}
const age=build('coming-of-age','ally',true);
reject(age,u=>u.youngAdult=false);
reject(age,(_,a)=>a.rite='custom');
reject(age,(_,a,s)=>s.casters.ally.components.items.at(-1).copper=2499);
const start=authorize(age);
const mid=engine.progress(start,start.revision,4199,false,no);
mid.riteInterval.revision=mid.revision;
const interrupted=engine.progress(mid,mid.revision,0,true,no);
assert.deepEqual(interrupted.casters,age.s.casters);
assert(!interrupted.rites.records.length);
const far=cold(mid);far.riteInterval.maxFeet=11;
deny(()=>engine.progress(far,far.revision,1,false,no));
const stale=cold(mid);stale.riteInterval.token='changed';
deny(()=>engine.progress(stale,stale.revision,1,false,no));
const adult=finish(age,cold(mid));
assert.deepEqual(h.bonus(adult,age.other,'check',true),[4]);
assert.deepEqual(h.bonus(adult,age.other,'check',false),[]);
deny(()=>h.bonus(adult,age.other,'save',true));
adult.clock+=86400;
deny(()=>h.bonus(adult,age.other,'check',true));
reject(age,(_,a,s)=>s.rites=adult.rites);
const dedication=build('dedication');
reject(dedication,u=>u.serviceRequested='different');
const devotee=finish(dedication,authorize(dedication));
assert.deepEqual(h.bonus(devotee,dedication.other,'save',true),[4]);
const atone=build('atonement');
reject(atone,u=>u.willing=false);
const restored=finish(atone,authorize(atone),()=>16);
assert.equal(restored.units[atone.other].alignment,'LG');
assert.equal(restored.last.events[0].roll.total,20);
const water=build('bless-water');
reject(water,u=>u.quantity=2);
const clean=finish(water,authorize(water));
assert.equal(clean.units[water.other].contents,'holy-water');
const funeral=build('funeral-rite');
reject(funeral,u=>u.dead=false);
const body=finish(funeral,authorize(funeral));
assert(h.blocksUndead(body,funeral.other));
body.clock+=7*86400;
assert(!h.blocksUndead(body,funeral.other));
const pair=build('wedding');
reject(pair,u=>u.adult=false);
reject(pair,u=>u.consentsTo='someone-else');
const married=finish(pair,authorize(pair));
married.units.ally.position=point(6);
assert.equal(h.ac(married,'hero'),2);
married.units.ally.position=point(7);
assert.equal(h.ac(married,'ally'),0);
reject(pair,(_,a,s)=>s.rites=married.rites);
console.log(JSON.stringify({id:h.id,rows,refusals},null,2));
