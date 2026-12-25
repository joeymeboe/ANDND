// Player-facing event cache. The reader owns which rows may be shown and
// resolves every roll. History is never an input to movement, combat or saves.
globalThis.GameLog=(()=>{
 'use strict';
 const storage='andnd.game-log.1',pageSize=48;
 const observed=new WeakMap(),pending=new Map(),deferred=new Set(),failed=new Set();
 let connection,mounted,log,detail;
 const compare=(a,b)=>a.revision-b.revision||a.index-b.index;
 const key=a=>a.revision+'-'+a.index;
 function openStore(){
   return connection??=new Promise((resolve,reject)=>{
     const req=indexedDB.open(storage,1);
     req.onupgradeneeded=()=>req.result.createObjectStore('rows',{keyPath:['play','revision','index']});
     req.onerror=req.onblocked=()=>reject(Error('Game Log unavailable'));
     req.onsuccess=()=>{
       const db=req.result;
       db.onclose=db.onversionchange=()=>{connection=null;db.close()};
       resolve(db);
     };
   }).catch(e=>{connection=null;throw e});
 }
 // A retry, second witness or synced copy addresses the same event. Repeated
 // rolls with equal text but different positions stay separate.
 // Entries remain readable via pending even during a failed save. A crash
 // must not leave text from an uncommitted outcome at a reusable revision.
 function release(play){
   if(deferred.delete(play)){
     const entries=Array.from(pending.get(play).values()).sort(compare);
     if(entries.length)return store(play,entries);
   }
 }
 async function store(play,entries,hold=false){
   if(!pending.has(play))pending.set(play,new Map());
   const buffer=pending.get(play);
   for(const e of entries)buffer.set(key(e),e);
   if(hold){deferred.add(play);return}
   try{
     const db=await openStore();
     await new Promise((resolve,reject)=>{
       const tx=db.transaction('rows','readwrite');
       tx.oncomplete=resolve;
       tx.onabort=()=>reject(Error('Game Log write interrupted'));
       const rows=tx.objectStore('rows');
       // Restoring a save can replay many revisions. Inspect just keys, in
       // the write transaction, to fill gaps without rewriting old text.
       const range=IDBKeyRange.bound([play,entries[0].revision],[play,entries.at(-1).revision,Infinity]);
       const prior=rows.getAllKeys(range);
       prior.onsuccess=()=>{
         const present=new Set(prior.result.map(([,revision,index])=>revision+'-'+index));
         for(const e of entries)if(!present.has(key(e))){
           rows.add(e);
           present.add(key(e));
         }
       };
     });
     for(const e of entries)if(buffer.get(key(e))===e)buffer.delete(key(e));
     if(!buffer.size){pending.delete(play);failed.delete(play)}
   }catch{
     // Storage failures must never block or roll back the player's action.
     failed.add(play);
     if(log?.play===play)log.warning.hidden=false;
   }
 }
 async function read(play,before,max){
   const entries=new Map();
   try{
     const db=await openStore();
     await new Promise((resolve,reject)=>{
       const upper=before?[play,before.revision,before.index]:[play,max,Infinity];
       const range=IDBKeyRange.bound([play],upper,false,true);
       const tx=db.transaction('rows','readonly');
       const request=tx.objectStore('rows').openCursor(range,'prev');
       tx.oncomplete=resolve;
       tx.onabort=()=>reject(Error('Game Log read interrupted'));
       request.onsuccess=()=>{
         const cursor=request.result;
         if(!cursor)return;
         const e=cursor.value;
         entries.set(key(e),e);
         if(entries.size<pageSize)cursor.continue();
       };
     });
   }catch{failed.add(play)}
   for(const e of pending.get(play)?.values()||[]){
     if(e.revision<=max&&(!before||compare(e,before)<0))entries.set(key(e),e);
   }
   return Array.from(entries.values()).sort(compare).slice(-pageSize);
 }
 function extract(play,v){
   const entries=[];
   const groups=Array.isArray(v.gameLog)?v.gameLog:[v.gameLog];
   for(const group of groups){
     if(!group||!Number.isSafeInteger(group.revision)||group.revision<0||!Array.isArray(group.rows))continue;
     const start=Number.isSafeInteger(group.start)&&group.start>=0?group.start:0;
     group.rows.forEach((raw,i)=>{
       const row={};
       if(typeof raw==='string')row.line=raw;
       else for(const k of ['line','title','spell','summary','kind','outcome','roll','damage','breakdown','effect']){
         if(typeof raw?.[k]==='string'&&raw[k])row[k]=raw[k];
       }
       if(row.title||row.line)entries.push({play,revision:group.revision,index:start+i,row});
     });
   }
   return entries.sort(compare);
 }
 function observe(play,v,hold=false){
   if(!play||!v||typeof v!=='object')return;
   const prior=observed.get(v);
   if(prior?.play===play)return prior.done;
   const entries=extract(play,v),done=entries.length?store(play,entries,hold):undefined;
   const tail=entries.at(-1);
   // A later bookkeeping line in the same commit must not hide an attack.
   const results=entries.filter(e=>e.revision===tail.revision&&e.row.outcome);
   const latest=results.at(-1)||tail;
   observed.set(v,{play,latest,done,results:results.length});
   if(log?.play===play&&entries.length)log.update(entries);
   return done;
 }
 function node(parent,tag,cls,text){
   const n=document.createElement(tag);
   n.className=cls;
   if(text)n.textContent=text;
   parent.append(n);
   return n;
 }
 function button(parent,cls,text,click){
   const b=node(parent,'button',cls,text);
   b.type='button';
   b.onclick=click;
   return b;
 }
 function glyph(parent,cls,name,label,click){
   const b=button(parent,cls,'',click);
   b.innerHTML=ObjectHUD.svg(name,1.9);
   b.setAttribute('aria-label',label);
   b.title=label;
   return b;
 }
 function dismiss(){
   const layer=detail||log;
   if(!layer)return false;
   if(detail)detail=null;else log=null;
   layer.dialog.close();
   layer.dialog.remove();
   if(layer.from?.isConnected)layer.from.focus({preventScroll:true});
   return true;
 }
 function clear(){while(dismiss()){}}
 function panel(title,cls){
   const from=document.activeElement;
   const dialog=node(document.body,'dialog','gl-panel '+cls);
   dialog.setAttribute('aria-label',title);
   const head=node(dialog,'div','gl-header');
   if(cls==='gl-history')node(head,'span','gl-icon').innerHTML=ObjectHUD.svg('journal');
   node(head,'h2','gl-heading',title);
   glyph(head,'gl-close','close','Close '+title,dismiss);
   dialog.oncancel=e=>{e.preventDefault();dismiss()};
   dialog.onclick=e=>{
     const r=dialog.getBoundingClientRect();
     if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dismiss();
   };
   return {dialog,from};
 }
 function inspect(title,lines){
   if(detail)dismiss();
   detail=panel(title,'gl-detail');
   const body=node(detail.dialog,'div','gl-text');
   for(const line of lines)if(line)node(body,'p','',line);
   detail.dialog.showModal();
 }
 function render(parent,row){
   const item=node(parent,'div','gl-entry');
   if(!row.title){
     node(item,'div','gl-line',row.line);
     return item;
   }
   const first=node(item,'div','gl-title');
   const spell=row.spell&&row.summary?row.title.indexOf(row.spell):-1;
   if(spell>=0){
     first.append(row.title.slice(0,spell));
     button(first,'gl-link gl-spell',row.spell,()=>inspect(row.spell,[row.summary]));
     first.append(row.title.slice(spell+row.spell.length));
   }else first.textContent=row.title;
   const second=node(item,'div','gl-result');
   if(row.kind)second.append(row.kind+(row.outcome?' · ':' '));
   if(row.outcome){
     const good=/^(hit|critical|success|passed|saved|applied)/i.test(row.outcome);
     const cls='gl-outcome '+(good?'gl-good':'gl-other');
     if(row.roll||row.effect)button(second,'gl-link '+cls,row.outcome,
       ()=>inspect([row.kind,row.outcome].filter(Boolean).join(' · '),[row.roll,row.effect]));
     else node(second,'strong',cls,row.outcome);
   }
   if(row.damage){
     second.append(' · ');
     if(row.breakdown)button(second,'gl-link gl-damage',row.damage,()=>inspect(row.damage,[row.breakdown]));
     else node(second,'strong','gl-damage',row.damage);
   }
   return item;
 }
 function show(play){
   if(!play)return false;
   if(log?.play===play)return true;
   clear();
   const scope=mounted?.play===play?mounted:null;
   const state=log={...panel('Game Log','gl-history'),play,max:scope?.revision??Infinity};
   globalThis.AppTrace?.shown(56);
   if(globalThis.WalkDebug?.active&&globalThis.AppTrace){
     const report=button(state.dialog,'gl-link','Report issue',()=>{report.textContent=AppTrace.report()});
   }
   const warning=state.warning=node(state.dialog,'p','gl-warning','Some history may be available only until you close the app.');
   warning.hidden=!failed.has(play);
   const list=node(state.dialog,'div','gl-list');
   list.tabIndex=0;
   list.setAttribute('aria-label','Campaign events');
   const blank=node(list,'p','gl-blank','Loading…');
   let first=null,loading=false,finished=false;
   const shown=new Map();
   function add(rows,initial=false){
     if(!rows.length)return;
     const bottom=initial||list.scrollHeight-list.clientHeight-list.scrollTop<4;
     const old=first&&shown.get(key(first));
     const y=old?.offsetTop,top=list.scrollTop;
     if(!first)list.replaceChildren();
     const prepend=first&&compare(rows.at(-1),first)<0;
     const fragment=prepend?document.createDocumentFragment():list;
     for(const e of rows){
       const id=key(e);
       if(shown.has(id))continue;
       const item=render(fragment,e.row);
       item.dataset.entry=id;
       item.eventOrder=e;
       const tail=item.previousElementSibling;
       if(tail&&compare(e,tail.eventOrder)<0){
         let next=tail;
         while(next.previousElementSibling&&compare(e,next.previousElementSibling.eventOrder)<0)
           next=next.previousElementSibling;
         fragment.insertBefore(item,next);
       }
       shown.set(id,item);
       if(!first||compare(e,first)<0)first=e;
     }
     if(prepend)list.prepend(fragment);
     if(bottom)list.scrollTop=list.scrollHeight;
     else if(old)list.scrollTop=top+old.offsetTop-y;
   }
   state.update=rows=>{
     state.max=Math.max(state.max,rows.at(-1).revision);
     add(rows.filter(e=>finished||!first||compare(e,first)>=0));
   };
   async function earlier(){
     if(loading||finished||log!==state)return;
     loading=true;
     const start=first;
     const rows=await read(play,start,state.max);
     if(log!==state)return;
     warning.hidden=!failed.has(play);
     add(rows,!start);
     loading=false;finished=rows.length<pageSize;
     if(!first){
       // Older readers can still supply their short, visible event list.
       const fallback=scope?.recent||[];
       if(fallback.length){
         blank.remove();
         for(const line of fallback)render(list,{line});
       }else blank.textContent='No events yet.';
     }
   }
   list.onscroll=()=>{if(list.scrollTop<90)earlier()};
   state.dialog.showModal();
   earlier();
   return true;
 }
 function mount({play,v,button:book,host}){
   mounted?.dispose();
   if(log&&log.play!==play)clear();
   const trigger=e=>{e.stopImmediatePropagation();show(play)};
   if(book){
     book.title='Game Log';
     book.setAttribute('aria-label','Game Log');
     book.addEventListener('click',trigger,true);
   }
   let slot,shortcut;
   if(host){
     host.classList.add('gl-feedback');
     slot=node(host,'div','gl-slot');
     slot.setAttribute('role','status');
     shortcut=glyph(host,'gl-shortcut','journal','Game Log',trigger);
   }
   function refresh(view=v){
     if(mounted!==api)return;
     v=view;
     api.revision=Number.isSafeInteger(v.revision)?v.revision:Infinity;
     api.recent=Array.isArray(v.journal)?v.journal:[];
     observe(play,v);
     if(slot){
       const data=observed.get(v),row=data?.latest?.row;
       // A final miss can follow a hit. Flag additional results on this
       // shortcut so the last roll cannot be mistaken for the entire turn.
       if(data?.results>1){
         shortcut.dataset.more='+'+(data.results-1);
         shortcut.setAttribute('aria-label','Game Log · '+data.results+' results');
       }else{
         delete shortcut.dataset.more;
         shortcut.setAttribute('aria-label','Game Log');
       }
       slot.replaceChildren();
       render(slot,row||{line:api.recent.at(-1)||v.text||'Combat begins.'});
     }
   }
   function dispose(){
     if(mounted!==api)return;
     mounted=null;
     book?.removeEventListener('click',trigger,true);
     host?.replaceChildren();
     // A new view replaces the old HUD synchronously on a witnessed action.
     // Keep the reading position across that remount but dismiss on leaving.
     queueMicrotask(()=>{
       if(mounted?.play!==play||host&&!mounted?.combat)clear();
     });
   }
   const api=mounted={play,combat:!!host,open:()=>show(play),dismiss,dispose,refresh};
   refresh();
   return api;
 }
 return {mount,observe,release,dismiss,show,open:()=>show(mounted?.play)};
})();
