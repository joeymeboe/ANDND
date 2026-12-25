'use strict';
const {assert,point,cold,setup,view}=require('./dm-spell-instant.cjs');
const sha=v=>require('node:crypto').createHash('sha256').update(JSON.stringify(v)).digest('hex');
const die=n=>n===20?12:1;
function site(h,actor='hero',rank=h.level,context='field'){
  const f=setup(h,actor,rank,context);
  const {s,q}=f;
  q.targets=[];q.decision='opaque';
  const a=f.a=s.localChoice;a.place='room';
  return f;
}
function add(f,type,copper,quantity=1){
  f.s.casters[f.actor].components.items.push({id:'bag-'+type,type,quantity,copper,owner:f.actor});
}
function roster(n,type='elemental',cr=1){
  return Array.from({length:n},(_,i)=>({id:'visitor-'+i,template:'synthetic',kind:'creature',type,cr,
    place:'room',position:point(1+i),hp:20,maxHp:20,initiativeMod:1}));
}
function awaken(f){
  const {s,q,a,actor}=f;
  q.targets=['guardian'];
  s.units[actor].languages=['common'];
  Object.assign(s.units.guardian,{size:'small',type:'beast',position:point(1),scores:{int:3}});
  Object.assign(a,{target:'guardian',touch:true,language:'common'});
  add(f,'agate',100000);
  return f;
}
function summons(f){
  const {s,q,a}=f;
  const type=q.id==='conjure-woodland-beings'?'fey':'elemental';
  Object.assign(a,{templatesApproved:true,placement:true,contactFree:true});
  if(q.id==='conjure-elemental'){
    q.point=point(3);
    for(const i of [3,4])for(const r of [0,1])for(const z of [0,1])
      if(r||z)s.places.room.cells.push({q:i,r,z});
    Object.assign(a,{element:'fire',roster:roster(1,type,q.rank),filled:true,matchedMaterial:true});
    a.roster[0].element='fire';
  }else{
    a.group=2;
    a.roster=roster(q.rank===6?4:2,type,1);
    a.materialSubstitute=true;
    q.point=point(1);
  }
  return f;
}
function commit(f,draw=die){
  const {engine,s,q}=f;
  const approval=engine.quote(s,q);
  const out=engine.commit(s,q,approval,null,draw);
  if(!out.pending)return out;
  assert.deepEqual(out.casters,s.casters);
  const n=out.pending.remaining;
  const mid=engine.progress(out,out.revision,n-1,false,draw);
  assert.deepEqual(mid.casters,s.casters);
  const done=engine.progress(mid,mid.revision,1,false,draw);
  assert.deepEqual(done,engine.progress(cold(mid),mid.revision,1,false,draw));
  const cancelled=engine.progress(mid,mid.revision,0,true,()=>assert.fail());
  assert.deepEqual(cancelled.casters,s.casters);assert(!cancelled.last?.local);
  return done;
}
function run(h,build,check,edges,last=7,contexts=['field']){
  const outputs=[];
  for(const actor of ['hero','ally'])for(let rank=h.level;rank<=last;rank++)
    for(const context of contexts){
      const f=build(site(h,actor,rank,context)),{engine,s,q}=f;
      const before=cold(s),out=commit(f);
      assert.deepEqual(s,before);
      assert.equal(out.last.local.id,h.id);
      assert.equal(out.casters[actor].pools['slot-'+rank].remaining,s.casters[actor].pools['slot-'+rank].remaining-1);
      assert.deepEqual(out.casters[f.other],s.casters[f.other]);
      check(f,out);
      const quote=engine.quote(s,q);
      s.localChoice.reviewed=false;
      assert.throws(()=>engine.commit(s,q,quote,null,()=>assert.fail()));
      outputs.push({actor,rank,context,seconds:out.clock,digest:sha(out)});
    }
  edges();
  console.log(JSON.stringify({id:h.id,outputs}));
}
module.exports={run,site,commit,roster,awaken,summons,add,die,assert,point,cold,view,sha};
