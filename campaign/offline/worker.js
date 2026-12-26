// Classic dedicated worker, concatenated after the signed runtime and installer.
// Only public views, completed party exports, status, the transport packet and a conflict pin may leave.
;(()=>{
 'use strict';
 const {HouseRuntime,HouseInstall}=globalThis;
 const {generation,size}=HouseRuntime.pack;
 const database='andnd.house.saves.2',table='plays';
 const token=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
 const check=x=>{if(!x)throw Error('Unavailable')};
 let runtime=null,phone=null,working=null;
 const syncName='andnd-house-outbox-1';
 const backup=SnapshotOutbox(transaction,{generation:HouseRuntime.pack.journalGeneration,...HouseRuntime.pack.identity});
 // A cache entry cannot authorize an expanded save on the base-only reader.
 const currentCache=LoadingCheckpoints(loadingBuild,generation);
 const baseCache=LoadingCheckpoints(loadingBuild,HouseRuntime.pack.journalGeneration);
 function discard(){
   shown=null;working=null;phone=null;
   const old=runtime;runtime=null;
   old?.close();
 }
 // Synchronous reducer CAS. Only a gameplay frame accepts an opaque token.
 // Import, conflict resolution and the backup helper retain sealed bytes.
 const store=Object.freeze({
   get live(){return working?.live===true},
   read(play){
     check(working&&working.play===play);
     return working.text;
   },
   write(play,expected,next){
     check(working&&working.play===play&&working.text===expected&&(typeof next==='string'||working.live&&next!=null));
     working.text=next;
   }
 });
 function activate(app){
   // The installer has already retained the verified bytes. The client
   // retries offset after a busy result, reopening this pack once safe.
   if(working||[...heads.values()].some(h=>h.dirty||h.receipt)){
     app?.close();
     throw Error('INSTALL_BUSY');
   }
   const next=app?.sync({generation,store});
   for(const head of heads.values())head.text=head.disk.before;
   // Installation tasks run between decisions. Keep the last offered view
   // through a hot install. The new reader still validates its stamp, choice
   // and current state before any mutation.
   const visible=runtime&&!runtime.extended&&app?.extended?shown:null;
   if(runtime||phone||working)discard();
   runtime=app;phone=next;shown=visible;
 }
 // Reuse one connection until the database closes or upgrades.
 let connection;
 function connect(){
   return connection??=new Promise((resolve,reject)=>{
     let refused=false;
     const fail=()=>{refused=true;reject(Error('Storage unavailable'))};
     const open=indexedDB.open(database,1);
     open.onerror=open.onblocked=fail;
     open.onupgradeneeded=()=>open.result.createObjectStore(table);
     open.onsuccess=()=>{
       const db=open.result;
       if(refused){db.close();return}
       db.onversionchange=db.onclose=()=>{
         db.onversionchange=db.onclose=null;
         connection=null;db.close();
       };
       resolve(db);
     };
   }).catch(e=>{connection=null;throw e});
 }
 async function transaction(write,task){
   const db=await connect();
   return new Promise((resolve,reject)=>{
     const tx=write?db.transaction(table,'readwrite',{durability:'strict'}):db.transaction(table,'readonly');
     let result;
     tx.oncomplete=()=>resolve(result);
     tx.onabort=()=>reject(Error(tx.error?.name==='QuotaExceededError'?'LOCAL_QUOTA':'LOCAL_STORAGE'));
     try{
       if(write)check(tx.durability==='strict');
       task(tx.objectStore(table),value=>{result=value});
     }catch(e){try{tx.abort()}finally{reject(e)}}
   }).catch(e=>{throw Error(e.message==='LOCAL_QUOTA'||e.name==='QuotaExceededError'?'LOCAL_QUOTA':'LOCAL_STORAGE')});
 }
 function probe(){
   // A separate reserved key, never a bookmark or a save.
   return transaction(true,s=>{s.put(1,'probe');s.delete('probe')});
 }
 // No network, async crypto or renderer work under the database lock. The
 // mirror lets us recover one damaged head, never silently roll back to the
 // previous revision. Compare both copies to catch concurrent writers.
 const preserved=new Set(),unprotected=new Set();
 const migrationPin='before-save-engine-v2';
 function pinPrevious(s,play,before){
   const marker=[play,migrationPin],held=s.getKey(marker);
   held.onsuccess=()=>{
     if(held.result!==undefined)return;
     // These historical pins never rotate. Reuse only an exact match.
     // Otherwise retain the full original envelope, including unsent work.
     const names=['before-144','before-shared-world-1'];
     const copies=names.map(name=>s.get([play,name]));
     copies.at(-1).onsuccess=()=>{
       const i=copies.findIndex(r=>r.result===before);
       s.put(i<0?before:{v:2,ref:names[i]},marker);
     };
   };
 }
 async function protect(play){
   await backup.preserve(play);
   unprotected.delete(play);
 }
 async function journal(play,change){
   if(change&&unprotected.has(play))await protect(play);
   return transaction(!!change,(s,done)=>{
     const key=[play,1],primary=s.get(play),mirror=s.get(key);
     // Pin the entire pre-upgrade envelope, including unsent decisions,
     // independently of the rotating previous-revision slot. One atomic
     // transaction, even if the first change is a background receipt.
     const pins=[[play,'before-144'],[play,'before-shared-world-1']];
     mirror.onsuccess=()=>{
       try{
         const a=primary.result,b=mirror.result;
         if(a===undefined&&b===undefined){
           // A former generation, pin or flight proves this slot isn't new.
           // Check inside the write transaction too, against another WebView.
           const history=s.getAllKeys(IDBKeyRange.bound([play],[play,[]]),1);
           history.onsuccess=()=>{
             if(history.result.length){done({missing:true});return}
             if(!change){done({a,b});return}
             if(change.a!==a||change.b!==b){done(false);return}
             s.put({v:2,created:true},[play,migrationPin]);
             s.put(change.after,play);s.put(change.after,key);done(true);
           };
           return;
         }
         if(!change){done({a,b});return}
         if(change.background&&(a!==change.a||b!==change.b)){done(false);return}
         check(a===change.a&&b===change.b);
         if(change.before&&!preserved.has(play)){
           for(const pin of pins){
             const existing=s.getKey(pin);
             existing.onsuccess=()=>{if(existing.result===undefined)s.put(change.before,pin)};
           }
           pinPrevious(s,play,change.before);
         }
         if(change.flight)backup.complete(s,play,change.flight);
         if(change.before!==null)s.put(change.before,[play,2]);
         s.put(change.after,play);s.put(change.after,key);
         done(true);
       }catch{
         // A storage failure may already have started the abort.
         try{s.transaction.abort()}catch{/* tx.onabort rejects the pending write. */}
       }
     };
   }).then(result=>{
     if(result?.missing)throw Error('LOCAL_READ');
     if(change&&result===false&&!change.background)throw Error('LOCAL_STORAGE');
     if(change?.before&&result===true)preserved.add(play);
     return result;
   });
 }
 function select(play,a,b){
   if(a===undefined&&b===undefined)return null;
   if(a===b&&typeof a==='string')return a;
   const valid=[];
   for(const text of [a,b]){
     if(typeof text!=='string')continue;
     try{context({play,text},()=>phone.status(play));valid.push(text)}catch{/* Bad seal or invalid record. */}
   }
   check(valid.length===1);
   return valid[0];
 }
 // A live head owns the exact disk pair it was opened from. A pending
 // snapshot contains every earlier unsent row, so only the active write
 // and the latest immutable successor need to be retained.
 const heads=new Map(),receiving=new Map();
 let sequence=0;
 function stamp(status,h){
   return {...status,seq:++sequence,saving:!!h?.dirty,saveError:h?.error??null};
 }
 function notice(h){
   postMessage({saveState:true,play:h.play,status:stamp(h.status,h)});
 }
 function context(frame,fn){
   const prior=working;
   try{working=frame;return fn()}finally{working=prior}
 }
 function describe(play){
   const status=phone.status(play);
   if(!runtime.extended&&status.ready&&phone.needsContent(play)){
     status.contentNeeded=true;status.ready=false;
   }
   return status;
 }
 function refresh(h){
   h.status=context({play:h.play,text:h.text,live:true},()=>describe(h.play));
 }
 function pair(raw){return {a:raw,b:raw,before:raw}}
 function pump(h){
   if(!h.dirty||h.task||h.error||h.receipt)return;
   const {play}=h;
   // Start on a separate event turn. Even synchronous JSON generation in
   // the encoder must not precede delivery of the action or landing.
   h.task=new Promise(done=>{
     const {port1,port2}=new MessageChannel();
     port1.onmessage=()=>{port1.close();port2.close();done()};
     port2.postMessage(null);
   }).then(async()=>{
     while(h.dirty){
       const value=h.text;
       const after=await phone.encodeLocal(play,value);
       check(typeof after==='string');
       await journal(play,{...h.disk,after});
       h.disk=pair(after);
       h.dirty=value!==h.text;
       if(!h.dirty){
         (runtime.extended?currentCache:baseCache).save(runtime,play,after,false);
         notice(h);
       }
     }
   }).catch(error=>{
     h.error=['LOCAL_QUOTA','LOCAL_READ'].includes(error.message)?error.message:'LOCAL_STORAGE';
     notice(h);
   }).finally(()=>{h.task=null;pump(h)});
 }
 function publish(h,value,progress=false){
   const merge=working.receipt;
   h.text=merge?merge(value):value;
   h.dirty=true;
   refresh(h);
   pump(h);
   if(progress)notice(h);
 }
 async function drain(h){
   if(h.error){h.error=null;notice(h)}
   while(h.dirty){
     pump(h);
     await (h.receipt||h.task);
     if(h.error)throw Error(h.error);
   }
 }
 // Receipt validation runs on sealed disk bytes, never a speculative live
 // token. Refuse a stale base. If a move starts during the strict commit,
 // retain that move and advance only the acknowledged queue prefix.
 async function acknowledge(play,change,checkpoint=false){
   const h=heads.get(play);
   if(receiving.has(play)||h&&(h.dirty||working?.head===h||h.disk.a!==change.a||
      h.disk.b!==change.b))return false;
   const task=(async()=>{
     if(h&&checkpoint){
       change.after=await backup.activeCheckpoint(change.before,change.after);
       // No branch replacement may race a move. Recheck after hashing.
       if(heads.get(play)!==h||h.dirty||working?.head===h||h.disk.before!==change.before)return false;
       h.selecting=!!JSON.parse(change.after).data.conflict;
     }
     return journal(play,change);
   })();
   receiving.set(play,task);
   if(h)h.receipt=task;
   try{
     if(!await task)return false;
     if(h){
       const merge=(working?.head===h||h.dirty)&&phone.prepareReceipt(play,change.before,change.after);
       if(working?.head===h)working.receipt=merge;
       h.text=h.dirty?merge(h.text):change.after;
       h.disk=pair(change.after);
       refresh(h);
     }
     return true;
   }finally{
     receiving.delete(play);
     if(h){h.receipt=null;h.selecting=false;pump(h)}
   }
 }
 async function command(play,input){
   check(input&&['new','choose','rules','resume'].includes(input.op)&&
     (!Object.hasOwn(input,'play')||input.play===play));
   const {stride,rollOperation,routine,rolls,magic,orbit,floor,magicMap,magicBattle,linkedSource,...q}=input;
   if(Object.hasOwn(input,'linkedSource'))check(q.op==='resume'&&linkedSource?.play===play);
   check(stride===undefined);
   q.play=play;
   if(q.op==='new'&&!Object.hasOwn(q,'operation')){
     // A bookmark is already random. Bind its creation ID deterministically
     // so an interrupted reply can be retried without starting another play.
     const bytes=new TextEncoder().encode('andnd.house.new.2/'+play);
     const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
     q.operation=Array.from(hash.subarray(0,16),n=>n.toString(16).padStart(2,'0')).join('');
   }
   if(q.op==='choose'&&routine!==undefined)q.routine=routine;
   if(rollOperation!==undefined)check(q.op==='resume'&&token(rollOperation));
   return {q,options:{graphics:true,orbit:2,magicMap:true,magicBattle:true,rolls:true,
     routine:routine!==0,stride:false,finishWalk:false,recover:rollOperation??null}};
 }
 let shown=null;
 const trips=new Map();
 function ticket(){
   let wake;
   return {
     reached:0,done:false,changes:[],version:0,
     land(at,version){
       if(this.done||this.landed||at<1||at<this.reached||!Number.isSafeInteger(at)||version!==this.version)return;
       this.landed=at;
       this.advance(at,false);
     },
     extend(at,target,version){
       const offer=this.offer;
       if(this.done||this.landed!==at||this.reached!==at||version!==this.version||
          !Array.isArray(target)||target.length!==3||!target.every(Number.isFinite))return;
       if(offer&&(offer.at!==at||offer.version!==version))return;
       const plan=offer?.plan(target);
       this.offer=null;this.landed=null;
       this.version++;this.changes.push({at,plan,target,extend:true});
       wake?.();
     },
     redirect(at,target){
       if(this.done||this.landed||!Number.isSafeInteger(at)||at!==this.reached+1||
          !Array.isArray(target)||target.length!==3||!target.every(Number.isFinite))return;
       this.offer=null;
       this.version++;this.changes.push({at,target});
       wake?.();
     },
     advance(n,end){
       if(this.done||!Number.isSafeInteger(n)||n<0||this.landed&&n!==this.landed)return;
       this.reached=Math.max(n,this.reached);this.done=end===true;
       wake?.();
     },
     wait(){
       return new Promise(resolve=>{
         // Losing the page must never publish a predicted landing.
         const timeout=setTimeout(()=>this.advance(this.reached,true),15000);
         wake=()=>{clearTimeout(timeout);wake=null;resolve()};
       });
     }
   };
 }
 const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),
   n=>n.toString(16).padStart(2,'0')).join('');
 const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
 const canGo=(v,id)=>v.actions.some(a=>a.id===id&&a.verb==='go'&&!a.carry&&!a.rollers);
 function world(f,p,cell=false){
   check(f?.world?.length===3&&p?.length===3);
   const pos=f.world.map((x,i)=>x+p[i]+(cell?(i===2?0:.5):(f.offset[i]??0)));
   check(pos.every(Number.isFinite));
   return pos;
 }
 // Bind the request once. Only an advertised route may supply coordinates.
 function trajectory(v,steps,f,choice,target){
   if(Number.isSafeInteger(target)){
     const route=steps.targets.get(steps.points[target]?.join());
     check(route&&route.choice===choice&&(route.end??route.path.at(-1))===target);
     return route.path.map(i=>world(f,steps.points[i]));
   }
   check(target&&canGo(v,choice));
   const route=target.passage===true?f.passages?.find(p=>p.id===choice):
     f.waypoints?.find(p=>p.via===choice&&p.room===target.room&&p.deck===target.deck&&same(p.cell,target.cell));
   check(route?.path?.length);
   return route.path.map(p=>world(f,p,true));
 }
 // Compare the public plain-data projections off the UI thread. No digest
 // collisions, missing-vs-null coercion or implicit trust in a scene key.
 function equalPart(a,b){
   if(Object.is(a,b))return true;
   if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
   if(Array.isArray(a)){
     if(!Array.isArray(b)||a.length!==b.length)return false;
     for(let i=0;i<a.length;i++){
       if(!equalPart(a[i],b[i])||a[i]===undefined&&Object.hasOwn(a,i)!==Object.hasOwn(b,i))return false;
     }
     return true;
   }
   if(Object.getPrototypeOf(a)!==Object.prototype||Object.getPrototypeOf(b)!==Object.prototype)return false;
   const keys=Object.keys(a),other=Object.keys(b);
   return keys.length===other.length&&keys.every((k,i)=>k===other[i]&&equalPart(a[k],b[k]));
 }
 function walkReply(m){
   const start=shown?.view;
   if(!m.base||shown?.play!==m.play||shown.id!==m.base.id||start.revision!==m.base.revision||
      start.stamp!==m.command.stamp||shown.width!==m.command.width)return value=>({value});
   let last,packet;
   return view=>{
     if(last===view)return packet;
     const reused=[],cellOrders=[];
     function chartFloor(row,i,prior){
       if((typeof row?.id!=='string'&&!Number.isSafeInteger(row?.id))||row.id!==prior?.id||
          !Array.isArray(row.cells)||!Array.isArray(prior.cells))return row;
       const before=prior.cells,after=row.cells;
       if(equalPart(before,after)){
         reused.push(['chart','chart','floors',i,'cells']);
       }else{
         // Witness order changes during travel. Preserve that order while
         // sending only new/changed observations alongside their indices.
         if(before.length+after.length>65535)return row;
         const byPoint=new Map(),extra=[],order=new Uint16Array(after.length);
         const key=p=>p.q+','+p.r;
         for(let j=0;j<before.length;j++)byPoint.set(key(before[j]),j);
         for(let j=0;j<after.length;j++){
           const cell=after[j],point=key(cell),index=byPoint.get(point);
           if(index!==undefined&&equalPart(before[index],cell)){
             order[j]=index;
             byPoint.delete(point);
           }else order[j]=before.length+extra.push(cell)-1;
         }
         if(extra.length===after.length)return row;
         cellOrders.push({i,order,extra});
       }
       return {...row,cells:null};
     }
     function parts(a,b,path){
       const copy={...b};
       for(const key of Object.keys(b)){
         const next=b[key];
         if(!next||typeof next!=='object'||!Object.hasOwn(a,key))continue;
         const prev=a[key],at=[...path,key];
         if(at.length===1&&key==='chart'&&Array.isArray(prev?.chart?.floors)&&Array.isArray(next.chart?.floors)){
           // Retain only identical cells on the same floor in the same
           // slot. Links, visibility and the current marker remain fresh.
           const floors=next.chart.floors.map((row,i)=>chartFloor(row,i,prev.chart.floors[i]));
           copy.chart={...next,chart:{...next.chart,floors}};
         }else if(prev&&(at.length===1&&key==='frame'||at.length===2&&path[0]==='frame'&&
            ['floor','orbit','walk'].includes(key))){
           copy[key]=parts(prev,next,at);
         }else if(equalPart(prev,next)){
           copy[key]=null;
           reused.push(at);
         }
       }
       return copy;
     }
     try{
       packet={value:parts(start,view,[]),reused};
       if(cellOrders.length)packet.cellOrders=cellOrders;
       if(view.frame?.walk&&WaypointTree.pack)packet.waypointPack=WaypointTree.pack(view);
     }catch{packet={value:view}}
     last=view;
     return packet;
   };
 }
 // Piggyback progress and interval costs on existing receipts. No
 // diagnostic parsing or serialization of the save or a scene.
 function packet(a){
   if(!a)return {};
   const timing=a.slice();
   timing[10]=performance.timeOrigin+performance.now();
   for(const i of [3,4,5,6,8,9])a[i]=0;
   return {timing};
 }
 async function walk(play,id,target,{q,options},head,reply,a){
   const clock=trips.get(id),start=shown?.view;
   check(clock&&shown?.play===play&&shown.width===q.width&&start.stamp===q.stamp&&!start.rollPrompt);
   let view=start,steps=WaypointTree.read(view),floor=view.frame?.floor;
   check(steps&&floor);
   let path=trajectory(view,steps,floor,q.choice,target);
   const initial=steps,sheet=floor;
   // Keep one coordinate system even after crossing to a new room or
   // deck. Never interpret a new tap in a projected future view.
   let cells=path.map(p=>p.map((x,i)=>x-sheet.world[i]-(i===2?0:.5)));
   let originalSpan=Number.isSafeInteger(target)?0:path.length;
   const crossings=new Set();
   const staged=new Map();
   const batch=phone.begin(play),trail=[],ends=[0];
   let n=0,written=0,sealed=0;
   function decide(choice,opts){
     const operation=trail.length?nonce():q.operation;
     const begin=a&&performance.now();
     const next=phone.play({...q,choice,stamp:view.stamp,operation},opts);
     if(a)a[6]+=(performance.now()-begin)*1000;
     check(next.revision===view.revision+1&&next.stamp!==view.stamp);
     const {revision,stamp,actor}=next;
     trail.push({revision,stamp,actor,actions:[],stepReceipt:true});
     view=next;
   }
   function current(){
     const prior=steps;
     const receipt=view.stepReceipt;
     steps=WaypointTree.read(receipt?{...view,frame:{...receipt,orbit:{points:receipt.points}}}:view);
     if(view.stepReceipt&&steps?.key!==prior.key)return false;
     if(!view.stepReceipt)floor=view.frame?.floor;
     return steps&&floor&&view.actor===start.actor&&!view.rollPrompt&&
       (!n||same(world(floor,steps.here),path[n-1]));
   }
   function projectLanding(){
     const full=phone.arrival(batch,ends[n]-written,options);
     check(full.revision===view.revision&&full.stamp===view.stamp&&!full.stepReceipt);
     view=full;
     return current();
   }
   function next(){
     const origin=world(floor,[0,0,0]);
     const at=path[n].map((v,i)=>v-origin[i]);
     const local=steps.targets.get(at.join());
     if(!crossings.has(n+1)&&local?.path.length===1)return {choice:local.choice,span:1};
     // An ordinary step rejected by the current reader cannot turn into
     // a passage just because an opening shares its projected position.
     if(n>=originalSpan&&!crossings.has(n+1))return;
     if(view.stepReceipt){
       // A compact receipt omits the current exits. Project the same
       // verified state only when the next landing needs those offers.
       if(!projectLanding())return;
     }
     const matches=floor.passages?.filter(p=>canGo(view,p.id)&&p.path.length&&
       (n+p.path.length<=originalSpan||p.path.length===1)&&p.path.length<=path.length-n&&p.path.every((c,i)=>same(world(floor,c,true),path[n+i])));
     if(matches?.length===1)return {choice:matches[0].id,span:matches[0].path.length,confirm:true};
   }
   // The reducer may project beyond the party. Only physically reached
   // rows enter the live head, the writer and the public history stream.
   function seal(k=Math.min(n,clock.reached)){
     const end=ends[k];
     sealed=k;
     if(end===written)return;
     const begin=a&&performance.now();
     batch.publish(end-written);
     publish(head,working.text,true);
     if(a){a[4]+=(performance.now()-begin)*1000;a[2]=k}
     for(let i=Math.max(0,written-1);i<end-1;i+=8){
       postMessage({id,ok:true,rows:trail.slice(i,Math.min(i+8,end-1)),...packet(a)});
     }
     written=end;
   }
   let blocked=false,reported=-1;
   function eligible(){
     return !view.stepReceipt&&!view.pending&&!view.encounter&&!view.paused&&!view.outcome&&
       !steps.manual&&!initial.manual;
   }
   function redirect(){
     while(clock.changes.length){
       const change=clock.changes[0];
       // A page can reach the junction before the reducer. Keep later
       // changes behind it until the actual full landing authorizes travel.
       if(change.extend){
         if(blocked||n<path.length&&change.at===path.length)return;
         if(change.at!==path.length||n!==change.at||
            view.stepReceipt&&!projectLanding()||!eligible()){blocked=true;return}
       }
       clock.changes.shift();
       const replacement=change.plan??WaypointTree.plan(initial,sheet,cells,change.at,change.target);
       if(change.extend&&(!replacement||replacement.at!==n||replacement.path.length<=n)){
         blocked=true;return;
       }
       if(!replacement)continue;
       const {at}=replacement;
       // A projected transit vertex never owns a reducer checkpoint.
       if(at<change.at||(!change.extend&&at<=sealed)||n>at&&!staged.has(at))continue;
       if(n>at){
         // Discard predictions only. The retained receipt already includes
         // the follower, current offers and verified operation at the turn.
         const end=ends[at];
         batch.trim(end-written);
         trail.length=end;ends.length=at+1;n=at;
         ({view,steps,floor}=staged.get(at));
         blocked=false;
         for(const i of staged.keys())if(i>at)staged.delete(i);
       }
       if(change.extend&&sealed<at)seal(at);
       originalSpan=Math.min(originalSpan,at);
       for(const i of crossings)if(i>at)crossings.delete(i);
       for(const i of replacement.crossings)crossings.add(i);
       cells=replacement.path;
       path=cells.map(p=>world(sheet,p,true));
     }
   }
   function result(end){
     check(view.revision===start.revision+end&&view.stamp===trail[end-1].stamp);
     return view;
   }
   try{
     for(;;){
       redirect();
       // A shortened route may end on a previously intermediate receipt.
       // Verify its full location, actor and choices before offering a turn.
       if(n===path.length&&!blocked&&!clock.done&&view.stepReceipt&&!projectLanding())blocked=true;
       if(n===path.length&&!blocked&&!clock.done&&!clock.offer&&
          eligible()){
         const version=clock.version;
         clock.offer={at:n,version,plan:goal=>WaypointTree.plan(initial,sheet,cells,n,goal)};
         postMessage({id,ok:true,arrival:n,version,...packet(a)});
         reply(view); // Prepare while the page is still approaching the landing.
       }
       if(clock.landed&&!clock.done&&(blocked||n>=clock.landed)){
         if(clock.offer?.at!==clock.landed)break;
         if(!clock.offer.sent){
           seal();
           const offer=clock.offer;
           offer.sent=true;
           postMessage({id,ok:true,accepted:offer.at,version:offer.version,
             ...reply(result(written)),status:stamp(head.status,head),...packet(a)});
         }
       }
       // Future redirects must retain the next landing. Keep at most
       // the eight unreached projections, even on a delayed end receipt.
       for(const i of staged.keys())if(i<=clock.reached)staged.delete(i);
       if(clock.done&&n>=clock.reached)break;
       if(blocked||n===path.length||n-clock.reached>=8){
         if(blocked&&reported!==clock.version){
           reported=clock.version;
           postMessage({id,ok:true,limit:n,version:reported});
         }
         if(clock.done)break;
         if(Math.min(n,clock.reached)>=sealed+4)seal();
         else await clock.wait();
         continue;
       }
       const offer=next();
       if(n===0&&Number.isSafeInteger(target)&&offer)check(offer.choice===q.choice);
       if(!offer){blocked=true;continue}
       if(clock.done&&n+offer.span>clock.reached)break;
       const more=n+offer.span<path.length;
       decide(offer.choice,{...options,stride:!offer.confirm&&more,finishWalk:!more});
       if(offer.confirm&&view.pending&&!view.encounter&&!view.outcome&&!view.paused&&
          !view.rollPrompt&&view.actor===start.actor&&view.actions.length===2){
         const yes=view.actions.find(a=>a.verb==='confirm'),no=view.actions.find(a=>a.verb==='cancel');
         if(yes&&no&&yes.id!==no.id)decide(yes.id,options);
       }
       // A transit-only square cannot be saved between go and confirm.
       for(let i=1;i<offer.span;i++)ends.push(ends[n]);
       ends.push(trail.length);n+=offer.span;
       if(a){a[1]=n;if(offer.confirm)a[0]++}
       if(!current()){blocked=true;continue}
       if(n>clock.reached)staged.set(n,{view,steps,floor});
       if(more&&(n===1||n%2===0||offer.confirm))await new Promise(done=>setTimeout(done,0));
       if(!clock.done&&(!clock.changes.length||clock.changes[0].extend)&&Math.min(n,clock.reached)>=sealed+4)seal();
     }
     const end=ends[Math.min(n,clock.reached)];
     if(!end)return {...start,stopped:true};
     if(end<trail.length||view.stepReceipt){
       view=phone.arrival(batch,end-written,options);
     }
     const value=result(end);
     if(end>written)seal(Math.min(n,clock.reached));
     return value;
   }finally{
     batch.close();
     working.text=head.text;
   }
 }
 async function session(m){
   const {play,op}=m;
   check(token(play));
   // An unreadable old journal must still be exportable. Rescue and partial
   // transfer replies need neither installation nor a gameplay projection.
   if(m.snapshot&&(op==='request'||op==='receive'&&['snapshot','rescue'].includes(m.request?.kind))){
     let pair,raw;
     // Existing upload parts and cursor receipts need no live save. Read
     // both heads only to seal a new target or confirm a complete snapshot.
     const readRaw=async()=>{
       if(pair)return raw;
       pair=await journal(play);
       raw=pair.a;
       if(pair.a!==pair.b){
         if(!phone){const app=await HouseInstall.load();if(!phone)activate(app)}
         raw=select(play,pair.a,pair.b);
       }
       return raw;
     };
     if(op==='request'){
       const value=await backup.request(play,readRaw,m.rescueOnly);
       if(value||m.rescueOnly)return {value};
     }else{
       check(m.request.play===play);
       const result=await backup.receive(m.request,m.reply,readRaw);
       if(!result.after)return {value:result.more};
       const change={...pair,before:raw,after:result.after,background:true,flight:result.flight};
       const data=JSON.parse(result.after).data;
       const status={state:data.synced?'synced':'pending',ready:true,pending:data.queue.length,reports:data.reports.length};
       if(globalThis.name===syncName)return {value:result.more,status,change};
       if(!await acknowledge(play,change))return {value:true};
       return {value:result.more,status:current(play,status)};
     }
   }
   if(!phone){const app=await HouseInstall.load();if(!phone)activate(app)}
   if(!phone&&op==='status')return {};
   check(phone);
   const mode=op==='play'&&m.command.op;
   if(op==='request'||op==='receive'){
     const {a,b}=await journal(play);
     const before=select(play,a,b);
     const frame={play,text:before};
     if(op==='request')return {value:context(frame,()=>phone.request(play,m.batch===true))};
     check(m.request?.play===play);
     let value,status;
     try{
       context(frame,()=>{
         value=phone.receive(m.request,m.reply);
         status=describe(play);
       });
     }catch(error){
       if(error.resetPartial===true&&frame.text!==before&&globalThis.name!==syncName)
         await acknowledge(play,{a,b,before,after:frame.text,background:true},true);
       throw error;
     }
     const change=before===frame.text?null:{a,b,before,after:frame.text,background:true};
     if(globalThis.name===syncName)return {value,status,change};
     if(change&&!await acknowledge(play,change,m.reply?.state==='checkpoint'))return {value:true};
     return {value,status:current(play,status)};
   }
   let head=heads.get(play);
   if(op==='retrySave'){
     if(!head)return {value:true};
     await drain(head);
     return {value:true,status:stamp(head.status,head)};
   }
   if(op==='play'){
     if(head?.selecting)throw Error('FORK');
     if(head?.error&&mode!=='resume')throw Error(head.error);
     if([...heads.values()].some(h=>h!==head&&h.dirty))throw Error('LOCAL_SAVE');
   }
   let input=m.command;
   if(mode==='new'&&Object.hasOwn(input,'campaign'))check(runtime.mineReady&&input.campaign==='mine');
   if(mode==='walk'){
     const {width,stamp,choice,operation}=input;
     check(input.play===play&&token(operation));
     input={op:'choose',play,width,stamp,choice,operation};
   }
   if(mode==='choose'){
     const v=shown?.view;
     check(shown?.play===play&&v.stamp===input.stamp);
     if(!v.pending&&!v.encounter){
       const selected=v.actions.find(a=>a.id===input.choice);
       check(selected&&(selected.verb!=='step'&&
         (selected.verb!=='go'||selected.exterior===true)||v.dark&&WaypointTree.remembered(v,selected)));
     }
   }
   const action=op==='play'?await command(play,input):null;
   const loading=runtime.extended?currentCache:baseCache;
   const stage=m.resumeTiming===true&&mode==='resume'?globalThis.resumeProgress:null;
   if(mode==='resume'&&!head)await loading.load(runtime,play,stage,action.options);
   stage?.(8);
   // Only a first open or an explicit conflict decision needs a disk read.
   // Guard the first read against a simultaneous import replacing that slot.
   if(op==='resolve'){
     if(head?.receipt)await head.receipt;
     if(head)await drain(head);
     heads.delete(play);head=null;
   }
   const stats=mode==='walk'&&m.timing===true?Array(11).fill(0):null;
   const begin=stats&&performance.now();
   let disk=head?.disk;
   if(!disk){
     let raw;
     do{
       if(receiving.has(play))await receiving.get(play);
       raw=await journal(play);
     }while(receiving.has(play));
     const {a,b}=raw;
     stage?.(9,a===b?0:9);
     try{disk={a,b,before:select(play,a,b)}}catch{throw Error('LOCAL_READ')}
   }
   const {a,b,before}=disk;
   stage?.(10,0,before?.length);
   if(op==='play'&&head?.selecting)throw Error('FORK');
   if(op==='play'&&!head){
     head={play,disk,text:before};
     heads.set(play,head);
   }
   working={play,text:head?head.text:before,live:!!head,head};
   if(stats){stats[3]=(performance.now()-begin)*1000;stats[7]=before?.length||0}
   const encode=mode==='walk'?walkReply(m):null;
   const reply=stats?value=>{
     const t=performance.now(),data=encode(value);
     stats[8]+=(performance.now()-t)*1000;
     return data;
   }:encode;
   let value;
   switch(op){
     case 'status':
       break;
     case 'linked-source':
       value=phone.linkedSource(play,m.link);break;
     case 'play':
       if(Object.hasOwn(input,'linkedSource'))check(phone.linkedSource(play,input.linkedSource));
       value=mode==='walk'?await walk(play,m.id,m.command.target,action,head,reply,stats):
         phone.play(action.q,action.options);
       break;
     case 'branches':{
       const digest=phone.branches(play).remote?.digest;
       check(typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest));
       value={digest};break;
     }
     case 'resolve':
       phone.resolve(play,m.choice,m.digest);
       value=true;break;
     default:throw Error('Unsupported');
   }
   const after=working.text;
   if(op==='play'&&mode!=='walk'&&after!==head.text)publish(head,after);
   const status=describe(play);
   if(head)head.status=status;
   working=null;
   if(op==='resolve'){
     if(before!==after)await journal(play,{a,b,before,after});
     shown=null;
   }
   if(op==='play'){
     shown={play,id:m.id,width:action.q.width,view:value};
     for(const [id,h] of heads)if(id!==play&&!h.dirty&&!h.receipt)heads.delete(id);
     if(mode==='resume'&&!head.dirty)loading.save(runtime,play,head.disk.before,true);
     stage?.(21);
   }
   const packetStatus=stamp(status,head);
   if(reply)return {status:packetStatus,...reply(value),...packet(stats)};
   return value===undefined?{status:packetStatus}:{status:packetStatus,value};
 }
 function current(play,status){
   const h=heads.get(play);
   return h?.status?stamp(h.status,h):status&&stamp(status);
 }
 async function dispatch(m){
   switch(m.op){
     case 'load':
       await probe();
       const installing=HouseInstall.load();
       // A WebView may die before localStorage flushes the new bookmark.
       // Enumerate only durable app-owned keys, never checkpoint contents.
       const value=await transaction(false,(s,done)=>{
         const keys=s.getAllKeys();
         keys.onsuccess=()=>{
           const plays=new Set(),pinned=new Set();
           for(const k of keys.result){
             const id=Array.isArray(k)?k[0]:k;
             if(!token(id))continue;
             plays.add(id);
             if(Array.isArray(k)&&k[1]==='rescue-146'&&k.length===2)pinned.add(id);
           }
           done({plays:[...plays],pinned});
         };
       });
       // Existing pins need no transaction. A failed rescue still allows
       // read-only recovery and never blocks a different campaign.
       for(const play of value.plays){
         if(!value.pinned.has(play)){
           try{await backup.preserve(play)}
           catch{unprotected.add(play);continue}
         }
         unprotected.delete(play);
       }
       activate(await installing);
       return {value:value.plays};
     case 'offset':{
       const value=await HouseInstall.offset(m.manifest);
       if(value===size&&!runtime?.extended){await probe();activate(await HouseInstall.load())}
       return {value};
     }
     case 'append':{
       const result=await HouseInstall.append(m.manifest,m.chunks);
       if(result.runtime){activate(result.runtime);await probe()}
       return {value:result.offset};
     }
     default:return session(m);
   }
 }
 let queue=Promise.resolve();
 let transfers=Promise.resolve();
 if(globalThis.name===syncName){
   globalThis.onmessage=async({data})=>{
     try{
       check(data.op==='request'||data.op==='receive');
       postMessage(await session(data));
     }catch(error){discard();postMessage({retry:true,reason:backupReason(error)})}
   };
   return;
 }
 // Only the foreground worker can write. Release the auxiliary runtime
 // after a drain. The page sees no snapshots, only transport and status.
 let sender=null,retirement,inFlight=false,usePrimary=false;
 function background(data){
   const {id,play}=data;
   if(inFlight){postMessage({id,retry:true});return}
   inFlight=true;
   clearTimeout(retirement);
   let child,watch,finished=false;
   function close(){
     child?.terminate();
     if(child===sender)sender=null;
   }
   function fallback(){
     if(finished)return;
     finished=true;clearTimeout(watch);
     if(child)child.onmessage=child.onerror=child.onmessageerror=null;
     close();inFlight=false;usePrimary=true;
     // The helper is read-only. Re-read the live journal on the single
     // writer before applying this same receipt, without another upload.
     serialTask(data);
   }
   try{
     child=sender??=new Worker(location.href,{name:syncName});
     watch=setTimeout(fallback,30000);
     child.onmessageerror=child.onerror=e=>{e.preventDefault?.();fallback()};
     child.onmessage=({data:reply})=>{
       if(finished)return;
       clearTimeout(watch);
       child.onmessage=child.onerror=child.onmessageerror=null;
       if(reply.retry&&reply.reason){
         finished=true;close();inFlight=false;postMessage({id,retry:true,reason:reply.reason});return;
       }
       if(reply.retry){fallback();return}
       finished=true;
       retirement=setTimeout(close,15000);
       // A new move or resolved fork wins over an old acknowledgment.
       // Re-read the outbox rather than replacing the newer save.
       Promise.resolve().then(async()=>{
         const {value,status,change}=reply;
         if(change&&!await acknowledge(play,change,data.reply?.state==='checkpoint'))
           postMessage({id,ok:true,ready:!!phone,extended:!!runtime?.extended,generation,value:true});
         else postMessage({id,ok:true,ready:!!phone,extended:!!runtime?.extended,generation,value,status:status&&current(play,status)});
         inFlight=false;
       }).catch(()=>{close();inFlight=false;postMessage({id,retry:true})});
     };
     child.postMessage(data);
   }catch{fallback()}
 }
 globalThis.onmessage=({data})=>{
   const id=data?.id;
   if(data?.op==='land'){
     trips.get(id)?.land(data.at,data.version);return;
   }
   if(data?.op==='extend'){
     trips.get(id)?.extend(data.at,data.target,data.version);return;
   }
   if(data?.op==='redirect'){
     trips.get(id)?.redirect(data.at,data.target);return;
   }
   if(data?.op==='reach'){
     const trip=trips.get(id);
     if(data.accepted&&data.end&&trip?.landed===data.count&&trip.version===data.version)trip.accepted=true;
     trip?.advance(data.count,data.end);return;
   }
   if(data?.op==='play'&&data.command?.op==='walk')trips.set(id,ticket());
   // The initial import already has a verified reader. It must work
   // even on WebViews that cannot start another worker inside this one.
   if((data?.op==='request'||data?.op==='receive')&&unprotected.has(data.play)){
     // Retry isolated rescue failures on the writer before touching any flight.
     serialTask(data);return;
   }
   if((data?.op==='request'||data?.op==='receive')&&!data.acquiring&&!usePrimary){
     background(data);return
   }
   serialTask(data);
 };
 function backupReason(e){
   return ['backup-size','backup-record','backup-receipt','LOCAL_QUOTA','LOCAL_STORAGE'].includes(e?.message)?e.message:undefined;
 }
 function serialTask(data){
   const id=data?.id;
   const sync=data.op==='request'||data.op==='receive';
   // A hide/exit drain observes commands already received. A subsequent
   // resume or new action need not wait for it to finish.
   const flushing=data.op==='retrySave';
   const task=(sync?transfers:queue).then(async()=>{
     try{
       if(data.resumeTiming===true&&data.command?.op==='resume'){
         globalThis.resumeProgress=(stage,reason=0,count=-1,total=-1)=>{
           try{postMessage({id,resumeStage:[stage,reason,count,total,performance.timeOrigin+performance.now()]})}catch{}
         };
         globalThis.resumeProgress(23);
       }
       if((data.op==='request'||data.op==='receive')&&unprotected.has(data.play))await protect(data.play);
       const result=await dispatch(data);
       if(!sync&&!flushing)globalThis.resumeProgress?.(12);
       // The page already accepted this same live view.
       if(trips.get(id)?.accepted)return;
       postMessage({id,ok:true,ready:!!phone,extended:!!runtime?.extended,mineReady:!!runtime?.mineReady,generation,...result});
     }catch(error){
       if(data.op==='request'||data.op==='receive'){
         // Leave the last durable save and the gameplay reader intact.
         postMessage({id,retry:true,reason:backupReason(error)});return;
       }
       // A rejected decision, failed save or menu scan must never evict
       // an unsaved token or the runtime that owns it.
       if(!flushing)working=null;
       const h=heads.get(data.play);
       if(h&&!h.status&&!h.dirty)heads.delete(data.play);
       // Never send exception details or checkpoint contents into the page.
       const reason=['LOCAL_QUOTA','LOCAL_STORAGE','LOCAL_READ'].includes(error?.message)?
         error.message:data.command?.op==='resume'?'LOCAL_RESTORE':
         data.op==='play'?'LOCAL_DECISION':'LOCAL_SAVE';
       postMessage({id,ok:false,reason,status:h?.status&&stamp(h.status,h)});
     }finally{if(!sync&&!flushing)globalThis.resumeProgress=null;trips.delete(id)}
   });
   if(sync)transfers=task;else if(!flushing)queue=task;
 }
})();
