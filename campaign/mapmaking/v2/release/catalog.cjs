'use strict';
// Desktop data only. Immutable objects, one small atomically replaced head.
// Only the offline writer can authorize a change. Phone input never selects a file.
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {fingerprint}=require('../../../room-build/visibility/index.cjs');
const home=path.resolve(__dirname,'../../../../private/mapmaking/v2/live');
const pilot='362bf4893e9366e45d4b875818c08f3a047d04736dc265c2b04c5ebb1b98f927';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const check=x=>{if(!x)throw Error('Invalid or unapproved room catalog change')};
const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const name=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,95}$/.test(x);
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function atomic(file,data){
  const tmp=file+'.'+randomUUID();
  try{
    fs.writeFileSync(tmp,JSON.stringify(data),{flag:'wx',mode:0o600,flush:true});
    fs.renameSync(tmp,file);
  }finally{fs.rmSync(tmp,{force:true})}
}
function describe({scene,registered,review}){
  const id=scene.room,outline=registered.outline;
  check(name(id)&&id===registered.id&&scene.version===1&&valid(scene.revision)&&
    registered.status==='measured'&&!registered.hold&&outline?.basis==='reviewed-mask'&&
    equal(outline,scene.outline)&&Array.isArray(scene.placements)&&Array.isArray(scene.lights));
  const digest=fingerprint(registered,scene);
  if(review===null)check(digest===pilot);
  else{
    check(review?.version===1&&review.room===id&&review.revision===scene.revision&&
      review.digest===digest&&['partial-room','open-room'].includes(review.sight)&&
      Array.isArray(review.bindings)&&review.bindings.every(b=>
        scene.placements.some(m=>m.id===b.id&&m.action&&review.bindings.some(x=>x.id===m.id&&x.action===m.action))&&
        registered.actions.some(a=>a.key===b.action&&a.visual===true)));
  }
  const record={scene,registered,review};
  return {id,digest:hash(record),record};
}
function current(dir=home){
  const file=path.join(dir,'current.json');
  if(!fs.existsSync(file))return {version:2,head:null,previous:null,rooms:{}};
  const v=read(file);
  check(v.version===2&&valid(v.head)&&(v.previous===null||valid(v.previous))&&
    v.rooms&&typeof v.rooms==='object'&&!Array.isArray(v.rooms)&&
    hash(v.rooms)===v.head&&Object.entries(v.rooms).every(([id,d])=>name(id)&&valid(d)));
  return v;
}
function fetch(dir,id,digest){
  check(valid(digest));
  const row=describe(read(path.join(dir,'objects',digest+'.json')));
  check(row.id===id&&row.digest===digest);
  return row.record;
}
function lookup(dir=home){
  let last;
  return id=>{
    try{
      const {rooms}=current(dir);
      if(!Object.hasOwn(rooms,id))return null;
      const digest=rooms[id];
      if(last?.digest!==digest)last={digest,record:fetch(dir,id,digest)};
      return last.record.scene.room===id?last.record:null;
    }catch{return null}
  };
}
// Publication checks every proposed record, including unchanged neighbors.
// Registration compares both contacts of a shared transfer with the same
// effective survey. A withdrawal removes scenery only, never a physical link.
function verify(records){
  const audit=require('../floor-audit.cjs');
  const T=require('../../../dm-house-crossings43.cjs');
  const data=require('../../../combat-space.cjs').read();
  check(!audit.transfers(data).issues.length);
  for(const record of records){
    const r=T.registeredFloor(record.registered);
    if(Object.hasOwn(data.geo.places,r.id)&&audit.registration(r,data).length)
      throw Error('Catalog registration mismatch. Check neighboring landings.');
  }
}
function write(dir,expected,fn,operation='catalog'){
  const root=path.resolve(dir,'../../../..');
  const disposable=/^\.v2-sandbox-[A-Za-z0-9]{6}$/.test(path.basename(root))&&
    path.resolve(dir)===path.join(root,'private/mapmaking/v2/live');
  const guard=head=>{
    if(disposable&&fs.realpathSync(dir)===path.resolve(dir))return;
    require('../../../../tools/architecture_audit/guidance/gate.cjs').requireGate(operation,
      {directory:fs.realpathSync(dir),expected,head});
  };
  for(const folder of ['objects','indexes'])fs.mkdirSync(path.join(dir,folder),{recursive:true,mode:0o700});
  const lock=path.join(dir,'.publishing');
  fs.mkdirSync(lock,{mode:0o700});
  try{
    const old=current(dir);
    if(old.head!==expected)throw Error('Catalog changed. Prepare against the current head.');
    const staged=new Map();
    const table=fn(old,staged),rooms=Object.fromEntries(Object.keys(table).sort().map(id=>[id,table[id]]));
    const head=hash(rooms);
    if(head===old.head)return {...old,changed:0};
    guard(head);
    verify(Object.entries(rooms).map(([id,d])=>staged.get(d)??fetch(dir,id,d)));
    for(const [digest,record] of staged)atomic(path.join(dir,'objects',digest+'.json'),record);
    const changed=[...new Set([...Object.keys(rooms),...Object.keys(old.rooms)])]
      .filter(id=>rooms[id]!==old.rooms[id]).length;
    const entry={version:2,head,previous:old.head,rooms};
    atomic(path.join(dir,'indexes',head+'.json'),rooms);
    atomic(path.join(dir,'current.json'),entry);
    return {...entry,changed};
  }finally{fs.rmdirSync(lock)}
}
// approvals maps each edited room to its independent record digest. A null
// explicitly withdraws one room. Omitted rooms always keep their revision.
function publish(dir,changes,approvals,expected){
  return write(dir,expected,(old,staged)=>{
    const rooms={...old.rooms};
    check(Object.keys(changes).length>0);
    for(const [id,input] of Object.entries(changes)){
      check(name(id)&&Object.hasOwn(approvals,id));
      if(input===null){check(approvals[id]===null&&Object.hasOwn(rooms,id));delete rooms[id];continue}
      const row=describe(input);
      // The legacy compiler also uses grid masks for provisional layouts.
      // A candidate digest is never permission to put one in the live index.
      if(Object.hasOwn(row.record.registered.outline,'preview')||row.record.review?.preview){
        const root=path.resolve(dir,'../../../..');
        check(/^\.v2-sandbox-[A-Za-z0-9]{6}$/.test(path.basename(root))&&
          fs.realpathSync(dir)===path.join(root,'private/mapmaking/v2/live'));
      }
      check(id===row.id&&approvals[id]===row.digest);
      if(require('../floor-audit.cjs').gate(row.record).status==='hold')
        throw Error('Floor coverage mismatch. Repair the candidate and prepare again.');
      const file=path.join(dir,'objects',row.digest+'.json');
      if(!fs.existsSync(file))staged.set(row.digest,row.record);
      else fetch(dir,id,row.digest);
      rooms[id]=row.digest;
    }
    return rooms;
  });
}
function rollback(dir,expected){
  return write(dir,expected,old=>{
    check(valid(old.previous));
    const rooms=read(path.join(dir,'indexes',old.previous+'.json'));
    check(hash(rooms)===old.previous);
    return rooms;
  },'rollback');
}
module.exports={home,read,atomic,hash,describe,current,lookup,verify,publish,rollback};
