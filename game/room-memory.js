// Read-only scenery from accepted reader 41 views. Never fill a missing
// observation from a room name, a visited flag, a newer save or the pack.
const RoomMemory=(()=>{
 'use strict';
 // Change the namespace if the floor registration or mesh format changes.
 const name='andnd.room-memory.41.1',limit=4*1024*1024,total=16*1024*1024;
 const hex=(s,n=64)=>typeof s==='string'&&s.length===n&&/^[0-9a-f]+$/.test(s);
 const grid=x=>Number.isInteger(x)&&Math.abs(x)<=512;
 const pair=p=>Array.isArray(p)&&p.length===2&&grid(p[0])&&grid(p[1]);
 const check=ok=>{if(!ok)throw Error('Room memory unavailable')};
 const copy=({x,y,data,cuts,floor})=>({x,y,data:data.slice(),...(cuts?{cuts:cuts.slice()}:{}),...(floor?{floor}:{})});
 const bytes=t=>t.data.byteLength+(t.cuts?.byteLength??0);
 const cell=(x,y)=>x+','+y;
 async function hash(value){
   const input=typeof value==='string'?new TextEncoder().encode(value):value;
   const digest=await crypto.subtle.digest('SHA-256',input);
   return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 }
 function tileHash({x,y,data,cuts}){
   const raw=new Float32Array(3+data.length+(cuts?.length??0));
   raw.set([x,y,data.length]);raw.set(data,3);
   if(cuts)raw.set(cuts,3+data.length);
   return hash(raw);
 }
 function validate({x,y,data,cuts}){
   check(grid(x)&&grid(y)&&data instanceof Float32Array&&data.length>0&&data.length%18===0&&
     (cuts===undefined||cuts instanceof Float32Array&&cuts.length%5===0)&&bytes({data,cuts})<=limit);
   for(let i=0;i<data.length;i+=6){
     check(data[i]>=x&&data[i]<=x+1&&data[i+1]>=y&&data[i+1]<=y+1&&Math.abs(data[i+2])<=512);
     for(let j=i+3;j<i+6;j++)check(data[j]>=0&&data[j]<=1);
   }
   let end=0;
   for(let i=0;cuts&&i<cuts.length;i+=5){
     const a=cuts[i],n=cuts[i+1];
     check(a>=end&&a%3===0&&n>0&&n%3===0&&a+n<=data.length/6&&
       Math.abs(Math.hypot(cuts[i+2],cuts[i+3])-1)<1e-5&&Math.abs(cuts[i+4])<=2048);
     end=a+n;
   }
 }
 // Bind only the static mesh before yielding. The live surface uses this
 // same prepared mesh. Do the clipping and hashing off the initial draw.
 // Walking receipts and pending decisions carry lineage but no observation.
 function permanent(layer){
   if(!layer.glimpse)return layer.cells;
   const preview=new Set(layer.glimpse.map(String));
   return layer.cells.filter(c=>!preview.has(String(c)));
 }
 // A transfer from the local worker can reuse only the exact floor
 // registration and geometry of a previously checked observer.
 let lastCapture;
 function capture(v){
   const f=v.frame?.floor,o=v.frame?.orbit;
   if(!f||!o||v.stepReceipt||v.pending&&!v.encounter||v.paused||v.outcome)return null;
   check(f.v===1&&hex(f.key,24)&&pair(f.offset)&&Array.isArray(f.cells)&&f.cells.length<=4096);
   // Prioritize nearby authorized detail under pressure. Distant squares
   // retain their surveyed outline, independently of the movement graph.
   const eye=o.points?.[v.frame.actors?.[0]];
   const distance=([x,y])=>(x+.5-eye[0]-f.offset[0])**2+(y+.5-eye[1]-f.offset[1])**2;
   const nearest=typeof WaypointTree!=='undefined'&&WaypointTree.nearest?.(v);
   const match=nearest&&lastCapture?.cells===f.cells&&lastCapture.offset===f.offset;
   const allowed=new Set();
   let keys;
   if(match){
     keys=lastCapture.keys;
     for(const i of nearest)allowed.add(keys[i]);
   }else{
     keys=f.cells.map(p=>{check(pair(p));return cell(...p)});
     const indices=keys.map((k,i)=>i);
     if(eye)indices.sort((a,b)=>distance(f.cells[a])-distance(f.cells[b]));
     for(const i of indices)allowed.add(keys[i]);
   }
   check(allowed.size===f.cells.length);
   const others=new Map();
   if(Array.isArray(f.levels)&&f.levels.length<=5)for(const level of f.levels){
     if(level?.preview||level?.v!==1||!hex(level.key,24)||level.key===f.key||others.has(level.key)||
        !Array.isArray(level.cells)||level.cells.length>4096||!level.cells.every(pair))continue;
     others.set(level.key,{floor:level.key,allowed:new Set(permanent(level).map(p=>cell(...p)))});
   }
   const geometry=[o.v,o.xyz,o.tri,o.rgb,o.cuts,o.lights];
   const split=match&&geometry.every((x,i)=>x===lastCapture.geometry[i])?
     lastCapture.split:RoomMesh.snapshot(o,f,true);
   lastCapture=o.terrain?{cells:f.cells,offset:f.offset,keys,geometry,split}:null;
   const scene={floor:f.key,allowed,others,split};
   // A chart explicitly binds the two registered origins. No matching
   // by room name, proximity, most recent save or revision number.
   const registrations=v.chart?.memory;
   if(v.chart?.revision===v.revision&&Array.isArray(registrations)&&registrations.length<=6){
     for(const r of registrations){
       const level=r?.floor===scene.floor?scene:others.get(r?.floor);
       if(level&&hex(r.other,24)&&r.other!==level.floor&&pair(r.shift))
         level.peer={floor:r.other,shift:r.shift.slice()};
     }
   }
   return scene;
 }
 // The mesh producer returns the same read-only tile list for unchanged
 // views. Keep defensive copies and their hashes only while it is resident.
 const captures=new WeakMap();
 async function fragments(rows){
   check(Array.isArray(rows)&&rows.length>0&&rows.length<=4096);
   if(captures.has(rows))return captures.get(rows);
   const live=new Map();
   let size=0;
   for(const t of rows){
     validate(t);
     const k=cell(t.x,t.y);
     check(!live.has(k)&&(size+=bytes(t))<=limit);
     live.set(k,copy(t));
   }
   const tiles=await Promise.all([...live].map(async([k,t])=>[k,t,await tileHash(t)]));
   const image=await hash(JSON.stringify(tiles.map(([k,,pin])=>[k,pin])));
   const saved={live:tiles,image};
   captures.set(rows,saved);
   return saved;
 }
 let connection;
 function open(){
   return connection??=new Promise((resolve,reject)=>{
     const req=indexedDB.open(name,1);
     req.onupgradeneeded=()=>req.result.createObjectStore('history');
     req.onerror=req.onblocked=()=>{connection=null;reject(Error('Room storage unavailable'))};
     req.onsuccess=()=>{
       const db=req.result;
       db.onversionchange=db.onclose=()=>{db.close();connection=null};
       resolve(db);
     };
   });
 }
 async function transaction(work){
   const db=await open(),tx=db.transaction('history','readwrite',{durability:'strict'});
   const done=new Promise((resolve,reject)=>{
     tx.oncomplete=resolve;
     tx.onabort=()=>reject(Error('Room storage interrupted'));
   });
   const s=tx.objectStore('history');
   function get(key){
     return new Promise((resolve,reject)=>{
       const r=s.get(key);
       r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
     });
   }
   try{return (await Promise.all([work(s,get),done]))[0]}
   catch(e){try{tx.abort()}catch{}throw e}
 }
 // A bounded, disposable mirror of immutable tile bytes. Authorization is
 // always re-read from the exact committed decision, even on a warm hit.
 const hot=new Map();
 // A return to exactly the same accepted geometry can reuse the keys of
 // its last committed clipping while the new journal write is still queued.
 // No tile bytes or scene references live here. Eviction drops the identity.
 let witnessed=new WeakMap();
 let resident=0;
 function keep(key,t){
   if(hot.has(key))hot.delete(key);
   else resident+=bytes(t);
   hot.set(key,t);
   while(resident>total||hot.size>4096){
     const first=hot.keys().next().value;
     resident-=bytes(hot.get(first));hot.delete(first);
   }
 }
 async function commit(play,{stamp,revision,actor,rules,prior,scene}){
   const head=s=>hash(play+'/'+s);
   const slotFor=level=>hash(play+'/'+actor+'/'+level.floor);
   const [owner,id,parent,slot,otherSlots]=await Promise.all([hash(play),head(stamp),prior&&head(prior),
     scene&&slotFor(scene),scene&&Promise.all([...scene.others.values()].map(slotFor))]);
   const {live,image}=scene?await fragments(await scene.split()):{live:[],image:null};
   if(scene)await Promise.all([scene,...scene.others.values()].map(async l=>{
     if(l.peer)l.peer.slot=await hash(play+'/'+(1-actor)+'/'+l.peer.floor);
   }));
   for(const [k] of live)scene.allowed.delete(k);
   // Only IndexedDB requests are awaited under this lock. A head, its
   // changed floor index and new fragments commit together or not at all.
   const wanted=await transaction(async(s,get)=>{
     const key=[owner,'head',id],old=await get(key);
     if(old){
       check(old.revision===revision&&old.actor===actor&&(!parent||parent===old.parent)&&
         (rules===null||old.rules===null||rules===old.rules)&&
         (!image||!old.image||old.slot===slot&&old.image===image));
     }
     const base=old||(parent&&await get([owner,'head',parent]));
     if(base){
       check(base.book instanceof Map&&base.book.size<=12);
       if(!old)check(revision===base.revision+1||
         revision===base.revision&&actor===base.actor&&rules!==null&&base.rules!==null&&rules===base.rules+1);
     }
     const book=base?.book??new Map();
     const write=!old||!old.image&&image;
     const result=[];
     if(scene){
       const current=book.get(slot);
       const index=current?await get([owner,slot,'index',current]):new Map();
       check(index instanceof Map&&index.size<=4096);
       if(write){
         let changed=false;
         for(const [k,t,pin] of live){
           if(index.get(k)?.pin===pin)continue;
           // A witnessed empty square supersedes its prior contents too.
           index.set(k,{pin,size:bytes(t),revision});
           s.put(t,[owner,slot,'tile',pin]);changed=true;
         }
         if(changed){
           book.set(slot,id);
           check(index.size<=4096&&book.size<=12);
           s.put(index,[owner,slot,'index',id]);
         }
       }
       let size=0;
       async function collect(level,slot,index){
         // Both indices must come from this exact journal branch. Leave
         // legacy records untouched. With no clear recency prefer our own.
         const peer=level.peer,version=peer&&book.get(peer.slot);
         const prior=version&&await get([owner,peer.slot,'index',version]);
         const share=prior instanceof Map&&prior.size<=4096;
         for(const display of level.allowed){
           let k=display,source=slot,row=index.get(k),shift=null;
           if(share){
             const [x,y]=display.split(',').map(Number),[dx,dy]=peer.shift;
             const other=cell(x-dx,y-dy),candidate=prior.get(other);
             if(candidate&&(!row||Number.isSafeInteger(candidate.revision)&&candidate.revision<=revision&&
                 candidate.revision>(row.revision??-1))){
               k=other;source=peer.slot;row=candidate;
               if(dx||dy)shift=peer.shift;
             }
           }
           if(!row)continue;
           const {pin,size:n}=row;
           check(hex(pin)&&Number.isInteger(n)&&n>=0&&n<=limit);
           // Prefer the current floor, then the closest levels. If a
           // distant tile would overflow, its surveyed outline remains.
           if(size+n>total||result.length>=4096)continue;
           size+=n;
           const key=owner+source+pin,cached=hot.get(key);
           result.push({level,key,k,display,shift,pin,n,cached,read:cached||get([owner,source,'tile',pin])});
         }
       }
       await collect(scene,slot,index);
       let i=0;
       for(const level of scene.others.values()){
         const other=otherSlots[i++],version=book.get(other);
         if(!version&&!level.peer)continue;
         const previous=version?await get([owner,other,'index',version]):new Map();
         if(previous instanceof Map&&previous.size<=4096)await collect(level,other,previous);
       }
     }
     if(write)s.put({revision,actor,rules,parent:old?.parent??parent,book,slot,image},key);
     return Promise.all(result.map(async r=>({...r,t:await r.read})));
   });
   await Promise.all(wanted.map(async({t,k,pin,n,cached})=>{
     check(cell(t.x,t.y)===k&&bytes(t)===n);
     if(!cached){validate(t);check(await tileHash(t)===pin)}
   }));
   // Retain the active view and the near end of the read list last so a
   // rapid reversal cannot evict them in favor of an outlying room.
   for(let i=wanted.length-1;i>=0;i--){
     const r=wanted[i];
     // Validate the source first. Move a copy and its cut planes, never
     // the persistent tile or the peer's original hot cache entry.
     if(r.shift){
       r.key+='/'+r.display;
       r.t=translate(r.t,...r.shift);
       check(cell(r.t.x,r.t.y)===r.display);
     }
     keep(r.key,r.t);
   }
   for(const [k,t,pin] of live)keep(owner+slot+pin,t);
   if(scene){
     // Keep only bounded keys to the proven hot copies. A visible room
     // can become dim on the first frame, before another storage round trip.
     const keys=new Map(live.map(([k,,pin])=>[k,owner+slot+pin]));
     for(const level of [scene,...scene.others.values()])level.known=new Map();
     for(const r of wanted)r.level.known.set(r.display,r.key);
     for(const [k,key] of keys)scene.known.set(k,key);
     if(scene.split.identity)witnessed.set(scene.split.identity,{play,actor,floor:scene.floor,keys});
   }
   return wanted.map(r=>r.level===scene?r.t:{...r.t,floor:r.level.floor});
 }
 // An accepted command supplies its input stamp. Without one a resume can
 // only restore that exact head. Never infer ancestry from revision order.
 let tail=Promise.resolve(),latest=0,recent=null;
 const previousLevel=(source,id)=>source.floor===id?source:source.others.get(id);
 function retainFloor(scene,source,play,actor){
   if(!source)return;
   // A newly live square must never inherit a stale appearance. Carry
   // only cells the reader still marks as remembered in this view.
   for(const level of [scene,...scene.others.values()]){
     const known=previousLevel(source,level.floor)?.known;
     level.known=new Map();
     if(known)for(const k of level.allowed){
       const key=known.get(k);
       if(key)level.known.set(k,key);
     }
   }
   const prior=witnessed.get(scene.split.identity);
   if(prior&&prior.play===play&&prior.actor===actor&&prior.floor===scene.floor){
     for(const [k,key] of prior.keys){
       scene.allowed.delete(k);
       scene.known.set(k,key);
     }
   }
 }
 function immediate(play,v){
   if(!recent||recent.play!==play||recent.view!==v)return [];
   const {source,scene}=recent;
   if(!source?.known||!scene)return [];
   const result=[];
   for(const level of [scene,...scene.others.values()]){
     const known=previousLevel(source,level.floor)?.known;
     if(known)for(const k of level.allowed){
       const t=hot.get(known.get(k));
       if(t)result.push(level===scene?copy(t):{...copy(t),floor:level.floor});
     }
   }
   return result;
 }
 // During an uninterrupted shared encounter, retain on-screen decoration
 // across a change of viewpoint. Rebase each floor independently and clip
 // to the receiving observer's approved cells. Do not write another
 // observer's tiles to the personal memory store.
 function translate(tile,dx,dy){
   const t=copy(tile);
   t.x+=dx;t.y+=dy;
   for(let i=0;i<t.data.length;i+=6){t.data[i]+=dx;t.data[i+1]+=dy}
   if(t.cuts)for(let i=0;i<t.cuts.length;i+=5)
     t.cuts[i+4]+=dx*t.cuts[i+2]+dy*t.cuts[i+3];
   return t;
 }
 function rebase(from,to,rows){
   if(!rows?.length||!from||!to)return [];
   const layers=f=>[{...f,offset:[0,0,0]},...f.levels||[]];
   const old=layers(from),now=layers(to),mapping=new Map();
   const delta=from.world&&to.world?from.world.map((v,i)=>v-to.world[i]):
     [...to.offset.map((v,i)=>v-from.offset[i]),0];
   for(const layer of old){
     const dest=now.find(l=>!l.preview&&l.offset[2]===layer.offset[2]+delta[2]);
     if(!dest)continue;
     const [dx,dy]=delta.map((v,i)=>v+layer.offset[i]-dest.offset[i]);
     if(!grid(dx)||!grid(dy))continue;
     mapping.set(layer===old[0]?undefined:layer.key,{floor:dest===now[0]?undefined:dest.key,
       allowed:new Set(permanent(dest).map(String)),dx,dy});
   }
   const output=[];
   for(const tile of rows){
     const m=mapping.get(tile.floor);
     if(!m||!m.allowed.has(cell(tile.x+m.dx,tile.y+m.dy)))continue;
     const t=translate(tile,m.dx,m.dy);t.floor=m.floor;
     output.push(t);
   }
   return output;
 }
 function enqueue(job){
   const task=tail.then(job).catch(()=>[]);
   tail=task.then(()=>{});
   return task;
 }
 // A committed walk range contains lineage only. Keep every head for
 // restore and forks, with a single transaction and one parent lookup.
 function steps(play,rows,prior){
   const sequence=++latest;
   try{
     check(hex(play,32)&&hex(prior)&&rows.length>0);
     const first=rows[0],last=rows.at(-1),actor=first.actor==='ally'?1:0;
     const stamps=new Set([prior]);
     for(const [i,row] of rows.entries()){
       check(row.stepReceipt===true&&hex(row.stamp)&&!stamps.has(row.stamp)&&
         row.actor===first.actor&&['ally','hero'].includes(row.actor)&&
         Number.isSafeInteger(row.revision)&&row.revision>=0&&row.revision===first.revision+i);
       stamps.add(row.stamp);
     }
     const scene=recent&&recent.play===play&&prior===recent.stamp&&first.actor===recent.actor&&
       first.revision===recent.revision+1?recent.scene:null;
     recent={play,view:last,stamp:last.stamp,actor:last.actor,revision:last.revision,scene,source:null};
     return enqueue(async()=>{
       try{
         const [owner,parent,...ids]=await Promise.all([hash(play),...[...stamps].map(s=>hash(play+'/'+s))]);
         await transaction(async(s,get)=>{
           let [base,...heads]=await Promise.all([parent,...ids].map(id=>get([owner,'head',id])));
           for(const [i,id] of ids.entries()){
             const old=heads[i],revision=first.revision+i,from=i?ids[i-1]:parent;
             if(old)check(old.revision===revision&&old.actor===actor&&old.parent===from);
             else if(base)check(base.revision+1===revision);
             const book=(old||base)?.book??new Map();
             check(book instanceof Map&&book.size<=12);
             base=old||{revision,actor,rules:null,parent:from,book,slot:null,image:null};
             if(!old)s.put(base,[owner,'head',id]);
           }
         });
       }catch{if(sequence===latest)recent=null}
     });
   }catch{recent=null;return Promise.resolve()}
 }
 async function observe(play,v,prior=null){
   const sequence=++latest;
   try{
     const {revision,stamp,actor}=v,rules=v.rulePreferences?.revision??null;
     check(hex(play,32)&&hex(stamp)&&Number.isSafeInteger(revision)&&revision>=0&&
       ['hero','ally'].includes(actor)&&(prior===null||hex(prior)&&prior!==stamp)&&
       (rules===null||Number.isSafeInteger(rules)&&rules>=0));
     const scene=capture(v);
     const source=recent&&recent.play===play&&prior===recent.stamp&&actor===recent.actor&&
       revision===recent.revision+1?recent.scene:null;
     const observer=actor==='ally'?1:0;
     if(scene)retainFloor(scene,source,play,observer);
     // Short steps and the pending doorway decision carry no new image.
     // They still have to form an uninterrupted, personal stamp chain.
     const bridge=(v.pending||v.stepReceipt)&&!v.encounter&&!v.outcome&&!v.paused;
     recent={play,view:v,stamp,actor,revision,scene:scene||(bridge?source:null),source:scene?source:null};
     const rows=await enqueue(async()=>{
       try{return await commit(play,{stamp,revision,actor:observer,rules,prior,scene})}
       catch{
         // A rejected head cannot be the source of another fast return.
         if(scene)scene.known=null;
         if(sequence===latest)recent=null;
         return [];
       }
     });
     return sequence===latest?rows.map(copy):[];
   }catch{if(sequence===latest)recent=null;return []}
 }
 function forget(play){
   lastCapture=null;
   if(!hex(play,32))return Promise.resolve();
   latest++;
   recent=null;
   return enqueue(async()=>{
     witnessed=new WeakMap();
     const owner=await hash(play);
     for(const [k,t] of hot)if(k.startsWith(owner)){resident-=bytes(t);hot.delete(k)}
     await transaction(async s=>{s.delete(IDBKeyRange.bound([owner],[owner,[]]))});
   });
 }
 return Object.freeze({observe,steps,immediate,forget,rebase});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoomMemory;
