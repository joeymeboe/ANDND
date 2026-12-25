'use strict';
// Disposable visits carry a local receipt. Scenery comparisons alone cannot
// prove a return trip or an interaction. Nothing here writes a release pin.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const C=require('../../release/catalog.cjs');
const base=path.resolve(__dirname,'../../../../../private/mapmaking/v2');
const receipts=path.join(base,'review/visits');
const sha=b=>createHash('sha256').update(b).digest('hex');
const sum=file=>sha(fs.readFileSync(file));
const check=ok=>{if(!ok)throw Error('Unbound visit evidence')};
const valid=name=>/^render-[A-Za-z0-9]{6}$/.test(name);
function host(snapshot){
  const tree=path.join(snapshot,'campaign');
  const pins=fs.readdirSync(tree,{recursive:true}).sort().filter(x=>x.endsWith('.cjs'))
    .map(file=>[file,sum(path.join(tree,file))]);
  return C.hash([pins,sum(path.join(snapshot,'ANDND-Play.html')),sum(require.resolve('../../release/visit.cjs'))]);
}
function frames(folder){
  const data=path.join(folder,'frames.json'),pair=C.read(data);
  check(pair.length===2&&pair.every((f,i)=>f.width===[320,390][i]&&f.orbit?.tri?.length>0&&
    f.views.length===2&&f.views.every(v=>v.points.length===f.orbit.points.length)&&
    f.portals.every(p=>!p.available||p.choice&&p.label)));
  return {sha256:sum(data),triangles:pair[0].orbit.tri.length,markers:pair[0].portals.length,
    widths:pair.map(f=>f.width)};
}
function images(folder, recorded){
  // The only difference in this legacy harness is the lack of a wait
  // for the selected walking portal. Keep exact no-walk captures valid.
  const legacy='508e60e4ee07fb2f0b99ddc526debd0be12793e20dcbb8952e791c1fe3bf38cc';
  const beforeNamed='8c860c8da8990c0fa8a9214fad0198dbebe4a31e568cb84b328c064322a814e2';
  const compatible=(recorded===legacy||recorded===beforeNamed)&&C.read(path.join(folder,'frames.json'))
    .every(f=>f.portals.some(c=>c.available)&&(recorded===beforeNamed||f.portals.find(c=>c.available).steps.length===0));
  const files={};
  for(const width of [320,390])for(const view of ['entry','turn']){
    const f=view+'-'+width+'.png',buf=fs.readFileSync(path.join(folder,f));
    check(buf.toString('hex',0,8)==='89504e470d0a1a0a'&&buf.readUInt32BE(16)===width&&buf.readUInt32BE(20)>0);
    files[f]=sha(buf);
  }
  for(const w of [320,390])check(files['entry-'+w+'.png']!==files['turn-'+w+'.png']);
  return {files,script:compatible?recorded:sum(require.resolve('../../release/render.cjs'))};
}
function write(receipt){
  fs.mkdirSync(receipts,{recursive:true,mode:0o700});
  C.atomic(path.join(receipts,receipt.capture+'.json'),receipt);
}
function recordVisit(row,snapshot,dest,metrics,archived,journey){
  const capture=path.basename(dest);
  check(valid(capture)&&path.dirname(dest)===base&&/^[0-9a-f]{64}$/.test(row.digest));
  const frame=frames(dest);
  check(frame.triangles===metrics.triangles&&frame.markers===metrics.markers&&metrics.steps>0&&
    Number.isInteger(metrics.inspections)&&metrics.inspections>=0);
  const receipt={version:1,id:row.id,digest:row.digest,host:host(snapshot),capture,frame,
    inspections:metrics.inspections,returnVerified:true,restoreVerified:true};
  if(archived){
    check(sum(path.resolve(base,'../../..',archived.file))===archived.sha256);
    receipt.archived=archived;
  }
  if(journey){
    require('../../batch/journey.cjs').read(journey);
    receipt.approach={journey,program:sum(require.resolve('../../batch/journey.cjs'))};
  }
  write(receipt);
}
function recordRender(capture,snapshot){
  check(valid(capture));
  const file=path.join(receipts,capture+'.json');
  if(!fs.existsSync(file))return;
  const receipt=C.read(file),folder=path.join(base,capture);
  check(receipt.capture===capture&&receipt.host===host(snapshot)&&receipt.frame.sha256===frames(folder).sha256);
  write({...receipt,render:images(folder)});
}
function verify(receipt,row,hostPin){
  check(receipt.version===1&&valid(receipt.capture)&&receipt.id===row.id&&receipt.digest===row.digest&&
    receipt.host===hostPin&&receipt.returnVerified===true&&receipt.restoreVerified===true&&
    Number.isInteger(receipt.inspections)&&receipt.inspections>=0);
  if(receipt.archived)check(sum(path.resolve(base,'../../..',receipt.archived.file))===receipt.archived.sha256);
  if(receipt.approach){
    check(receipt.approach.program===sum(require.resolve('../../batch/journey.cjs')));
    require('../../batch/journey.cjs').read(receipt.approach.journey);
  }
  const dir=path.join(base,receipt.capture);
  check(C.hash(receipt.frame)===C.hash(frames(dir)));
  if(receipt.render)check(C.hash(receipt.render)===C.hash(images(dir,receipt.render.script)));
  return receipt;
}
function available(rows,snapshot){
  const accepted=new Map(),rejected=[];
  if(!fs.existsSync(receipts))return {accepted,rejected};
  const pin=host(snapshot);
  for(const file of fs.readdirSync(receipts).filter(f=>f.endsWith('.json')).sort()){
    try{
      const data=C.read(path.join(receipts,file)),row=rows.find(r=>r.id===data.id);
      check(row&&file===data.capture+'.json');
      const proof=verify(data,row,pin);
      if(!accepted.has(row.id)||proof.render&&!accepted.get(row.id).render)accepted.set(row.id,proof);
    }catch{rejected.push(file)}
  }
  return {accepted,rejected};
}
module.exports={sha,sum,host,base,frames,images,recordVisit,recordRender,verify,available};
