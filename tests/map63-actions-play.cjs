'use strict';
// Start with the same counted and surveyed example as the single-target
// test. Supply data, never target positions, visited flags or out-of-band IDs.
const A=require('node:assert/strict');
const {pilot,register}=require('./map63-interiors-play.cjs');
const description={
  ...pilot,inventory:{...pilot.inventory,notes:pilot.inventory.notes+' Inspect the wardrobe.'},
  inspect:[
    {key:'marks',target:'chest',name:'Inspect the chest',text:'A mark on the lid matches one in the lining.'},
    {key:'lid',target:'chest',name:'Trace the carving',text:'The carving shows a crescent.',cost:2,after:['marks']},
    {key:'lining',target:'chest',name:'Study the lining',text:'The stitching forms a pine tree.',cost:3,after:['marks']},
    {key:'crest',target:'wardrobe',name:'Compare the crest',text:'A crescent above a pine tree matches both marks.',after:['lid','lining']}
  ]
};
const prefix='inspect-e1-',id=k=>prefix+k;
const sample=()=>register(description);
function journey(data=sample()){
  const {fixture}=require('../tools/architecture_audit/code/journey53.cjs');
  const {route}=require('./open-world-journey.cjs');
  const f=fixture(undefined,true);
  const src=require('../campaign/shared-world/index.cjs').catalog();
  A.equal(src.data.revision,data.revision);
  const room='interior-e1',env=data.environment.areas[room];
  const keys=['marks','lid','lining','crest'];
  for(const key of keys){
    const a=env.anchors[id(key)];
    A.equal(a.kind,'event');A.equal(a.fittings.length,1);
    A.equal(env.objects[a.fittings[0]].pieces[0][0],key==='crest'?'arched-wardrobe':'banded-trunk');
    if(key!=='crest')A.deepEqual(a,env.anchors[id('marks')]);
  }
  const staticData=JSON.stringify([env.objects,env.interior]);
  for(const r of description.inspect)for(const value of [id(r.key),r.name,r.text])A(!staticData.includes(value));
  function state(run,expected){
    A.equal(run.scene().place,room);
    const seen=run.offers().filter(a=>a.op==='subject'&&a.target.startsWith(prefix));
    A.deepEqual(seen.map(a=>a.target).sort(),expected.map(id).sort());
    for(const a of seen)A.equal(a.label,description.inspect.find(r=>id(r.key)===a.target).name);
  }
  const offer=tag=>a=>a.op==='subject'&&a.target===tag||a.op==='go'&&f.dm.linkAnchor(a.target)===tag;
  function walk(run,tag){
    const node=src.nodes[run.scene().place],to=node.at(node.env.anchors[tag].at);
    A(run.offers().some(offer(tag)));
    const steps=route(node,run.scene().position,to);
    for(const xy of steps)run.choose(a=>a.op==='step'&&String(a.target)===String(node.at(xy)));
    A.deepEqual(run.scene().position,to);
    return steps.length;
  }
  function apply(run,key,expected){
    const start=run.state.play.clock,revision=run.state.play.revision;
    run.choose(offer(id(key)));
    const spec=description.inspect.find(r=>r.key===key);
    A.equal(run.state.play.clock-start,spec.cost??1);
    A.equal(run.state.play.revision,revision+2);
    A.equal(run.state.play.journey.done.filter(k=>k===id(key)).length,1);
    state(run,expected);run.resume();state(run,expected);
  }
  f.choose('follow');f.choose('go');f.choose(a=>a.destination==='street');
  const exterior=f.scene().place,approach=walk(f,'enter-e1'),front=f.scene().position;
  f.choose(offer('enter-e1'));state(f,['marks']);
  const arrival=f.raw,steps=walk(f,id('marks')),atTarget=f.raw;
  apply(f,'marks',['lid','lining']);
  const revealed=f.raw;
  const alternate=fixture(f.dm,revealed);
  apply(alternate,'lining',['lid']);apply(alternate,'lid',['crest']);
  apply(f,'lid',['lining']);
  const oneLeft=f.raw;
  const back=walk(f,'leave-e1');
  f.choose(offer('leave-e1'));f.resume();A.deepEqual(f.scene().position,front);
  f.choose(offer('enter-e1'));f.resume();state(f,['lining']);
  walk(f,id('lining'));apply(f,'lining',['crest']);
  const across=walk(f,id('crest')),atCrest=f.raw;
  apply(f,'crest',[]);
  const spent=f.raw;
  walk(f,'leave-e1');f.choose(offer('leave-e1'));f.resume();
  A.equal(f.scene().place,exterior);A.deepEqual(f.scene().position,front);
  A(Object.values(f.state.play.members).every(m=>m.place===exterior));
  f.choose(offer('enter-e1'));state(f,[]);f.choose(offer('leave-e1'));f.resume();
  return {dm:f.dm,env,arrival,atTarget,revealed,oneLeft,atCrest,spent,
    result:{world:data.revision,approach,steps,back,across,decisions:f.state.play.revision,
      costs:description.inspect.map(r=>r.cost??1),sameSurface:3,otherSurface:1,
      bothOrders:true,restored:true,returned:true}};
}
module.exports={description,sample,journey,id};
if(require.main===module)console.log(JSON.stringify(journey().result,null,2));
