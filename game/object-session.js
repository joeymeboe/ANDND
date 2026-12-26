// Exploration overlays are projections of one immutable reader response.
// Only the session dispatches a live choice. No action or target is persisted.
const ObjectSession=(()=>{
 'use strict';
 const thumbnails=new Map(),partyArt=new WeakMap();
 // Keep a recent working set (eight looks for each of two seats).
 // Bookmarks and combat projections recreate objects on every read.
 const thumbnailLimit=16;
 // Resolved models include transient equipment. Preference serialization
 // deliberately omits that information, so key on the actual drawn model.
 const thumbnailKey=model=>typeof model==='string'?model:JSON.stringify(model);
 // View choices belong to this device. Rebuilding a room after an action
 // should neither reset them nor commit a move to the campaign.
 const viewKey='andnd.exploration.view.1';
 const view={hints:false,topDown:false};
 try{
   const saved=JSON.parse(localStorage.getItem(viewKey));
   for(const k of Object.keys(view))view[k]=saved?.[k]===true;
 }catch{/* Missing or inaccessible storage uses the default view. */}
 function remember(k,enabled){
   view[k]=enabled;
   try{localStorage.setItem(viewKey,JSON.stringify(view))}catch{/* Keep the setting in memory. */}
 }
 // Generate each generic portrait once, off the movement path, using the
 // exact mesh worn by the actor on the map. Never store a photo in this cache.
 function illustrate(faces){
   const batch=new Map();
   for(const {model,face} of faces){
     if(!model||!face.isConnected)continue;
     const key=thumbnailKey(model);
     if(!batch.has(key)){
       const src=thumbnails.get(key);
       if(src){thumbnails.delete(key);thumbnails.set(key,src)}
       batch.set(key,{key,model,src,faces:[]});
     }
     batch.get(key).faces.push(face);
   }
   const missing=[...batch.values()].filter(row=>!row.src);
   let gl,hero;
   if(missing.length)try{
     const c=document.createElement('canvas');
     c.width=c.height=112;
     gl=c.getContext('webgl',{alpha:true,antialias:true,depth:true,preserveDrawingBuffer:true});
     if(!gl)throw Error('No portrait context');
     gl.viewport(0,0,112,112);gl.clearColor(0,0,0,0);
     gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
     hero=RoomHero.create(gl);
     for(const row of missing){
       const {model,key}=row;
       gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
       const hat=model==='wizard'||model.style==='wizard'&&!model.hair;
       const z=hat?1.17:1.08,s=Math.sin(.13),t=Math.cos(.13);
       hero.draw({target:[0,0,z],right:[1,0,0],up:[0,-s,t],dir:[0,t,s],scale:[2.1,2.1,.05]},
         [{position:[0,0,0],model,yaw:Math.PI-.34,phase:0,stride:0,selected:false}]);
       row.src=c.toDataURL();
       thumbnails.set(key,row.src);
       if(thumbnails.size>thumbnailLimit)thumbnails.delete(thumbnails.keys().next().value);
     }
   }catch{/* Initials are always available. */}
   finally{hero?.dispose();gl?.getExtension('WEBGL_lose_context')?.loseContext()}
   for(const {src,faces:targets} of batch.values())for(const face of targets){
     if(!src||!face.isConnected||face.firstElementChild?.src===src)continue;
     const img=new Image();img.alt='';img.src=src;face.replaceChildren(img);
   }
 }
 const companion=new Set(['switch','group','follow','stay']);
 function partyOrders(v){
   const detailed=v.actions.some(a=>a.verb==='follow'||a.verb==='stay');
   return v.actions.filter(a=>companion.has(a.verb)&&(!detailed||a.verb!=='group'));
 }
 const powers=new Set(['ability','page']);
 // Older readers identify transfers by verb. Other actions need the
 // reader's ownership information, since a room fixture can also say "use".
 function inventoryAction(v,a){
   return !v.pending&&!v.aiming&&(a.verb==='give'||a.verb==='transfer'||
     !v.encounter&&
     Array.isArray(v.inventoryActions)&&v.inventoryActions.includes(a.id));
 }
 function mount({v,play,models,photos,act,el,allowed,blocked,carryNote,notice,restore,leave}){
   const host=el('room'),body=host.closest('.ar-inner'),page=body.closest('.ar-page');
   const map=el('map'),names=new Map(),actions=[],abilities=[],rests=[];
   function indexActions(){
     names.clear();actions.length=abilities.length=rests.length=0;
     for(const [i,a] of v.actions.entries()){
       if(names.has(a.id))throw Error('Duplicate offer');
       names.set(a.id,i);
       if(a.verb==='ability'&&/^Rest( recovery)? · /.test(a.label))rests.push(a);
       else if(companion.has(a.verb))continue;
       else if(powers.has(a.verb))abilities.push(a);
       else if(v.dark&&WaypointTree.remembered(v,a))actions.push(a);
       else if(a.verb!=='step'&&(a.verb!=='go'||a.exterior||a.passageKey)&&(!inventoryAction(v,a)||(v.dark&&a.verb==='use')))actions.push(a);
     }
   }
   indexActions();
   const recovery=actions.filter(a=>a.verb==='stand'||a.verb==='climb');
   const chart=map.querySelector('.cm-root:not([hidden]):not(.cm-named) .cm-title');
   const party=[{name:v.name,hp:v.sheet.hp,max:v.sheet.max,active:true,slot:v.actor}];
   if(v.other)party.push({name:v.other,slot:v.actor==='hero'?'ally':'hero',hp:v.companion?.hp,max:v.companion?.max});
   const ask=()=>!!el('dm-open');
   const root=document.createElement('div');
   root.innerHTML=ObjectHUD.html({title:v.place,floor:chart?.textContent,party,count:actions.length,ask:ask(),...view});
   const fresh=root.firstElementChild,hud=body.querySelector(':scope > .oh-hud')??fresh;
   const art=JSON.stringify([play,party,models]);
   if(partyArt.get(hud)!==art)partyArt.delete(hud);
   if(hud!==fresh){
     // Every handler belongs to the new decision. Keep unchanged artwork
     // mounted and replace stateful slots, including the old Stop control.
     hud.classList.remove('oh-walking');
     for(const next of [...fresh.children]){
       const before=hud.querySelector(':scope > .'+next.classList[0]);
       if(before&&next.matches('.oh-party')&&partyArt.get(hud)===art)continue;
       if(before&&next.matches('.oh-bottom')){
         const a=before.querySelector('[data-oh=all]'),b=next.querySelector('[data-oh=all]');
         if(!a.isEqualNode(b))a.replaceWith(b);
         // A live room keeps its existing Stop and pointer handlers.
         if(!before.querySelector('[data-oh=stop]'))before.append(next.querySelector('[data-oh=stop]'));
         continue;
       }
       if(!before)hud.append(next);
       else if(!before.isEqualNode(next))before.replaceWith(next);
     }
   }
   const find=k=>hud.querySelector('[data-oh="'+k+'"]');
   find('all').hidden=!actions.length&&!!v.actions.length;
   // Named exterior exits have no destination cell. Keep them reachable
   // even on a surveyed floor with no exterior pick or ordinary action.
   const outside=!v.dark&&actions.length===1&&actions[0].verb==='go'&&actions[0].exterior?actions[0]:null;
   if(outside){
     find('all').title=find('all').textContent=outside.label;
     find('all').setAttribute('aria-label',outside.label);
   }else if(recovery.length||!v.actions.length){
     const label=recovery.length?'Recover':'Refresh actions';
     find('all').textContent=label;find('all').setAttribute('aria-label',label);
   }
   const history=typeof GameLog!=='undefined'&&GameLog.mount({play,v,button:find('book')});
   const oldTitle=body.querySelector('h1'),heading=hud.querySelector('h1');
   let panel,restoreNode,observer,room,timer,toast,key,opener,warning,walking=false,closed=false;
   const keep=new Set([map,host,hud]);
   const old=[...body.children].filter(e=>!keep.has(e)&&!e.matches('.magic-strip,#session-dice'));
   // Keep the original, accessible reader controls intact for renderer fallback.
   old.forEach(e=>e.classList.add('oh-original'));
   oldTitle.removeAttribute('id');heading.id='areaTitle';
   if(hud.parentNode!==body)body.append(hud);
   page.classList.add('oh-play');page.scrollTop=0;
   const events=new AbortController(),opts={signal:events.signal};
   function hideToast(){
     clearTimeout(timer);toast?.remove();toast=null;
   }
   function message(text,important=false){
     if(!text||closed)return;
     hideToast();
     toast=document.createElement('button');toast.type='button';toast.className='oh-toast';
     toast.setAttribute('aria-live',important?'assertive':'polite');
     toast.hidden=walking||!!panel;
     if(!important&&text===v.text&&text.length>56){
       const excerpt=document.createElement('span'),more=document.createElement('strong');
       excerpt.textContent=text;more.textContent='Read narration ›';
       toast.setAttribute('aria-label','Read full narration');
       toast.append(excerpt,more);
     }else toast.textContent=text;
     toast.onclick=()=>open(warning===toast?'menu':'book');body.append(toast);
     if(!important)timer=setTimeout(hideToast,5200);
   }
   function dismiss(refocus=true){
     if(!panel)return false;
     observer?.disconnect();restoreNode?.();restoreNode=null;panel.remove();panel=null;key=null;
     if(refocus)(opener?.isConnected?opener:find(actions.length?'all':'menu')).focus({preventScroll:true});
     opener=null;
     if(toast)toast.hidden=walking;
     return true;
   }
   // Move existing controls so IDs, live settings and listeners stay unique.
   function borrow(node){
     const mark=document.createComment('panel control'),hidden=node.classList.contains('oh-original');
     node.before(mark);node.classList.remove('oh-original');
     restoreNode=()=>{node.classList.toggle('oh-original',hidden);mark.replaceWith(node)};
     return node;
   }
   function show(title,rows,anchor=null){
     globalThis.AppTrace?.shown(key==='powers'?54:63);
     if(!rows.length)rows.push(text('Nothing available right now.'));
     if(toast)toast.hidden=true;
     panel=ObjectHUD.card({title,rows,anchor});
     hud.append(panel);
     ObjectHUD.place(panel,anchor);
     panel.focus({preventScroll:true});
     if(anchor&&typeof ResizeObserver!=='undefined'){
       observer=new ResizeObserver(()=>{if(panel)ObjectHUD.place(panel,anchor)});
       observer.observe(panel);
     }
   }
   function text(str){
     const p=document.createElement('p');p.textContent=str;return p;
   }
   function item(label,icon,fn){
     const b=ObjectHUD.row(label,icon);
     b.addEventListener('click',()=>{
       if(!panel?.contains(b)||!allowed()||walking)return;
       const origin=key;
       dismiss(false);fn(origin);
     });
     return b;
   }
   function choice(a){
     const i=names.get(a.id);
     const icon=a.verb==='go'?'door':a.verb==='check'||a.verb==='inspect'?'eye':
       a.verb==='ability'?'sparkle':a.verb==='take'?'bag':'hand';
     const b=item(a.label.replace(/^Rest( recovery)? · /,''),rests.includes(a)?'rest':icon,()=>{
       if(v.actions[i]!==a||!allowed())return;
       if(a.carry?.blocked){message(carryNote(a),true);return}
       act('action-'+i);
     });
     if(a.carry){
       const hint=document.createElement('small');hint.textContent=carryNote(a);
       b.querySelector('span').append(hint);
     }
     b.dataset.offer=String(i);
     if(a.command)b.dataset.command=a.command;
     return b;
   }
   const nav=(label,icon,id)=>item(label,icon,origin=>{leave(origin);act(id)});
   function open(kind,anchor=null,selected=null){
     if(!allowed()||walking||!room||kind==='all'&&!actions.length)return;
     if(key===kind&&!selected){dismiss();return}
     dismiss(false);
     key=kind;
     opener=kind.startsWith('party')?hud.querySelector('.oh-portrait[data-index="'+kind.slice(5)+'"]'):find(kind);
     if(selected){show(selected.title,selected.offers.map(choice),anchor);return}
     if(recovery.length&&(kind==='all'||kind==='rest')){
       const prone=recovery[0].verb==='stand';
       show('Recover',[text(prone?'Stand up, then climb out before moving or resting.':'Choose a free edge to climb out before moving or resting.'),...recovery.map(choice)]);
     }else if(kind==='all'){
       const rows=actions.map(choice);
       if(v.contentNeeded)rows.unshift(text(v.contentNeeded));
       if(v.dark===true)rows.unshift(nav('Check inventory for a light','bag','inventory'));
       if(v.unavailable?.length){
         const details=document.createElement('details'),summary=document.createElement('summary');
         summary.textContent='Unavailable here · '+v.unavailable.length;
         details.append(summary,...v.unavailable.map(row=>text(typeof row==='string'?row:row.label+' · '+row.reason)));
         rows.push(details);
       }
       show('All actions',rows);
     }
     else if(kind==='rest')show('Rest',rests.length?rests.map(choice):[
       text(v.together?'Finish the current decision before resting.':'Bring both characters into the same room to rest.')]);
     else if(kind==='powers'){
       const rows=abilities.map(choice);
       for(const b of body.querySelectorAll('#session-compare,[id^="session-place-"]'))
         rows.unshift(nav(b.textContent,'sparkle',b.id.slice(8)));
       if(!rows.length)rows.push(text('No class abilities or spells available here.'));
       for(const row of v.unavailable||[])if(row.actor===v.actor)rows.push(text(row.label+' · '+row.reason));
       show('Abilities & spells',rows);
     }else if(kind.startsWith('party')){
       // Small or older replies can omit the peer sheet. Keep the orders
       // available without projecting the active character onto that slot.
       const member=party[Number(kind.slice(5))];
       const scout=member.slot!==v.actor&&v.sight;
       show(member.name,[text(v.grouped?'Traveling together':v.together?'In this room · traveling separately':scout?.place||'Not with you'),
         ...(scout?[scout.text,...scout.people,...scout.items].filter(Boolean).map(text):[]),
         ...partyOrders(v).map(choice)]);
     }else if(kind==='book'){
       const lines=[v.text,v.outcome,...v.journal.slice(-6).reverse()].filter(s=>s&&!/^Step (north|south|east|west)\.$/.test(s));
       show('Narration',[...new Set(lines)].map(text).concat(nav('Full journal','journal','journal')));
     }else if(kind==='menu'){
       const rows=[nav('Journal & belongings','journal','journal')];
       rows.push(nav('Optional rules','list','optional-rules'));
       if(room?.tools&&!room.tools.hidden){
         for(const [key,glyph] of [['locate','target'],['overview','top-down'],['levels','angled']]){
           const source=room.tools.querySelector('.rv-'+key);
           if(!source||source.hidden)continue;
           const row=item(source.textContent,glyph,()=>source.click());
           row.classList.add('rv-'+key);rows.push(row);
         }
       }
       // Keep an escape route if an old frame or a lost context has no
       // tappable floor. Never duplicate a working step in the room list.
       rows.push(...v.actions.filter(a=>a.verb==='step'&&!room.canTapStep(a.id)).map(choice));
       if(!chart||!v.actions.some(a=>a.verb==='step'))
         rows.push(...v.actions.filter(a=>a.verb==='go'&&!(room.pinned??room.offers)(a.id)).map(choice));
       const sound=body.querySelector('.oh-original.scene-settings');
       if(sound)rows.push(borrow(sound));
       if(el('save-state')){const s=text(el('save-state').textContent);s.className='oh-save';rows.push(s)}
       if(globalThis.WalkDebug?.active&&globalThis.AppTrace)
         rows.push(item('Report issue','list',()=>message(AppTrace.report(),true)));
       rows.push(item('Save and leave','door',()=>act('home')));
       show('Game menu',rows);
     }
   }
   function select({label,choices,x,y}){
     if(!allowed()||walking||!Number.isFinite(x)||!Number.isFinite(y))return;
     // A tapped doorway may share its hit area with another door or prop.
     const offers=[...new Set(choices)].map(id=>v.actions[names.get(id)]).filter(a=>
       a&&(a.verb==='go'||actions.includes(a))&&room.offers(a.id));
     if(offers.length)open('object',{x,y},{title:label||'Actions',offers});
   }
   function refresh(){
     find('ask').disabled=!ask();
     find('ask').setAttribute('aria-label',ask()?'Ask the DM':'Ask the DM unavailable');
     const status=el('save-state')?.textContent||'',row=hud.querySelector('.oh-save');
     if(row)row.textContent=status;
     if(!el('save-warning')&&/conflict|paused|choose a copy|failed|storage|unavailable/i.test(status)){
       if(toast?.textContent!==status)message(status,true);
       warning=toast;
     }else if(warning){
       if(warning===toast)hideToast();
       warning=null;
     }
   }
   function motion(active){
     walking=active;hud.classList.toggle('oh-walking',active);
     if(active)dismiss(false);
     if(toast)toast.hidden=active||!!panel;
   }
   hud.addEventListener('click',e=>{
     const b=e.target.closest('[data-oh]');
     if(!b||!hud.contains(b)||b.disabled)return;
     const input={kind:b.dataset.oh,index:b.dataset.index,outside:outside?.label};
     // Presentation controls neither consume nor displace a queued action.
     if(!walking&&!allowed()&&!localControl(input.kind)&&room?.queueArrival?.({hud:input}))return;
     activate(input);
   },opts);
   function localControl(kind){
     return room?.arrived&&!blocked()&&['camera','eye','view'].includes(kind);
   }
   function activate({kind,index,outside:prior}){
     const b=kind==='party'?[...hud.querySelectorAll('[data-oh=party]')].find(e=>e.dataset.index===index):find(kind);
     if(!b||b.hidden||b.disabled||kind==='all'&&prior!==outside?.label){globalThis.AppTrace?.mark(63,5,52);return}
     globalThis.AppTrace?.mark(kind==='bag'?51:kind==='ask'?53:kind==='powers'?54:
       ['eye','view','camera'].includes(kind)?60:63);
     const local=localControl(kind);
     if(kind==='camera'&&(walking||local||allowed())){dismiss(false);room?.cycleCamera();return}
     if(walking||!local&&!allowed()){globalThis.AppTrace?.mark(63,5,21);return}
     if(kind==='all'&&outside){dismiss(false);act('action-'+names.get(outside.id));return}
     if(kind==='all'&&!v.actions.length){act('refresh-actions');return}
     if(kind==='close'){dismiss();return}
     if(kind==='bag'){dismiss(false);act('inventory');return}
     if(kind==='party'&&(index==='0'?v.sheet:v.companion?.sheet)){
       dismiss(false);leave('portrait'+index);
       act(index==='0'?'journal':'companion-sheet');return;
     }
     if(kind==='eye'){
       dismiss(false);
       if(!room)return;
       remember('hints',room.hints(!view.hints));
       b.setAttribute('aria-pressed',String(view.hints));return;
     }
     if(kind==='view'){
       dismiss(false);
       if(!room)return;
       remember('topDown',room.setTopDown(!room.topDown()));
       ObjectHUD.setView(hud,view.topDown);return;
     }
     if(kind==='ask'){dismiss(false);if(ask())act('dm-open');return}
     if(kind!=='stop')open(kind==='party'?kind+b.dataset.index:kind);
   }
   map.addEventListener('click',()=>dismiss(false),opts);
   window.addEventListener('resize',()=>{if(key==='object')dismiss(false)},opts);
   document.addEventListener('visibilitychange',()=>{if(document.hidden)dismiss(false)},opts);
   function cameraChanged(mode,announce){ObjectHUD.setCamera(find('camera'),mode,announce)}
   function connect(active){
     if(closed)return;
     room=active;
     const original=find('stop');
     room.stop.classList.add('oh-pill','oh-stop');
     room.stop.dataset.oh='stop';if(original!==room.stop)original.replaceWith(room.stop);
     cameraChanged(room.cameraMode);
     find('camera').hidden=room.tools.hidden;
     find('view').hidden=room.tools.hidden||!room.setTopDown;
     ObjectHUD.setView(hud,!!room.topDown?.());
     const faces=[];
     for(const [i,p] of party.entries()){
       const face=hud.querySelectorAll('.oh-face')[i],model=models?.[i]||HeroAppearance.resolve(i?v.companion?.role:v.role);
       if(!face||photos?.showFace?.(face,play,p.slot,p.name))continue;
       if(model)faces.push({face,model});
     }
     const paint=()=>{
       if(closed||!faces.length)return;
       illustrate(faces);
       if(faces.length===party.length&&faces.every(f=>f.face.querySelector('img')))partyArt.set(hud,art);
     };
     if(faces.every(f=>thumbnails.has(thumbnailKey(f.model))))paint();
     else if(window.requestIdleCallback)requestIdleCallback(paint);
     else setTimeout(paint,0);
     if(v.contentNeeded)message(v.contentNeeded,true);
     else if(notice)message(notice.text,notice.important);
     refresh();
     if(recovery.length)open('all');
     else if(rests.some(a=>a.label.startsWith('Rest recovery · ')))open('rest');
     else if(restore?.kind==='portrait0'||restore?.kind==='portrait1'){
       hud.querySelector('.oh-portrait[data-index="'+restore.kind.slice(-1)+'"]')?.focus({preventScroll:true});
     }else if(restore){
       open(restore.kind);
       if(Number.isInteger(restore.index))panel?.querySelector('[data-offer="'+restore.index+'"]')?.focus();
     }
   }
   function land(next,notice){
     if(closed||panel||recovery.length||outside||!find('all').querySelector('b')||
        !next.actions.length||next.actions.some(a=>a.verb==='stand'||a.verb==='climb'||a.exterior||
          a.label.startsWith('Rest recovery · ')))return false;
     v=next;indexActions();
     const all=find('all');
     if(all.querySelector('b').textContent!==String(actions.length)){
       all.hidden=!actions.length;
       all.title='All actions · '+actions.length;
       all.setAttribute('aria-label',all.title);
       all.querySelector('b').textContent=actions.length;
     }
     if(heading.firstElementChild.textContent!==v.place)heading.firstElementChild.textContent=v.place;
     history?.refresh?.(v);
     hideToast();
     if(notice)message(notice.text,notice.important);
     refresh();
     return true;
   }
   function dispose(stay=false){
     if(history)history.dispose();
     closed=true;events.abort();dismiss(false);hideToast();
     if(stay===true)heading.removeAttribute('id');
     else{hud.remove();page.classList.remove('oh-play')}
     old.forEach(e=>e.classList.remove('oh-original'));oldTitle.id='areaTitle';
   }
   return {land,select,blocked,motion,activate,connect,refresh,dismiss,dispose,message,cameraChanged,
     hints:view.hints,topDown:view.topDown,
     restorePowers(index){restore={kind:'powers',index}},
     suspend(){dismiss(false);hideToast()}};
 }
 return Object.freeze({mount,inventoryAction,illustrate,partyOrders});
})();
