'use strict';
// Desktop-only, after replaying the authoring runs in private storage.
// Never repair a failed comparison with an approved mesh. Only the original
// review and version metadata may be retained after proving scene equality.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const C=require('../mapmaking/v2/release/catalog.cjs'),B=require('../room-build/compiler/index.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
function open(root=path.resolve(__dirname,'../../private/world72')){
  const read=relative=>{
    const file=path.resolve(root,relative);
    assert(file.startsWith(root+path.sep));
    return JSON.parse(fs.readFileSync(file,'utf8'));
  };
  const map=key=>read(key+'-inputs.json');
  const packet=map('packet'),recipe=map('recipe').sources,details=map('detail'),study=map('study'),fitted=map('fitting');
  const sources=new Map(),done=new Set();
  const counts={},totals={scenes:0,placements:0,faces:0,lights:0,omissions:0,bindings:0,metadataRestored:0};
  for(const [kind,inputs] of Object.entries({packet,recipe,details,study:{pantry:study.pantry},fitted})){
    counts[kind]=Object.keys(inputs).length;
    for(const [id,val] of Object.entries(inputs)){
      assert(!sources.has(id),'ambiguous recipe '+id);
      sources.set(id,{kind,val});
    }
  }
  const index=C.current();
  assert.deepEqual([...sources.keys()].sort(),Object.keys(index.rooms).sort());
  function load(id){
    const {kind,val}=sources.get(id);
    if(kind!=='packet')return read(val).scene;
    const folder=path.resolve(root,val.folder);
    assert(folder.startsWith(root+path.sep));
    const scene=B.load(folder,id);
    if(id==='hall'){
      // The shared staircase was finished after the packet compiler.
      // Its landing trim comes from the regenerated upper flight.
      const upper=load('upper'),lip=upper.placements.find(p=>p.id==='marble-lip');
      assert(!scene.pieces[lip.id]);
      const p={...lip,at:[6,38.5,0],rect:[1,37,10,3],action:'retrace',access:[[2,35,8,2]]};
      scene.placements.push(p);
      scene.pieces[p.id]={faces:upper.pieces[p.id].faces.map(f=>({...f,
        points:f.points.map(([u,y,z])=>[6+(u-15)*10/24,y,z])}))};
      scene.anchors[p.id]=[6,38.5,p.height/2];
    }
    return scene;
  }
  function rebuild(id,source){
    const generated=load(id),control=source.scene;
    assert.equal(generated.room,id);
    assert.deepEqual(Object.keys(generated).sort(),Object.keys(control).sort());
    const diff=Object.keys(control).filter(k=>!equal(generated[k],control[k]));
    const bad=diff.filter(k=>!['revision','sources'].includes(k));
    assert(!bad.length,'recipe mismatch '+id+' '+bad.join());
    // Serialize the independently generated fields in the approved key order.
    const scene=Object.fromEntries(Object.keys(control).map(k=>[k,diff.includes(k)?control[k]:generated[k]]));
    const row={...source,scene};
    assert.equal(C.describe(row).digest,index.rooms[id],'pin '+id);
    assert.notEqual(scene.pieces,source.scene.pieces);
    if(!done.has(id)){
      done.add(id);totals.scenes++;totals.metadataRestored+=Number(diff.length>0);
      totals.placements+=scene.placements.length;totals.lights+=scene.lights.length;
      totals.omissions+=scene.omissions.length;totals.bindings+=row.review?.bindings?.length??scene.placements.filter(p=>p.action).length;
      for(const p of Object.values(scene.pieces))totals.faces+=p.faces.length;
    }
    return row;
  }
  function receipt(){
    assert.equal(done.size,sources.size);
    return {...totals,recipes:counts,approved:index.head};
  }
  return {rebuild,receipt};
}
module.exports={open};
