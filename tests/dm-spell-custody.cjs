'use strict';
const {assert,site,run,point,add,cold,commit}=require('./dm-spell-ceremony.cjs');
function setup(f){
  const {s,a,actor}=f;
  s.places.room.plane='here';
  s.parcels={items:{},reviewed:true,vaults:{},dispatches:{}};
  const cargo=[];
  for(const [i,id] of ['cushion','packet'].entries()){
    s.parcels.items[id]={id,holder:actor,nonliving:true,size:[18,24,24]};
    cargo.push({id,offset:[i*18,0,0]});
  }
  if(f.q.id==='leomunds-secret-chest'){
    add(f,'rare-chest',500000);add(f,'chest-replica',5000);
    Object.assign(a,{chest:'bag-rare-chest',replica:'bag-chest-replica',pairVerified:true,
      contact:true,dimensionsVerified:true,layerAuthorized:true,cargo});
  }else{
    f.q.point=point(1);add(f,'courier-offering',2500);
    Object.assign(a,{contactFree:true,siteApproved:true,at:point(1)});
  }
  f.cargo=cargo;return f;
}
function event(f,out,kind,actor=f.actor){
  return {actor,kind,caster:f.actor,reviewed:true,instance:f.s.revision+1,revision:out.revision,
    stamp:out.sceneStamp,spell:f.q.id};
}
function fail(f,alter){
  alter(f);const before=cold(f.s);
  assert.throws(()=>f.engine.quote(f.s,f.q));assert.deepEqual(f.s,before);
}
function cloneStep(h,out,e){
  const next=h.follow(out,e);
  assert.deepEqual(next,h.follow(cold(out),cold(e)));assert.throws(()=>h.follow(next,e));
  return next;
}
module.exports={assert,site,run,point,cold,commit,setup,event,fail,cloneStep};
