'use strict';
// Desktop only. Whole scenes and all diagnostics stay in private build storage.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {colors}=require('../../room-art31.cjs');
const {open}=require('../assets/library/index.cjs');
const {clearance}=require('../placement/clearance/index.cjs');
const {assemble}=require('../placement/assembly/index.cjs');
const {expand}=require('../authoring/groups/groups.cjs');
const {review}=require('../authoring/workflow/review.cjs');
const {inspect}=require('../authoring/pilot/index.cjs');
const {fit,walls}=require('../placement/solver/fit.cjs');
const {overlay}=require('./overlay.cjs');
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
const hash=x=>digest(JSON.stringify(x));
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error('Scene held'),{reason:code})};
const token=id=>typeof id==='string' && /^[a-z][a-z0-9-]{0,95}$/.test(id) && id!=='constructor';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function save(p,value) {
  const tmp=p+'.'+crypto.randomUUID();
  fs.writeFileSync(tmp,typeof value==='string'?value:JSON.stringify(value),{mode:0o600,flag:'wx'});
  fs.renameSync(tmp,p);
}
function engine() {
  const files=[__filename,require.resolve('./overlay.cjs')];
  for(const area of ['placement','authoring']) {
    const root=path.join(__dirname,'..',area);
    for(const f of fs.readdirSync(root,{recursive:true}).sort())
      if(f.endsWith('.cjs'))files.push(path.join(root,f));
  }
  return hash([colors,files.map(f=>digest(fs.readFileSync(f)))]);
}
function pilot(root=process.cwd()) {
  const base=path.resolve(root,'private/room-builder/v1');
  const load=file=>read(path.join(base,file));
  const packet=load('2.5/pilot.json'), brief=load('2.5/brief.json');
  const registered=load('2.1/den.json'), room=load('2.1/register.json').rooms[packet.file.room];
  const choices=load('2.5/choices.json');
  const result=inspect(packet,brief,registered);
  check(result.assembly && equal(result.report,load('2.5/report.json')) &&
    room.contacts.some(c=>c.token===registered.door.token&&c.reverse===registered.door.reverse),'pilot-source');
  return {room,packet,brief,roles:choices.role};
}
function prepare(entry,lib,version) {
  const {room,packet,brief,roles={}}=entry;
  const {context,file,recipe}=packet;
  check(token(room.id)&&file.room===room.id&&equal(room.outline,context.outline),'room');
  const tree=expand(file,context,recipe);
  check(review(tree.file,context,brief).status==='candidate','author-review');
  const queries=tree.file.objects.map(m=>({kind:m.kind,support:typeof m.support==='string'?m.support:'top'}));
  for(const m of tree.omissions)queries.push({kind:m.kind,support:m.role==='art'?'wall':
    m.kind==='chair'?'floor':'top'});
  const sources={room:hash(room),indicators:hash(packet),brief:hash(brief),roles:hash(roles),
    engine:version,library:lib.dependencies([],queries).revision};
  return {room,packet,roles,sources,tree,revision:hash(sources)};
}
// Resolve ordinary model preferences against available placements. If a
// named design is too large, try a fitting member of the same family.
function preferences(job,lib,mask) {
  const byID=new Map(job.tree.file.objects.map(m=>[m.id,m]));
  const catalog=lib.catalog, {outline}=job.room;
  const env={catalog,mask,boundary:walls(outline),mid:[outline.width/2,outline.depth/2],
    ceiling:18,tick:()=>{}};
  const variants={};
  for(const [design,ids] of Object.entries(job.roles).sort(([a],[b])=>a<b?-1:a>b?1:0)) {
    const ref=catalog.models.find(v=>v.id===design);
    if(!ref||ref.support!=='floor')continue;
    for(const id of ids) {
      const marker=byID.get(id);
      if(!marker||marker.kind!==ref.kind||marker.support!==ref.support)continue;
      const {poses}=fit(marker,env,{allow:()=>true,base:()=>0,layer:()=>'floor',accept:()=>true});
      const possible=new Set(poses.map(p=>p.model));
      const delta=m=>Math.abs(m.height-ref.height)*2+
        Math.abs(m.footprint[0]-ref.footprint[0])+Math.abs(m.footprint[1]-ref.footprint[1]);
      const choice=lib.byKind(marker.kind,marker.support).filter(v=>possible.has(v.id))
        .sort((a,b)=>delta(a)-delta(b))[0];
      if(choice)variants[id]=choice.id;
    }
  }
  return variants;
}
function scene(job,lib) {
  const {room,packet,tree,sources,revision}=job;
  const interactions=packet.context.actions.map(a=>({action:a.action,side:a.wall}));
  const mask=clearance(room,{interactions}), variants=preferences(job,lib,mask);
  const plan=assemble(packet,lib.catalog,mask,{variants});
  const pieces={},anchors={}, ids=new Map(plan.placements.map(p=>[p.id,p]));
  for(const m of tree.file.objects)check(!m.required||ids.has(m.id),'missing-required');
  for(const p of plan.placements) {
    const piece=lib.piece(p.model,p.at,p.turn,colors);
    // Vertices are shared within a mesh. Shift each physical point once.
    const shifted=new Set();
    for(const f of piece.faces)for(const pt of f.points)if(!shifted.has(pt)) {
      shifted.add(pt);
      for(let i=0;i<3;i++)pt[i]=Math.round((pt[i]+p.offset[i])*1e6)/1e6;
      check(pt[2]>=0&&pt[2]<=18&&pt[0]>=p.rect[0]-1e-5&&pt[0]<=p.rect[0]+p.rect[2]+1e-5&&
        pt[1]>=p.rect[1]-1e-5&&pt[1]<=p.rect[1]+p.rect[3]+1e-5,'mesh-hull');
    }
    pieces[p.id]=piece;
    anchors[p.id]=p.at.map((v,i)=>v+p.offset[i]+(i===2?p.height/2:0));
  }
  const coverage={requested:tree.file.objects.length+tree.omissions.length,
    required:tree.file.objects.filter(m=>m.required).length,placed:ids.size,omitted:plan.omissions.length,
    controls:plan.placements.filter(p=>p.action).length,lights:plan.lights.length};
  check(coverage.requested===coverage.placed+coverage.omitted&&coverage.controls===interactions.length,'coverage');
  const data={...plan,outline:room.outline,revision,sources,anchors,pieces,coverage};
  return {data,diagram:overlay(data,mask)};
}
// A desktop build may supply a reviewed library directly. Indicators never
// select executable code or an asset path. The dependency pin is still
// computed from the queried families in prepare(), including new variants.
function build(entries,dir,{library:lib=open()}={}) {
  check(Array.isArray(lib?.catalog?.models) && typeof lib.dependencies==='function' &&
    typeof lib.piece==='function','library');
  const version=engine(), index={version:1,rooms:{}};
  const counts={rebuilt:0,reused:0};
  fs.mkdirSync(dir,{mode:0o700,recursive:true});
  check(fs.realpathSync(dir)===path.resolve(dir)&&!(fs.statSync(dir).mode&0o077),'private-output');
  const file=path.join(dir,'current.json');
  const previous=fs.existsSync(file)?read(file):null;
  for(const item of [...entries].sort((a,b)=>a.room.id<b.room.id?-1:a.room.id>b.room.id?1:0)) {
    const id=item.room.id;
    try {
      check(token(id)&&!Object.hasOwn(index.rooms,id),'room-id');
      const job=prepare(item,lib,version), rev=job.revision, old=previous?.rooms[id];
      const base=path.join(dir,rev), model=base+'.json', drawing=base+'.svg';
      if(old?.revision===rev && fs.existsSync(model)&&fs.existsSync(drawing)&&
         digest(fs.readFileSync(model))===old.digest&&digest(fs.readFileSync(drawing))===old.overlay) {
        index.rooms[id]=old;
        counts.reused++;
      } else {
        const {data,diagram}=scene(job,lib);
        save(model,data);
        save(drawing,diagram);
        index.rooms[id]={revision:rev,digest:hash(data),overlay:digest(diagram),coverage:data.coverage};
        counts.rebuilt++;
      }
    }catch(e){
      save(path.join(dir,'failure.json'),{room:token(id)?id:null,id:e.id??null,
        reason:e.reason??e.code??'build-error',conflicts:e.conflicts??[]});
      throw e;
    }
  }
  check(entries.length>0,'empty');
  if(!equal(previous,index)) {
    if(previous)save(path.join(dir,'previous.json'),previous);
    save(file,index);
  }
  return {index,counts};
}
function load(dir,id) {
  const row=read(path.join(dir,'current.json')).rooms[id];
  check(row&&/^[a-f0-9]{64}$/.test(row.revision),'unknown-revision');
  const bytes=fs.readFileSync(path.join(dir,row.revision+'.json'));
  check(digest(bytes)===row.digest,'scene-integrity');
  const scene=JSON.parse(bytes);
  check(scene.revision===row.revision&&scene.room===id,'scene-identity');
  return scene;
}
module.exports={pilot,build,load,hash};
if(require.main===module) {
  try{
    const {index,counts}=build([pilot()],path.resolve('private/room-builder/v1/3.5/built'));
    console.log(JSON.stringify({...counts,coverage:Object.values(index.rooms)[0].coverage}));
  }catch(e){console.error('Room build held. See the private failure report.');process.exitCode=1;}
}
