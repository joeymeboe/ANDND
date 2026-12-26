'use strict';
// Installed in a trusted worker only. Never expose this API, raw checkpoints,
// pack reads, actor state, operation seeds or the store to the session UI.
module.exports=function runtime(factories,imports,aliases,shims,hash){
 function check(x){if(!x)throw Error('Offline session unavailable')}
 function loader(seed){
  const {Buffer,modules}=shims(hash,seed),cache=new Map();
  let closed=false;
  function load(id){
   check(!closed);
   if(Object.hasOwn(modules,id))return modules[id];
   if(cache.has(id))return cache.get(id).exports;
   check(Object.hasOwn(factories,id));
   const mod={exports:{}};cache.set(id,mod);
   function local(name){
    check(Object.hasOwn(imports[id],name));
    return load(imports[id][name]);
   }
   try{factories[id](mod,mod.exports,local,Buffer)}catch(e){cache.delete(id);throw e}
   return mod.exports;
  }
  return {load,modules,close(){closed=true;cache.clear()}};
 }
 const verified=loader();
 const packReader=verified.load('campaign/offline/pack/read.cjs');
 const identity=verified.load('campaign/offline/pack/format.cjs').identity;
 function open({read,files,store,preferences,seed,generation,sizes}){
  const lib=loader(seed),{load,modules}=lib;let closed=false;
  const pack=load('campaign/offline/pack/worker.cjs');
  check(!!read!==!!files);
  const bindings=read?pack.bind(read):pack.bindFiles(files);
  for(const [id,key] of Object.entries(aliases)){check(bindings[key]);modules[id]=bindings[key]}
  modules['campaign/session-journal40.cjs']={open:d=>d.store};
  modules['campaign/session-rule-preferences.cjs']={open:d=>d.preferences};
  // The installed reader publishes a record for each reconstructed revision.
  // Observe only during synchronous restore. Never send a record or choice.
  let replayStep;
  const records=new class extends WeakMap{
   set(state,record){
    super.set(state,record);
    replayStep?.(record.revision);
    return this;
   }
  }();
  const {adoptEffects,...reader}=load('campaign/dm-house43.cjs').open(records);
  const rolls=load('campaign/roll-public.cjs'),feedback=load('campaign/combat-feedback.cjs');
  // Keep the most recent verified checkpoints for journal projection.
  const hot=new Map(),equal=modules['node:util'].isDeepStrictEqual;
  function remember(state){
   if(Object.isFrozen(state)){
    const head=reader.head(state);
    hot.delete(head);hot.set(head,state);
    if(hot.size>10)hot.delete(hot.keys().next().value);
   }
   return state;
  }
  // Only serialize states actually issued by this reader. The request, UI,
  // receipt and save envelope never supply authority to create a checkpoint.
  function hasHead(play,head){
   return !closed&&hot.get(head)?.play.play===play;
  }
  let inspected;
  function captureHead(play,raw){
   if(inspected?.raw===raw&&hasHead(play,inspected.head))return inspected.head;
   const cp=load('campaign/offline/sync/phone.cjs').localData(play,raw).local;
   if(!cp||!hasHead(play,cp.snapshot.head))return null;
   const state=hot.get(cp.snapshot.head);
   if(cp.play!==play||cp.revision!==state.play.revision||!equal(state,cp.snapshot.state))return null;
   inspected={raw,head:cp.snapshot.head};
   return inspected.head;
  }
  function capture(play,raw){
   const state=hot.get(captureHead(play,raw));
   if(!state||!records.has(state))return null;
   const links=[];
   for(let r=records.get(state);r;r=r.prev){
    const entry=[r.head,r.survey,r.rows],events=feedback.capture(r.rows);
    if(events)entry.push(events);
    links.push(entry);
   }
   check(links.length===state.play.revision+1);
   return {state,links:links.reverse(),ledger:reader.verifiedEffects(state),dice:rolls.capture(state)};
  }
  // Called privately after the worker verifies the installation signature.
  // Rebuild the reader's linked records, including the original event rows
  // needed by the effects ledger, Game Log, roll recovery and next choice.
  const restored=new WeakSet();
  function prime(play,{state,links,ledger,dice},{recover}={}){
   const {Area}=load('campaign/game-runtime.cjs');
   check(!closed&&state.revision===reader.revision&&state.play.play===play&&
     state.play.revision===state.play.history.length&&state.play.revision<=Area.maxHistory&&
     links.length===state.play.revision+1);
   const legacy=ledger===undefined&&dice===undefined;
   check(legacy?!state.play.pending&&!recover:ledger&&dice);
   let prev=null;
   // The old format omitted combat sidecars and public roll evidence.
   // Without a pre-encounter point only a normal replay can restore them.
   if(legacy)check(!state.play.fight&&!links.at(-1)[2].some(row=>
     /^(personal\.(second-wind|false-life|healing-word|cure-wounds)$|gate\.|attempt\.|action\.)/.test(row.cause)));
   for(const [revision,[head,survey,rows,events]] of links.entries()){
    check(typeof head==='string'&&/^[0-9a-f]{64}$/.test(head)&&Array.isArray(rows)&&
      Number.isInteger(survey)&&survey>=0&&survey<=reader.surveyVersion);
    if(legacy)check(!events&&!rows.some(row=>row.cause.startsWith('encounter.')));
    if(events)feedback.prime(rows,events);
    const logPrev=prev&&(prev.rows.length||feedback.reported(prev.rows))?prev:prev?.logPrev;
    prev={head,revision,survey,rows:Area.freeze(rows),prev,logPrev};
   }
   // Prime only from an authenticated worker checkpoint. Retain the
   // irreversible grant boundary without trusting a new cache field.
   if(state.play.history.some(c=>c.economy58===1))prev.economy58=true;
   if(!legacy){
    rolls.prime(state,dice);
    adoptEffects(state,prev,ledger);
   }
   records.set(Area.freeze(state),prev);
   restored.add(state);remember(state);
   return prev.head;
  }
  function restore(saved,head){
   const known=hot.get(head);
   const progress=globalThis.resumeProgress;
   if(known&&equal(saved,known)){
    progress?.(10,8,-1,saved.play.revision);
    return remember(known);
   }
   // A sibling projection may already have verified a common ancestor.
   // Replay the remaining commands through the unchanged reader, then
   // require both the exact state and its complete hash chain to agree.
   const p=saved?.play;
   function replay(reason,start,run){
    if(!progress)return run();
    const {Area}=load('campaign/game-runtime.cjs');
    const total=p?.revision;
    if(!Number.isSafeInteger(total)||total<=start||total!==p.history?.length||total>Area.maxHistory){
     progress(11,reason);
     return run();
    }
    // Bound bridge traffic on long saves. A historical retry restarts at
    // zero. A second publication at the same revision isn't another turn.
    const stride=Math.ceil((total-start)/48);
    let last=start;
    progress(11,reason,start,total);
    replayStep=n=>{
     if(n===0&&last>0&&reason===1)last=0;
     else if(n<=last||n>total||(n<total&&n-last<stride))return;
     last=n;
     progress(11,reason,n,total);
    };
    try{return run()}finally{replayStep=undefined}
   }
   if(Array.isArray(p?.history)&&p.revision===p.history.length&&p.revision>0){
    let base;
    for(const state of hot.values()){
     const a=state.play,n=a.revision;
     if(a.play!==p.play||a.seed!==p.seed||n>=p.revision||n<=(base?.play.revision??-1)||
        (p.revision-n>8&&!restored.has(state))||!equal(a.history,p.history.slice(0,n)))continue;
     base=state;
    }
    if(base)try{
     let result=base;
     replay(2,base.play.revision,()=>{
      for(const cmd of p.history.slice(base.play.revision)){
       check(!Object.hasOwn(cmd,'head'));
       // The reader derives the transition marker from its verified
       // predecessor. Never forward a saved marker as player input.
       const {spatial,survey,worldRevision,stance,rosterCon,rosterTargets,economy58,returnTogether,...intent}=cmd;
       check(spatial===undefined||spatial===1||spatial===2);
       result=reader.choose(result,{...intent,head:reader.head(result)},spatial??false);
      }
     });
     progress?.(10,0,-1,p.revision);
     if(reader.head(result)===head&&equal(saved,result))return remember(result);
    }catch{/* The normal restore still adjudicates every mismatch. */}
   }
   const result=remember(replay(1,0,()=>reader.restore(saved,head)));
   progress?.(10,0,-1,p?.revision);
   return result;
  }
  const dm=Object.freeze({...reader,
   start:q=>remember(reader.start(q)),
   choose:(state,q,spatial)=>remember(reader.choose(state,q,spatial)),
   restore
  });
  const world=load('campaign/room-house43.cjs').open(dm);
  const desktop=load('campaign/session-desktop40.cjs');
  const limits=load('campaign/reply-limits.cjs').zeroTier;
  const engine=load('campaign/offline/sync/engine.cjs');
  const local=store&&preferences?desktop.open({store,preferences},dm,world):null;
  const flags=o=>[o.graphics===true,o.orbit===2?2:o.orbit===true,limits,o.stride===true,
   o.routine!==false,o.rolls===true,o.recover??null];
  function handle(q,o={}){
   check(local&&!closed&&['new','resume','choose','rules','rules-capability'].includes(q.op));
   return local.handle(q,...flags(o));
  }
  const magic=load('campaign/magic-map-reply.cjs').wrap(facade=>facade.handle());
  // Draw world anchors directly. On door and floor arrivals skip both
  // software-rendered pairs, including the discarded base tile pair.
  // A plain resume still supplies both fallback angles after context loss.
  let direct;
  function vectorWorld(){
   const chart=load('campaign/room-house43.cjs').bind(dm,bindings.geometry.full);
   const lookup=bindings.catalog.lookup();
   const {controls}=load('campaign/room-build/delivery/index.cjs');
   const {picks}=load('campaign/mapmaking/v2/runtime/projection.cjs');
   const {scene}=load('campaign/room-orbit-furnished.cjs');
   const {xyz}=load('campaign/room-orbit.cjs');
   const {inSquares}=load('campaign/room-build/placement/coordinates.cjs');
   // Cache only the authorized static mesh. Current anchors, masks, party,
   // routes, dynamic choices and portal labels always come from this view.
   const models=new Map();
   let bytes=0;
   function geometry(result,mounts){
     const key=JSON.stringify([result.scene,mounts]);
     let row=models.get(key);
     if(row){
       models.delete(key);models.set(key,row);
       return {orbit:{...row.staticMesh,points:result.anchors.map(p=>xyz(inSquares(p)))},starts:row.starts};
     }
     const starts=[],orbit=scene(result.visible,result.anchors,mounts,starts);
     if(!result.scene)return {orbit,starts};
     const {points,...staticMesh}=orbit,size=2*(key.length+JSON.stringify(staticMesh).length)+8*starts.length;
     if(size<=4*1024*1024){
       models.set(key,{size,staticMesh,starts});bytes+=size;
       while(models.size>8||bytes>4*1024*1024){
         const oldest=models.keys().next().value;
         bytes-=models.get(oldest).size;models.delete(oldest);
       }
     }
     return {orbit,starts};
   }
   const floor=load('campaign/connected-floors.cjs');
   const walk=load('campaign/room-walk.cjs');
   const rooms=load('campaign/mapmaking/v2/runtime/index.cjs').open(dm,lookup,
    (request,result,width,orientation)=>{
     const {anchors,actors,portals,visible}=result;
     const input=controls(anchors.length,actors,portals,request.session.actions);
     const {orbit,starts}=geometry(result,orientation.mounts);
     const remembered=floor.project({...request,visible,lookup});
     check(remembered&&request.stamp.head===dm.head(request.state));
     const frame=walk.displayed({vector:1,width,height:276,...input,orbit,walk:result.walk,floor:remembered});
     try{
       const groups=picks(result,request.scene,frame,starts);
       if(groups)frame.picks=groups;
     }catch{/* A rejected display group keeps all approved choices. */}
     const fits=()=>new TextEncoder().encode(JSON.stringify(frame)).length<=limits.frame;
     if(!fits()){delete frame.picks;check(fits())}
     return frame;
    });
   return {...world,present(state){
     const {play,actor,revision}=state.play,head=dm.head(state);
     return {actor,head,frame:null,chart:chart.present(state,{play,actor,revision,head})};
    },furnished(state,room,view,width,orbit,prepare){
     if(orbit===2)world.quoteTurn(state,room,view);
     return rooms.frame(state,room,view,width,true,true,prepare);
    }};
  }
  function render(cp,width,o,prior,q,hasReceipt=()=>false,proof){
   if(o.graphics&&o.orbit===2&&(
      cp.snapshot.state.play.fight||prior?.snapshot.state.play.fight||
      prior&&q?.op==='choose'&&(o.finishWalk||prior.snapshot.state.play.pending?.op==='go'))){
    try{
     const v=projectView(cp,width,o,prior,q,hasReceipt,direct??=vectorWorld(),proof);
     if(v.frame?.vector===1&&v.frame.orbit)return v;
    }catch{/* Fall back to ordinary presentation. Never replay a command. */}
   }
   return projectView(cp,width,o,prior,q,hasReceipt,world,proof);
  }
  function projectView(cp,width,o,prior,q,hasReceipt,renderer,proof){
   const {play,revision,snapshot,prefs}=cp;
   const session=desktop.open({
    store:{read:k=>{check(k===play);return {revision,snapshot}},
      verified:(record,values)=>record.snapshot===snapshot&&record.revision===revision&&values===prefs?proof:null,
      hasReceipt,close(){}},
    preferences:{ensure:k=>{check(k===play);return prefs},close(){}}
   },dm,renderer);
   try{
    const [graphics,orbit,,stride,routine,rolls]=flags(o);
    if(!prior)return session.handle({op:'resume',play,width},graphics,orbit,limits,false,routine,rolls,o.recover??null);
    const project=()=>session.project(q,prior,cp,graphics,orbit,stride,routine,rolls);
    if(!graphics||orbit!==2||o.magicMap===false)return project();
    return magic({handle:project},null,{magic:1,orbit:1,floor:1,magicMap:1,magicBattle:o.magicBattle===false?0:1});
   }finally{session.close()}
  }
  function resume(cp,width,o={}){
   check(!closed&&cp&&generation);
   const proof=engine.bind(dm,generation).inspect(cp);
   return render(cp,width,o,null,null,undefined,proof);
  }
  function sync(options){
   check(!closed&&!local&&seed===undefined);
   if(!generation)generation=options.generation;
   check(options.generation===generation);
   const phone=load('campaign/offline/sync/phone.cjs').open({dm,generation,store:options.store,page:options.page});
   const methods=Object.fromEntries(Object.entries(phone).map(([k,f])=>[k,(...args)=>{check(!closed);return f(...args)}]));
   // Current sync v2 keeps a sealed operation digest even once the
   // outbox entry has been acknowledged. Recover the visual result only
   // for this exact confirmation, never by submitting a second command.
   function receipt(cp,data,proof,play,revision,operation){
    if(phone.hasReceipt)return phone.hasReceipt(play,revision,operation);
    try{
     const {digest}=load('campaign/offline/sync/common.cjs');
     const {DMLink:L}=load('campaign/game-runtime.cjs');
     const decision=load('campaign/decision-stamp.cjs');
     if(data.play!==play||data.local!==cp||data.raw!==options.store.read(play)||
        revision!==cp.revision||revision<2||data.conflict)return false;
     const seen=data.seen.find(row=>row.operation===operation);
     if(!seen)return false;
     const state=proof.original;
     const previous=records.get(state).prev,choice=state.play.history.at(-1).id;
     const stamp=decision(L.digest([play,revision-1,previous.head]),cp.prefs.revision);
     for(const width of [320,390]){
      const q={op:'choose',play,width,operation,stamp,choice};
      if([q,{...q,routine:0},{...q,routine:1}].some(v=>digest(v)===seen.key))return true;
     }
    }catch{/* No matching operation means no roll animation. */}
    return false;
   }
   function play(q,o={}){
    check(!closed&&q&&typeof q==='object'&&!Object.hasOwn(q,'seed'));
    if(q.op==='rules-capability')return {rules:1};
    check([320,390].includes(q.width));
    if(q.op==='resume'){
     check(Object.keys(q).every(k=>['op','play','width'].includes(k)));
     let proof,data;
     const cp=phone.checkpoint(q.play,(checked,saved)=>{proof=checked;data=saved});
     check(cp&&cp.play===q.play);
     inspected={raw:data.raw,head:cp.snapshot.head};
     return render(cp,q.width,o,null,null,(...args)=>receipt(cp,data,proof,...args),proof);
    }
    check(['new','choose','rules'].includes(q.op));
    let prior,cp;
    let cmd=q;
    if(q.op==='choose'){
     // Stable field order for the sealed digest. Preserve extra keys so
     // the authoritative sync schema can reject unsupported requests.
     const {op,play,width,operation,stamp,choice,...extra}=q;
     cmd={op,play,width,operation,stamp,choice,...extra};
     if(o.routine===false&&cmd.routine===undefined)cmd.routine=0;
    }
    cp=phone.commit(cmd,parent=>{prior=parent});
    // A redelivery returns the current decision, never replays a prior cue.
    if(prior&&prior.revision+1===cp.revision){
     return render(cp,q.width,{...o,routine:cmd.routine!==0},prior,cmd);
    }
    return render(cp,q.width,o);
   }
   // A stopped prefix already has the exact verified before/after pair.
   // Project it once as an ordinary final walk rather than replaying the
   // choice or rendering a pair of fallback images on a cold resume.
   function arrival(batch,n,o){
    check(!closed);
    const {prior,q,next}=batch.edge(n);
    check(q.op==='choose'&&q.play===next.play&&next.revision===prior.revision+1);
    return render(next,q.width,{...o,stride:false,finishWalk:true},prior,q);
   }
   function departure(play,stamp){
    check(!closed);
    // An unresolved fork has no chosen source. Respect the same explicit
    // phone selection as commit(), without authorizing any remote overwrite.
    const status=phone.status(play);
    if(!status.ready||status.state==='incompatible'||
       status.state==='conflict'&&!load('campaign/offline/sync/phone.cjs').localData(play,options.store.read(play)).keepLocal)return null;
    const cp=phone.checkpoint(play);
   }
   return Object.freeze({...methods,play,arrival});
  }
  function close(){if(!closed){closed=true;hot.clear();inspected=null;local?.close();lib.close()}}
  return Object.freeze({revision:dm.revision,rules:dm.rules,dm,handle,resume,sync,close,capture,prime,hasHead,captureHead});
 }
 function install(bytes,manifest,prior=false){
  return installed(packReader.open(bytes,manifest,prior),manifest,prior);
 }
 async function installAsync(bytes,manifest,prior=false){
  const descriptor=structuredClone(manifest);
  return installed(await packReader.openAsync(bytes,descriptor,prior),descriptor,prior);
 }
 function installed(read,manifest,prior){
  const run=open({read,generation:packReader.generation,sizes:new Map(manifest.files.map(f=>[f.key,f.size]))});
  check(run.revision===identity.revision&&run.rules===identity.rules);
  return Object.freeze({...run,extended:!prior,mineReady:!prior&&
    Object.hasOwn(factories,'campaign/shared-world/mine.cjs')&&Object.hasOwn(factories,'campaign/shared-world/mine-data.json')});
 }
 return Object.freeze({open,install,installAsync,pack:Object.freeze({...packReader,identity})});
};
