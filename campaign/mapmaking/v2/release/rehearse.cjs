'use strict';
// Isolate a candidate (including an unapproved study) from the service.
// A rehearsal has no path to promotion, or to live session data.
const fs=require('node:fs'),path=require('node:path');
const C=require('./catalog.cjs');
const {release,catalog}=require('./manage.cjs');
const {visit}=require('./visit.cjs');
const {output}=require('../index.cjs');
// Rank independently pinned changes by remaining decisions, then distance.
// Only a rehearsal can confirm that the full route is currently open.
function queue(snapshot,dir=output){
  const {rooms,head}=C.current(catalog(snapshot));
  const {rows}=C.read(path.join(dir,'assessment.json'));
  const load=name=>require(path.join(snapshot,'campaign',name+'.cjs'));
  const G=load('room-geometry43'),dm=load('dm-house43').open();
  const K=load('game-runtime').Characters.house43.creator;
  const partyBuild=K.party(K.adjust({...K.defaults('fighter'),origin:'Elf'}),K.defaults('wizard'));
  const origin=dm.scene(dm.start({play:'c'.repeat(32),seed:1,partyBuild}));
  const edges=Object.values(G.load(G.full).endpoints);
  const distances=new Map([[origin.place,0]]);
  for(const [at,hops] of distances)for(const edge of edges){
    if(edge.origin!==at||distances.has(edge.destination))continue;
    if(at===origin.place&&!origin.actions.some(a=>a.op==='go'&&a.destination===edge.destination))continue;
    distances.set(edge.destination,hops+1);
  }
  const candidates=rows.filter(r=>r.digest&&rooms[r.id]!==r.digest&&r.kind!=='shell'&&
    ['reviewed-study','existing-release'].includes(r.authority)&&distances.has(r.id))
    .map(r=>({...r,hops:distances.get(r.id)}))
    .sort((a,b)=>a.holds.length-b.holds.length||a.hops-b.hops||a.id.localeCompare(b.id));
  C.atomic(path.join(dir,'visits.json'),{head,candidates});
  return {count:candidates.length,ready:candidates.filter(c=>!c.holds.length).length};
}
function isolate(snapshot,fn){
  const work=fs.mkdtempSync(path.join(path.dirname(snapshot),'.v2-sandbox-'));
  try{
    fs.cpSync(snapshot,work,{recursive:true,filter:src=>{
      if(fs.lstatSync(src).isSymbolicLink())throw Error('Unexpected link in release');
      return true;
    }});
    return fn(work,catalog(work));
  }finally{fs.rmSync(work,{recursive:true,force:true})}
}
function candidate(id,dir=output){
  const row=C.read(path.join(dir,'assessment.json')).rows.find(r=>r.id===id);
  if(!row?.digest||!/^[a-f0-9]{64}$/.test(row.digest))throw Error('No candidate');
  const record=C.read(path.join(dir,'candidates',row.digest+'.json'));
  const match=C.describe(record);
  if(match.id!==id||match.digest!==row.digest)throw Error('Candidate changed');
  return {row,record};
}
function rehearse(id,snapshot,dir){
  const {row,record}=candidate(id,dir);
  return isolate(snapshot,(work,store)=>{
    C.publish(store,{[id]:record},{[id]:row.digest},C.current(store).head);
    const {entry,after,metrics}=visit(id,{snapshot:work,previous:snapshot});
    const dest=fs.mkdtempSync(path.join(path.dirname(output),'render-'));
    C.atomic(path.join(dest,'frames.json'),[entry,after]);
    require('../review/reconcile/proof.cjs').recordVisit(row,snapshot,dest,metrics);
    return {metrics,holds:row.holds.length,revision:row.digest,capture:path.basename(dest)};
  });
}
module.exports={rehearse,candidate,isolate,queue};
if(require.main===module){
  process.umask(0o077);
  const [id,stage='release53c',dir]=process.argv.slice(2);
  console.log(id==='--queue'?queue(release(stage),dir):rehearse(id,release(stage),dir));
}
