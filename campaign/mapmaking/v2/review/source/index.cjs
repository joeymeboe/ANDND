'use strict';
// Offline, read-only evidence. A match can never remove a source hold.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const placement=require('../../../../room-build/placement/coordinates.cjs');
const survey=require('../../../../room-build/authoring/register.cjs');
const geometry=require('../../../../room-geometry43.cjs');
const {PNG,compare,overlay}=require('./compare.cjs');
const home=path.resolve(__dirname,'../../../../../private');
const out=path.join(home,'mapmaking/v2/review/source');
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
const hash=data=>digest(JSON.stringify(data));
const check=ok=>{if(!ok)throw Error('Invalid source review input')};
function read(name){
  const f=path.resolve(home,name),s=fs.lstatSync(f);
  check(f.startsWith(home+'/')&&s.isFile()&&fs.realpathSync(f)===f&&
    s.nlink===1&&s.uid===process.getuid()&&!(s.mode&0o077));
  return fs.readFileSync(f);
}
function write(name,bytes){
  const dest=path.join(out,name),tmp=dest+'.'+crypto.randomUUID();
  fs.writeFileSync(tmp,bytes,{mode:0o600,flag:'wx'});
  fs.renameSync(tmp,dest);
}
function sources(){
  const pins=read('room-builder/v1/2.1/sources.json');
  const {base,sourceFiles}=JSON.parse(pins);
  const map=read('campaigns/stage5/map-native.png');
  const full=read('campaigns/production-maps/house43/full.json');
  const plan='../stage5/map-native.png';
  check(sourceFiles.plan==='campaigns/stage5/map-native.png'&&digest(full)===geometry.full&&
    base.geometry===geometry.full&&digest(map)===base[plan]);
  const g=JSON.parse(full);
  check(g.inputs[plan]===base[plan]);
  const input=read('mapmaking/v1/root/inputs.json');
  const {register:r,inputs}=JSON.parse(input);
  check(r.edition===g.edition&&r.revision===g.revision&&r.step===placement.unitsPerSquare);
  const provenance={mapSha256:base[plan],geometrySha256:geometry.full,ledgerSha256:digest(pins),
    inputsSha256:digest(input),toolSha256:hash([__filename,require.resolve('./compare.cjs'),
      require.resolve('../../../../room-build/placement/coordinates.cjs'),
      require.resolve('../../../../room-build/authoring/register.cjs')].map(f=>digest(fs.readFileSync(f))))};
  return {g,r,inputs,map,provenance};
}

function project({g,r,inputs},proposal){
  const {target:id,candidate:c}=proposal,room=r.rooms[id],place=g.places[id];
  const input=inputs.filter(i=>i.id===id);
  check(input.length===1&&(!input[0].entry||equal(input[0].entry.room,room)));
  check(room.id===id&&room.reference===place.source&&room.registration.floor===place.floor&&
    room.registration.layer===place.layer&&room.hold==='centers-only'&&!room.outline);
  const floor=g.floors[place.floor],{origin,bounds}=survey.reference(place.cells);
  check(equal(r.floors[place.floor],floor)&&equal(bounds,room.registration.bounds)&&
    equal(origin,room.registration.origin)&&place.cells.length===room.samples.length);
  const coord=placement.reference(floor,bounds);
  // These are registration controls only. Never count one as a wall.
  for(const cell of place.cells){
    const sample=room.samples.find(s=>equal(cell.at,s.at));
    const point=coord.center(cell.at);
    check(sample&&equal(sample.point,point.slice(0,2))&&equal(sample.pixel,cell.center)&&
      coord.toPlan(point).every((n,i)=>Math.abs(n-cell.center[i])<1e-6));
  }
  check(c.basis==='cells-only'&&c.width===coord.width&&c.depth===coord.depth&&
    c.internal.length===0&&c.loops.length>0);
  const lines=[];
  for(const loop of c.loops){
    check(loop.length>=4);
    for(const [i,a] of loop.entries()){
      const b=loop[(i+1)%loop.length];
      check(a.length===2&&a.every(n=>Number.isInteger(n/r.step))&&
        Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])===r.step);
      const opening=room.contacts.some(({measure:{edge}})=>equal(edge,[a,b])||equal(edge,[b,a]));
      lines.push({from:coord.toPlan([...a,0]),to:coord.toPlan([...b,0]),opening});
    }
  }
  return {lines,tolerance:floor.fit.tolerance,calibrationSha256:hash({floor,bounds,origin})};
}

function proposals(a){
  check(a.version===2);
  const items=a.survey.corrections.filter(c=>c.type==='outline');
  const held=a.rows.filter(r=>r.holds.includes('independent-outline')).map(r=>r.id);
  check(items.length===a.survey.report.outlinesProposed&&new Set(held).size===held.length&&
    equal(held.sort(),items.map(c=>c.target).sort())&&
    equal(items,a.survey.rows.flatMap(row=>row.corrections.filter(c=>c.type==='outline'))));
  return items;
}
function cached(key){
  try{
    const {row,checksum}=JSON.parse(read(path.join(out,key+'.json')));
    check(hash(row)===checksum&&row.key===key&&row.overlay===key+'.png'&&
      digest(read(path.join(out,row.overlay)))===row.overlaySha256);
    return row;
  }catch{return null}
}
function batch(){
  const assessment=read('mapmaking/v2/build/assessment.json');
  const items=proposals(JSON.parse(assessment)),src=sources();
  const summary={total:items.length,matched:0,flagged:0,unknown:0,edges:0,
    supported:0,clear:0,shifted:0,uncertain:0};
  let image,reused=0;
  const rows=items.map(item=>{
    const {lines,tolerance,calibrationSha256}=project(src,item);
    const provenance={...src.provenance,proposalSha256:hash(item),calibrationSha256};
    const key=hash(provenance),hit=cached(key);
    if(hit){reused++;return hit}
    image??=PNG.sync.read(src.map);
    const result=compare(image,lines,tolerance);
    const bytes=overlay(image,result.details);
    const row={id:item.target,key,provenance,tolerancePx:tolerance,...result,
      overlay:key+'.png',overlaySha256:digest(bytes)};
    write(row.overlay,bytes);
    write(key+'.json',JSON.stringify({row,checksum:hash(row)}));
    return row;
  });
  for(const row of rows){
    summary[row.status]++;
    for(const k of ['edges','supported','clear','shifted','uncertain'])summary[k]+=row.comparison[k];
  }
  const index={version:1,advisory:true,inputSha256:digest(assessment),summary,rows};
  write('index.json',JSON.stringify(index));
  return {...summary,reused};
}
function main(){
  fs.mkdirSync(out,{recursive:true,mode:0o700});
  check(fs.realpathSync(out)===out&&!(fs.statSync(out).mode&0o077));
  try{return batch()}
  catch(err){
    // Invalidate the head on a missing input, even if an older run succeeded.
    write('index.json',JSON.stringify({version:1,advisory:true,error:'unverified-source',
      inputSha256:null,summary:null,rows:[]}));
    throw err;
  }
}
if(require.main===module){
  try{console.log(JSON.stringify(main()))}
  catch{console.error('Source comparison failed. Check the pinned map, survey and assessment.');process.exitCode=1}
}
module.exports={main,sources,proposals,project};
