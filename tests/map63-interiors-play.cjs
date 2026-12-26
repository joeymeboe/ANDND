'use strict';
// A disposable copy of an existing campaign supplies the surveyed street,
// verified join and game mechanics. No installed catalog or player storage.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),A=require('node:assert/strict');
const catalog=require('../campaign/catalog66/index.cjs');
const {pin}=require('../campaign/compiler64/verify.cjs');
const {worldRevision}=require('../campaign/offline/pack/format.cjs');
const host=require('../campaign/shared-world/data.cjs');
const pilot={
  name:'Westwind trading hall',
  text:'Candlelight glints from the desk. A broad aisle runs between the shelves.',
  inspect:{name:'Inspect the chest',text:'A blue seal marks the brass latch.'},
  inventory:{host:'desk',notes:[
    'A table. Four chairs around the table. A lamp on the table.',
    'A desk. Two candles on the desk. A chest. A wardrobe. Two shelves.',
    'Inspect the chest. Keep the aisle clear.'
  ].join('\n')}
};
function register(description=pilot){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-map63-'));
  const id='map63-control',dir=path.join(root,id);
  try{
    for(const item of ['mine','death-house','pool-road-preview'])
      fs.cpSync(path.join(catalog.root,item),path.join(root,item),{recursive:true});
    fs.mkdirSync(dir);
    const read=name=>JSON.parse(fs.readFileSync(path.join(root,'pool-road-preview',name+'.json'),'utf8'));
    const manifest=read('manifest'),pack=read('pack'),world=read('world'),interiors=read('interiors');
    manifest.id=pack.id=id;
    manifest.title=pack.title='Interior control';
    world.revision=pack.revision=pin(pack);
    Object.assign(interiors.sites.find(s=>s.anchor==='e1'),description);
    for(const [key,value] of Object.entries({manifest,pack,world,interiors}))
      fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify(value),{flag:'wx',mode:0o600});
    const list=host.registry(root);
    const current=list.entries.find(v=>v.id==='pool-road-preview');
    A.equal(current.revision,worldRevision);
    const entry=list.entries.find(v=>v.id===id);
    A.notEqual(entry.revision,current.revision);
    A.throws(()=>list.select(id,current.revision));
    const data=list.select(id,entry.revision);
    A(!JSON.stringify(data).includes('Four chairs around the table'));
    return data;
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
function journey(data){
  const {fixture}=require('../tools/architecture_audit/code/journey53.cjs');
  const f=fixture(undefined,true),{choose,scene,dm}=f;
  const src=require('../campaign/shared-world/index.cjs').catalog();
  A.equal(src.data.revision,data.revision);
  const id='interior-e1',key='inspect-e1',env=data.environment.areas[id],node=src.nodes[id];
  const names=env.objects.flatMap(o=>o.pieces.map(p=>p[0])).sort();
  A.deepEqual(names,['long-table','chair','chair','chair','chair','oil-lamp',
    'writing-desk','taper','taper','banded-trunk','arched-wardrobe','bookcase','bookcase'].sort());
  A.equal(env.interior.lights.length,3);
  A.deepEqual(env.anchors[key].fittings,[2]);
  A.deepEqual(env.anchors.e1.fittings,[1]);
  const {route}=require('./open-world-journey.cjs');
  const offer=tag=>a=>a.op==='subject'&&a.target===tag||a.op==='go'&&dm.linkAnchor(a.target)===tag;
  function walk(tag){
    const here=src.nodes[scene().place],to=here.at(here.env.anchors[tag].at);
    A(scene().actions.some(offer(tag)));
    const steps=route(here,scene().position,to);
    for(const xy of steps)choose(a=>a.op==='step'&&String(a.target)===String(here.at(xy)));
    A.deepEqual(scene().position,to);
    return steps.length;
  }
  choose('follow');choose('go');choose(a=>a.destination==='street');
  const exterior=scene().place,approach=walk('enter-e1'),front=scene().position;
  choose(offer('enter-e1'));
  A.equal(scene().place,id);
  A.deepEqual(scene().position,node.at(env.interior.door));
  A(Object.values(f.state.play.members).every(m=>m.place===id));
  f.resume();
  const arrival=f.raw,steps=walk(key),atTarget=f.raw;
  const before=scene().actions.find(offer(key)),clock=f.state.play.clock;
  A(before);
  choose(offer(key));
  const inspectionCost=f.state.play.clock-clock;
  A.equal(inspectionCost,1);
  f.resume();
  A(f.state.play.journey.done.includes(key));
  A(!scene().actions.some(offer(key)));
  const checked=f.raw,back=walk('leave-e1');
  choose(offer('leave-e1'));f.resume();
  A.equal(scene().place,exterior);
  A.deepEqual(scene().position,front);
  A(Object.values(f.state.play.members).every(m=>m.place===exterior));
  choose(offer('enter-e1'));f.resume();
  A(!scene().actions.some(offer(key)));
  choose(offer('leave-e1'));f.resume();
  A.deepEqual(scene().position,front);
  return {arrival,atTarget,checked,env,key,dm,result:{
    world:data.revision,prior:worldRevision,groups:env.objects.length,models:names.length,
    lights:env.interior.lights.length,cells:env.cells.length,approach,steps,back,inspectionCost,
    decisions:f.state.play.revision,resumed:true,reentered:true,returned:true}};
}
module.exports={pilot,register,journey};
if(require.main===module)console.log(JSON.stringify(journey(register()).result,null,2));
