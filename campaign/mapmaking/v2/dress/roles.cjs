'use strict';
// Design identity is independent of marker ID. A shelf with towels and
// one with books share a solver kind, but cannot fill each other's role.
const {compare}=require('../../../room-build/placement/solver/fit.cjs');
const {expand}=require('../../../room-build/authoring/groups/groups.cjs');

function meaning(model) {
  if(model.kind==='shelf'){
    if(/^bookcase(?:-narrow)?$|^detail-dressed-shelf-books-/.test(model.id))return 'bookcase';
    if(model.id==='blanket-shelf')return 'linen-shelf';
    if(model.id.startsWith('generated-shelf-'))return 'open-shelf';
  }
  // Unknown designs can only substitute for themselves.
  return model.id;
}
function roles(input,intent,lib,active){
  const {file,context,recipe}=intent.entry.packet;
  const markers=expand(file,context,recipe).file.objects;
  const models=new Map(lib.catalog.models.map(m=>[m.id,m]));
  const bindings=new Map(),fixed={...input.fixed};
  const refuse=id=>{throw Object.assign(Error('Design does not match role'),{code:'semantic-role',id})};
  const source=input.semanticModels??{};
  if(Object.getPrototypeOf(source)!==Object.prototype)refuse('inventory');
  function bind(id,modelId){
    if(active&&!active.has(id))return;
    const m=markers.find(m=>m.id===id),design=models.get(modelId);
    if(!m||!design||m.kind!==design.kind||
       design.support!==(typeof m.support==='string'?m.support:'top'))refuse(id);
    const role=meaning(design);
    if(bindings.has(id)&&bindings.get(id).role!==role)refuse(id);
    const distance=v=>Math.abs(v.height-design.height)+v.footprint.reduce((n,x,i)=>n+Math.abs(x-design.footprint[i]),0);
    let choices=lib.catalog.models.filter(v=>v.kind===m.kind&&v.support===design.support&&meaning(v)===role)
      .sort((a,b)=>Number(b===design)-Number(a===design)||distance(a)-distance(b)||compare(a.id,b.id))
      .map(v=>v.id);
    if(Object.hasOwn(fixed,id)){
      if(!choices.includes(fixed[id]))refuse(id);
      choices=[fixed[id]];
    }
    bindings.set(id,{id,role,choices});
  }
  // Legacy design-to-marker tables include architectural trim, which
  // is outside furniture placement. Only existing markers participate.
  for(const [model,ids] of Object.entries(intent.entry.roles)){
    if(!Array.isArray(ids))refuse('inventory');
    for(const id of ids)if(markers.some(m=>m.id===id))bind(id,model);
  }
  for(const [id,model] of Object.entries(source))bind(id,model);
  if(input.scene?.room===input.id){
    for(const p of input.scene.placements??[]){
      if(p.kind==='shelf'&&!bindings.has(p.id)&&markers.some(m=>m.id===p.id&&m.kind===p.kind))bind(p.id,p.model);
    }
  }
  return [...bindings.values()].sort((a,b)=>compare(a.id,b.id));
}
module.exports={roles,meaning};
