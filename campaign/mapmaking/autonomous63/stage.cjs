'use strict';
// Disposable unified bundles only. V2's describe/publish require measured
// room scenes and a live registration audit. Reuse its atomic JSON and hash,
// with distinct file names and a recoverable intent for this different format.
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {isDeepStrictEqual:equal}=require('node:util');
const {hash,read,atomic}=require('../v2/release/catalog.cjs');
const {create}=require('../v2/unified/reader.cjs');
const sides=['left','right'];
const marker='disposable-unified-63.json';
const check=(ok,why)=>{if(!ok)throw Error(why)};
const valid=id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,95}$/.test(id)&&!(id in Object.prototype);
const table=rooms=>Object.fromEntries(Object.entries(rooms).sort(([a],[b])=>a<b?-1:a>b?1:0));
const index=rooms=>({head:hash(rooms),rooms});
const filename=(side,digest)=>side+'-'+digest+'.json';
function workspace(dir,fn){
  const root=path.resolve(dir);
  check(fs.realpathSync(root)===root,'indirect rehearsal directory');
  const fd=fs.openSync(root,fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
  try{
    // Linux flock is held by this open file description until close, even
    // after the helper exits. An interrupted process leaves no stale PID lock.
    const lock=spawnSync('/usr/bin/flock',['-n','3'],{stdio:['ignore','ignore','ignore',fd]});
    check(lock.status===0,'rehearsal locked or lock unavailable');
    const file=name=>path.join(root,name);
    function get(name){
      const st=fs.lstatSync(file(name));
      check(st.isFile()&&st.nlink===1,'invalid rehearsal file');
      return read(file(name));
    }
    function put(name,value){
      atomic(file(name),value);
      fs.fsyncSync(fd);
      check(hash(get(name))===hash(value),'failed rehearsal readback');
    }
    function store(side,geo){
      const digest=hash(geo),name=filename(side,digest);
      if(!fs.existsSync(file(name)))put(name,geo);
      check(hash(get(name))===digest,'immutable bundle conflict');
      return digest;
    }
    function verify(side){
      const row=get(side+'.json');
      check(row.head===hash(table(row.rooms)),'invalid catalog head');
      for(const [id,digest] of Object.entries(row.rooms)){
        check(valid(id)&&typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest),'invalid catalog record');
        const geo=get(filename(side,digest));
        check(hash(geo)===digest,'invalid bundle digest');
        create(geo);
      }
      return row;
    }
    function inspect(){
      const both=sides.map(verify);
      return {heads:both.map(r=>r.head),rooms:both.map(r=>r.rooms)};
    }
    return fn({root,get,put,store,inspect,exists:name=>fs.existsSync(file(name))});
  }finally{fs.closeSync(fd)}
}
function init(dir,seed={}){
  check(fs.realpathSync(path.dirname(dir))===path.resolve(path.dirname(dir)),'indirect parent');
  fs.mkdirSync(dir,{mode:0o700});
  return workspace(dir,({root,store,put,inspect})=>{
    for(const side of sides){
      const rooms={};
      for(const [id,geo] of Object.entries(seed)){
        check(valid(id),'invalid seed');
        create(geo);
        rooms[id]=store(side,geo);
      }
      put(side+'.json',index(table(rooms)));
    }
    put(marker,{version:1,root});
    return inspect();
  });
}
function open(dir,fn){
  return workspace(dir,w=>{
    check(equal(w.get(marker),{version:1,root:w.root}),'foreign rehearsal directory');
    return fn(w);
  });
}
function inspect(dir){return open(dir,w=>w.inspect())}
function stage(dir,{id,geo,evidence,approval},{afterFirst}={}){
  const bundle=hash(geo);
  check(valid(id)&&evidence?.verified===true&&equal(evidence.holds,[]),'unverified candidate');
  check(approval?.decision==='test-only'&&typeof approval.reviewer==='string'&&approval.reviewer.trim()&&
    approval.id===id&&approval.bundle===bundle&&approval.evidence===hash(evidence)&&
    Array.isArray(approval.heads)&&approval.heads.length===2,'stale or missing approval');
  create(geo);
  const authorization=hash(approval);
  return open(dir,w=>{
    const current=w.inspect();
    const prior=w.exists('intent.json')?w.get('intent.json'):null;
    const recovered=prior?.authorization===authorization;
    if(prior&&!prior.complete&&!recovered)throw Error('different transaction pending');
    const before=recovered?prior.before:current;
    check(equal(before.heads,approval.heads)&&equal(before.rooms[0],before.rooms[1])&&
      before.rooms.every((rooms,i)=>hash(table(rooms))===before.heads[i]),'stale catalog heads');
    const desired=index(table({...before.rooms[0],[id]:bundle}));
    const intent={authorization,before,id,bundle,head:desired.head};
    if(recovered)check(equal(prior,{...intent,complete:prior.complete}),'invalid recovery intent');
    function permitted(state){
      const retryComplete=recovered&&prior.complete;
      state.heads.forEach((h,i)=>check(h===desired.head||(!retryComplete&&h===before.heads[i]),
        "concurrent catalog change"));
    }
    permitted(current);
    if(!recovered)w.put('intent.json',{...intent,complete:false});
    for(const [i,side] of sides.entries()){
      const state=w.inspect();
      permitted(state);
      if(state.heads[i]!==desired.head){
        check(w.store(side,geo)===bundle,'changed candidate');
        w.put(side+'.json',desired);
        check(equal(w.inspect().rooms[i],desired.rooms),'catalog readback mismatch');
        if(i===0)afterFirst?.();
      }
    }
    const result=w.inspect();
    check(result.rooms.every(r=>equal(r,desired.rooms)),'divergent catalogs');
    if(!recovered||!prior.complete)w.put('intent.json',{...intent,complete:true});
    return {...result,previous:before.heads,recovered,published:false,authorization};
  });
}
module.exports={hash,init,stage,inspect};
