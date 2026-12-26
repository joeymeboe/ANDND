// Cosmetic preferences belong to the phone, keyed by bookmark and stable seat.
// The client never submits them to a campaign or adds them to a character sheet.
const HeroAppearance=(()=>{
 'use strict';
 const choices=Object.freeze({rogue:'Rogue',warrior:'Warrior',cleric:'Cleric',wizard:'Wizard',
   ranger:'Ranger',barbarian:'Barbarian',monk:'Monk',bard:'Bard',
   ...(typeof HeroAssets==='undefined'?{}:HeroAssets.styles)});
 const assets=typeof HeroAssets==='undefined'?{}:HeroAssets;
 const items=assets.items||{};
 const slots={main:'Main hand',off:'Off hand',body:'Armor',head:'Head',back:'Back',
   waist:'Waist',feet:'Feet',hands:'Hands',neck:'Neck',stow:'Stowed'};
 const accessorySlots={...slots,chest:'Chest'};
 const slotOf=id=>assets.itemSlots?.[id]??(id==='sun-satchel'?'chest':undefined);
 const gearOrder=Object.keys(slots),itemOrder=['chest','waist','back',...gearOrder.filter(k=>k!=='waist'&&k!=='back')];
 // JSON data only. Check property descriptors before reading indices so
 // sparse, inherited, accessor and decorated arrays cannot become a look.
 function list(input,cosmetics){
   const order=cosmetics?itemOrder:gearOrder;
   if(!Array.isArray(input)||Object.getPrototypeOf(input)!==Array.prototype||
     input.length>order.length||Reflect.ownKeys(input).length!==input.length+1)return null;
   const bySlot=new Map();
   for(let i=0;i<input.length;i++){
     const d=Object.getOwnPropertyDescriptor(input,i);
     if(!d?.enumerable||typeof d.value!=='string'||(cosmetics&&!Object.hasOwn(items,d.value)))return null;
     const slot=cosmetics?slotOf(d.value):d.value;
     if(!order.includes(slot)||bySlot.has(slot))return null;
     bySlot.set(slot,d.value);
   }
   return order.filter(k=>bySlot.has(k)).map(k=>bySlot.get(k));
 }
 const catalog=Object.freeze({
   build:Object.freeze(["Original","Lean","Broad"]),
   face:Object.freeze(["Original","Angular","Round"]),
   skin:Object.freeze(["Original","Porcelain","Sand","Bronze","Umber","Ebony","Olive"]),
   hair:Object.freeze(["Outfit","Crop","Bob","Topknot","Braids"]),
   hairColor:Object.freeze(["Original","Ebony","Chestnut","Copper","Gold","Silver","Plum"]),
   cloth:Object.freeze(["Original","Ruby","Saffron","Forest","Lagoon","Cobalt","Amethyst","Pearl","Onyx"])
 });
 const colors=Object.freeze({
   skin:Object.freeze([null,"#f5cfb4","#dfa878","#b46c43","#804529","#512d24","#ada16a"]),
   hairColor:Object.freeze([null,"#2c2126","#743d27","#c6592a","#e6b659","#c6cad8","#753c6a"]),
   cloth:Object.freeze([null,"#b93542","#e29524","#388350","#167e84","#445bba","#8554a9","#ddd5be","#353344"])
 });
 const fields=Object.keys(catalog);
 const extra={fighter:'warrior',paladin:'warrior',druid:'ranger',sorcerer:'wizard',warlock:'wizard',
   pugilist:'monk',tarocchi:'wizard',mystic:'monk'};
 const valid=x=>typeof x==='string'&&Object.hasOwn(choices,x),seat=x=>x==='hero'||x==='ally';
 const original=style=>({v:1,style:valid(style)?style:'auto',build:0,face:0,skin:0,hair:0,hairColor:0,cloth:0});
 // Always detach the editable draft. Only known own data fields enter
 // the saved pick, in the same order regardless of authoring order.
 function describe(pick){
   if(!pick||typeof pick!=='object'||Array.isArray(pick))return original(pick);
   const proto=Object.getPrototypeOf(pick);
   if(proto!==Object.prototype&&proto!==null)return original();
   const d=Object.getOwnPropertyDescriptors(pick),own=k=>Object.hasOwn(d,k)&&
     d[k].enumerable&&Object.hasOwn(d[k],'value');
   if(!own('v')||![1,2,3].includes(d.v.value)||!own('style')||typeof d.style.value!=='string')return original();
   const item=d.v.value===2&&own('item');
   const multi=d.v.value===3;
   if(Reflect.ownKeys(d).length!==fields.length+2+(multi?2:Number(item)))return original();
   const out=original(d.style.value);
   for(const k of fields){
     if(!own(k))return original();
     const n=d[k].value;
     if(!Number.isInteger(n)||n<0||n>=catalog[k].length)return original();
     out[k]=n||0;
   }
   if(!out.hair)out.hairColor=0;
   if(item&&typeof d.item.value==='string'&&Object.hasOwn(items,d.item.value)){
     out.v=2;out.item=d.item.value;
   }
   if(multi){
     if(!own('items')||!own('hidden'))return original();
     const worn=list(d.items.value,true),hidden=list(d.hidden.value,false);
     if(!worn||!hidden)return original();
     out.v=3;out.items=worn;out.hidden=hidden;
   }
   return out;
 }
 function value(pick){
   if(typeof pick==='string')return valid(pick)?pick:'auto';
   const out=describe(pick);
   return out.v===3||out.item||fields.some(k=>out[k])?out:out.style;
 }
 function resolve(cls,pick){
   const chosen=value(pick);
   const base=valid(cls)?cls:typeof cls==='string'&&Object.hasOwn(extra,cls)?extra[cls]:null;
   if(typeof chosen==='string')return chosen==='auto'?base:chosen;
   if(chosen.style==='auto')chosen.style=base||'auto';
   return chosen;
 }
 const key=id=>'andnd.appearance.1.'+id;
 // Avoid turning a failed read or an obsolete edit into a write over
 // the other seat. The provenance never enters JSON or the game save.
 const sources=new WeakMap();
 function read(play){
   let raw,stored;
   try{raw=localStorage.getItem(key(play));stored=JSON.parse(raw)}
   catch{raw=undefined}
   const row=k=>({base:resolve(stored?.[k]?.base),pick:value(stored?.[k]?.pick)});
   const rows={hero:row('hero'),ally:row('ally')};
   sources.set(rows,{play,raw});
   return rows;
 }
 function write(play,rows){
   try{
     if(typeof play!=='string'||!/^[0-9a-f]{32}$/.test(play)||!rows?.hero||!rows.ally)return false;
     const source=sources.get(rows);
     if(source&&(source.play!==play||source.raw===undefined||source.raw!==localStorage.getItem(key(play))))return false;
     const row=k=>({base:resolve(rows[k].base),pick:value(rows[k].pick)});
     const json=JSON.stringify({hero:row('hero'),ally:row('ally')});
     localStorage.setItem(key(play),json);
     if(localStorage.getItem(key(play))!==json)return false;
     sources.set(rows,{play,raw:json});
     return true;
   }catch{return false}
 }
 // Reserve only a fresh campaign key. Roll back only our own unchanged
 // local preferences if creating the bookmark fails before submission.
 function reserve(play,rows){
   const before=read(play);
   if(sources.get(before).raw!==null||!write(play,rows))return null;
   const {raw}=sources.get(rows);
   return ()=>{try{if(localStorage.getItem(key(play))===raw)localStorage.removeItem(key(play))}catch{}};
 }
 function observe(play,view){
   if(!seat(view.actor)||!play)return;
   const rows=read(play),base=resolve(view.role);
   if(base&&rows[view.actor].base!==base){rows[view.actor].base=base;write(play,rows)}
 }
 function compose(model,gear){
   return typeof HeroEquipment!=='undefined'&&HeroEquipment.compose?
     HeroEquipment.compose(model,gear):model;
 }
 function models(play,view){
   if(!seat(view.actor))return [];
   const rows=read(play),a=view.actor;
   const id=k=>resolve((k===a?view.role:view.companion?.role)??rows[k].base,rows[k].pick);
   const pair=typeof HeroEquipment==='undefined'?null:HeroEquipment.party?.(view);
   return [compose(id(a),pair?.[0]??[]),compose(id(a==='hero'?'ally':'hero'),pair?.[1]??[])];
 }
 function label(cls,pick){
   const chosen=value(pick),style=typeof chosen==='string'?chosen:chosen.style;
   const name=valid(style)?choices[style]:'Auto · '+(choices[resolve(cls)]||'Adventurer');
   return typeof chosen==='string'?name:'Custom · '+name;
 }
 function picker(ui,{cls,pick,apply,back,name,gear=[]}){
   // Keep changes local to this opening. The writer gets one normalized
   // value on Apply, including when the original was a legacy string.
   const api=HeroAppearance,{esc}=ui,original=api.describe(pick);
   const tabs={outfit:'Outfit',gear:'Gear',shape:'Shape',hair:'Hair',colors:'Colors'};
   const accessories=look=>look.items??(look.item?[look.item]:[]);
   const chosen=(look,slot)=>accessories(look).find(id=>slotOf(id)===slot);
   const groups=itemOrder.map(slot=>({
     slot,options:Object.entries(items).filter(([id])=>slotOf(id)===slot)
   })).filter(g=>g.options.length);
   const worn=new Map();
   for(const row of gear){
     if(!row||!gearOrder.includes(row.slot)||typeof row.id!=='string'||!Object.hasOwn(assets.gear||{},row.id))continue;
     if(!worn.has(row.slot))worn.set(row.slot,assets.gear[row.id].label);
   }
   const equipped=gearOrder.filter(slot=>worn.has(slot)||original.hidden?.includes(slot));
   const paths={
     left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
     turnLeft:'M7 7L2 11l5 4M3 11h9c13 0 13 8 2 8',
     turnRight:'M17 7l5 4-5 4m4-4h-9c-13 0-13 8-2 8',
     zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6M7 10h6m-3-3v6',
     full:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6M7 10h6',
     walk:'M16 4a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM5 13l2-4 5-2 3 5 4 1M12 7l-2 7 5 3 2 5M10 14l-2 5-5 2',
     pause:'M8 5v14m8-14v14',reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',check:'M5 12l5 5L20 7',
     eye:'M2 12Q12 -2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
     blind:'M3 3l18 18M9 5.5Q16 4 22 12l-3 3M5 8l-3 4q7 9 14 6',
     hair0:'M4 12v-2a8 8 0 0 1 16 0v2M2 12h20M5 13v5l4 3m10-8v5l-4 3M12 4v6',
     hair1:'M5 16L3 9l3-1-1-3 5 1 1-3 4 2 3-1 3 5-2 7-2-7-4 2-5-2-3 7M7 16l3 4h4l3-4',
     hair2:'M19 19l3-2c-3-5 1-14-10-14S5 12 2 17l4 2 1-9 6-4-1 4 5-1 2 10M7 15l3 5h4l3-5',
     hair3:'M9 6Q5 1 12 1t3 5M5 15C2 3 22 3 19 15l-7-5zM6 15l4 6h4l4-6',
     hair4:'M5 11C4 0 20 0 19 11l-7-5zM5 11l-2 3 2 2-2 2 2 2-2 2m16-11 2 3-2 2 2 2-2 2 2 2M7 13l3 4h4l3-4'
   };
   const symbol=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
   const control=(id,title,icon,body='')=>'<button type="button" id="hero-'+id+'" aria-label="'+title+'">'+(icon?symbol(icon):'')+body+'</button>';
   function select(id,title,rows){
     return '<div class="hs-field"><label for="hero-'+id+'">'+title+'</label><div class="hs-select">'+
       control(id+'-prev','Previous '+title.toLowerCase(),'left')+
       '<select id="hero-'+id+'">'+Object.entries(rows).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select>'+
       control(id+'-next','Next '+title.toLowerCase(),'right')+'</div></div>';
   }
   function group(key,title){
     const palette=api.colors[key],hair=key==='hair';
     return '<div class="hs-field" id="hero-'+key+'"><div>'+title+'<span id="hero-'+key+'-label"></span></div>'+
       '<div role="group" aria-label="'+title+'" class="'+(palette?'hs-swatches':hair?'hs-cuts':'hs-shapes')+'">'+
       api.catalog[key].map((label,i)=>'<button type="button" data-pick="'+key+'" data-n="'+i+'" aria-label="'+esc(label)+'">'+
         (palette?'<span class="hs-color" '+(i?'style="--hs-color:'+palette[i]+'"':'')+'>'+symbol('check')+'</span>':
          hair?symbol('hair'+i):esc(label))+'</button>').join('')+'</div></div>';
   }
   function accessory({slot,options},i){
     const id=i?'item-'+slot:'item';
     return '<div class="hs-accessory"><label for="hero-'+id+'">'+accessorySlots[slot]+'</label>'+
       '<select id="hero-'+id+'" data-slot="'+slot+'" aria-label="'+accessorySlots[slot]+' accessory">'+
       '<option value="">None</option>'+options.map(([key,label])=>
         '<option value="'+esc(key)+'">'+esc(label)+'</option>').join('')+'</select></div>';
   }
   function piece(slot){
     const label=esc(worn.get(slot)||'Empty slot');
     return '<div class="hs-piece" id="hero-piece-'+slot+'">'+
       '<button type="button" data-inspect="'+slot+'" aria-label="Inspect '+label+'"'+(worn.has(slot)?'':' disabled')+'>'+
       symbol('zoom')+'<span><small>'+slots[slot]+'</small>'+label+'</span></button>'+
       '<button type="button" data-hide="'+slot+'"></button></div>';
   }
   const controls={
     outfit:select('appearance','Outfit',{auto:api.label(cls,'auto'),...api.choices})+
       groups.map(accessory).join('')+
       (groups.length<3?'<p>Appearance only. Your class and equipment stay the same.</p>':''),
     gear:equipped.map(piece).join('')+
       '<p id="hero-gear-hint">Tap gear to inspect it. Hidden gear stays equipped.</p>'+
       '<p id="hero-no-gear" class="hs-empty">No gear to show yet. Equipped gear will appear here.</p>',
     shape:group('build','Build')+group('face','Face'),
     hair:group('hair','Hairstyle')+group('hairColor','Hair color')+
       '<p id="hero-hint">Choose a hairstyle to replace headwear and unlock hair colors.</p>',
     colors:group('skin','Skin')+group('cloth','Fabric')
   };
   const stage='<div class="hs-stage" id="hero-stage">'+
     '<div class="hs-orbit" aria-hidden="true"></div><div class="hs-plinth" aria-hidden="true"></div>'+
     '<canvas id="hero-figure" role="img" aria-label="3D figure. Drag sideways to turn."></canvas>'+
     '<p id="hero-fallback" hidden>3D preview unavailable. You can still choose your look.</p>'+
     control('zoom','Zoom in on face','zoom')+control('walk','Preview walking','walk')+
     control('left','Turn left','turnLeft')+control('right','Turn right','turnRight')+
     control('front','Face front',null,'Front')+control('before','Compare with original',null,'Before')+'</div>';
   const nav='<nav aria-label="Appearance options">'+Object.entries(tabs).map(([key,label])=>
     '<button type="button" data-tab="'+key+'" aria-controls="hero-panel-'+key+'">'+label+'</button>').join('')+'</nav>';
   const pane='<div class="hs-options">'+Object.entries(controls).map(([key,html])=>
     '<section id="hero-panel-'+key+'" aria-label="'+tabs[key]+'" hidden>'+html+'</section>').join('')+'</div>';
   const footer='<div class="hs-actions"><p id="hero-feedback" role="alert"></p>'+
     control('reset','Reset appearance to class default','reset','Reset')+
     '<button type="button" id="hero-apply" class="ar-main">Use look</button></div>';
   const body='<div id="hero-studio">'+stage+nav+pane+footer+'</div>';
   let draft=api.describe(pick),before=false,tab='outfit',zoom=false,yaw=Math.PI,walking=false,inspect=null;
   let closed=false,gl=null,renderer=null,frame=0,resizer,observer,drag,preview;
   ui.show('sessionAppearance',ui.page('Appearance',body),exit);
   const get=k=>document.getElementById('hero-'+k);
   const root=get('studio'),canvas=get('figure'),stageEl=get('stage'),feedback=get('feedback');
   const title=root.parentElement.querySelector('h1');
   const identity=document.createElement('small');
   identity.textContent=[name,cls&&cls[0].toUpperCase()+cls.slice(1)].filter(Boolean).join(' · ');
   title.append(identity);
   const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
   function sync(){
     const changed=JSON.stringify(original)!==JSON.stringify(draft);
     if(!changed)before=false;
     get('before').disabled=!changed;
     pressed(get('before'),before);
     get('before').textContent=before?'After':'Before';
     get('before').setAttribute('aria-label',before?'Show my edits':'Compare with original');
     get('apply').textContent=before?'Revert to original':'Use look';
     const view=before?original:draft;
     // The draft changes on edits. Turning or walking reuses the same outfit.
     preview=compose(api.resolve(cls,view),gear);
     for(const button of root.querySelectorAll('button[data-tab]')){
       const key=button.dataset.tab;
       pressed(button,key===tab);
       get('panel-'+key).hidden=key!==tab;
     }
     get('appearance').value=view.style;
     for(const input of root.querySelectorAll('[data-slot]')){
       input.value=chosen(view,input.dataset.slot)||'';
       input.classList.toggle('hs-active',!!input.value);
     }
     const empty=!worn.size&&!view.hidden?.length;
     get('no-gear').hidden=!empty;
     get('gear-hint').hidden=empty;
     for(const slot of equipped){
       const row=get('piece-'+slot),toggle=row.querySelector('[data-hide]'),focus=row.querySelector('[data-inspect]');
       const hidden=!!view.hidden?.includes(slot),action=hidden?'Show':'Hide';
       focus.disabled=hidden||!worn.has(slot);
       pressed(focus,inspect===slot);
       row.classList.toggle('hs-hidden',hidden);
       row.hidden=!worn.has(slot)&&!hidden;
       toggle.innerHTML=symbol(hidden?'blind':'eye')+action;
       toggle.setAttribute('aria-label',action+' '+(worn.get(slot)||'gear')+' · '+slots[slot]);
     }
     for(const key of Object.keys(api.catalog))get(key+'-label').textContent=api.catalog[key][view[key]];
     for(const button of root.querySelectorAll('[data-pick]'))pressed(button,view[button.dataset.pick]===Number(button.dataset.n));
     get('hairColor').hidden=!view.hair;
     get('hint').hidden=!!view.hair;
     get('zoom').innerHTML=symbol(zoom||inspect?'full':'zoom');
     get('zoom').setAttribute('aria-label',zoom||inspect?'Show full figure':'Zoom in on face');
     get('walk').innerHTML=symbol(walking?'pause':'walk');
     get('walk').setAttribute('aria-label',walking?'Pause walking':'Preview walking');
     pressed(get('walk'),walking);
     stageEl.classList.toggle('hs-close',zoom||!!inspect);
     schedule();
   }
   function wardrobe(wornItems,hidden){
     before=false;feedback.textContent='';
     const next={...draft,v:1};
     delete next.item;delete next.items;delete next.hidden;
     // Leave a single legacy accessory usable by existing presets.
     if(!hidden.length&&wornItems.length===1&&draft.v!==3&&
        (!assets.itemSlots||wornItems[0]==='sun-satchel')){
       next.v=2;next.item=wornItems[0];
     }else if(wornItems.length||hidden.length){
       next.v=3;next.items=wornItems;next.hidden=hidden;
     }
     draft=api.describe(next);sync();
   }
   function update(key,value){
     before=false;feedback.textContent='';inspect=null;
     draft[key]=value;
     if(key==='hair'&&!value)draft.hairColor=0;
     if(key==='face'||key==='skin'||key==='hair'||key==='hairColor')zoom=true;
     else zoom=false;
     if(key==='style')yaw=Math.PI;
     sync();
   }
   function bindSelect(id,key){
     const input=get(id);
     if(!input)return;
     input.onchange=()=>update(key,input.value);
     const step=n=>{
       const count=input.options.length;
       input.selectedIndex=(input.selectedIndex+n+count)%count;
       input.onchange();
     };
     get(id+'-prev').onclick=()=>step(-1);
     get(id+'-next').onclick=()=>step(1);
   }
   bindSelect('appearance','style');
   for(const input of root.querySelectorAll('[data-slot]'))input.onchange=()=>{
     const slot=input.dataset.slot,next=accessories(draft).filter(id=>slotOf(id)!==slot);
     if(input.value)next.push(input.value);
     yaw=assets.yaw?.[input.value]??(slot==='back'?0:Math.PI);
     zoom=slot==='head';inspect=null;
     wardrobe(next,draft.hidden||[]);
   };
   for(const button of root.querySelectorAll('[data-hide]'))button.onclick=()=>{
     const slot=button.dataset.hide;
     const hidden=new Set(draft.hidden);
     if((before?original:draft).hidden?.includes(slot))hidden.delete(slot);else hidden.add(slot);
     if(inspect===slot){inspect=null;yaw=Math.PI}
     wardrobe(accessories(draft),[...hidden]);
   };
   for(const button of root.querySelectorAll('[data-inspect]'))button.onclick=()=>{
     const slot=button.dataset.inspect;
     inspect=inspect===slot?null:slot;zoom=false;walking=false;
     yaw=inspect==='back'||inspect==='stow'?0:Math.PI+(inspect==='main'?.43:inspect==='off'?-.43:0);
     sync();
   };
   for(const button of root.querySelectorAll('button[data-tab]'))button.onclick=()=>{
     tab=button.dataset.tab;inspect=null;
     zoom=tab==='hair';
     if(zoom||tab==='shape'||tab==='gear')yaw=Math.PI;
     root.querySelector('.hs-options').scrollTop=0;sync();
   };
   for(const button of root.querySelectorAll('[data-pick]'))button.onclick=()=>update(button.dataset.pick,Number(button.dataset.n));
   get('zoom').onclick=()=>{zoom=!inspect&&!zoom;inspect=null;sync()};
   get('walk').onclick=()=>{walking=!walking;if(walking){zoom=false;inspect=null}sync()};
   get('front').onclick=()=>{yaw=Math.PI;inspect=null;sync()};
   get('before').onclick=()=>{before=!before;sync()};
   get('reset').onclick=()=>{
     draft=api.describe('auto');yaw=Math.PI;inspect=null;zoom=walking=before=false;feedback.textContent='';sync();
   };
   get('apply').onclick=()=>{
     if(closed||!root.isConnected)return;
     if(before){draft=api.describe(original);before=false;sync();return}
     if(apply(api.value(draft))===false){
       feedback.textContent='Couldn’t save this look. Check phone storage and try again.';
       return;
     }
     exit();
   };
   get('left').onclick=()=>{yaw+=Math.PI/4;schedule()};
   get('right').onclick=()=>{yaw-=Math.PI/4;schedule()};
   canvas.onpointerdown=e=>{
     if(!e.isPrimary||e.button!==0)return;
     drag={id:e.pointerId,x:e.clientX,yaw};
     canvas.setPointerCapture(e.pointerId);
   };
   canvas.onpointermove=e=>{
     if(drag?.id!==e.pointerId)return;
     yaw=drag.yaw-(e.clientX-drag.x)*2*Math.PI/canvas.clientWidth;
     schedule();
   };
   canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{drag=null};
   // A single real map actor. Nothing ticks at rest or in the background.
   function schedule(){
     if(!frame&&!closed&&renderer&&!document.hidden)frame=requestAnimationFrame(draw);
   }
   function draw(now){
     frame=0;
     if(!root.isConnected){dispose();return}
     if(!renderer||document.hidden)return;
     const w=canvas.clientWidth,h=canvas.clientHeight;
     if(!w||!h)return;
     const ratio=Math.min(window.devicePixelRatio||1,2);
     const width=Math.round(w*ratio),height=Math.round(h*ratio);
     if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
     const pitch=zoom?.035:.12,s=Math.sin(pitch),t=Math.cos(pitch);
     const grip=inspect==='main'||inspect==='off';
     const factor=zoom?1.14:grip?.74:inspect?1:.53;
     const unit=Math.min(h*factor,w*(zoom?1.22:inspect?1.05:.87));
     const center=zoom?1.065:inspect?({head:1.1,feet:.28,neck:.91,waist:.61,hands:.55}[inspect]??.78):.39*h/(unit*t);
     const side=grip?(inspect==='main'?-1:1)*.18:0;
     try{
       gl.viewport(0,0,width,height);
       gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
       renderer.draw({target:[side,0,center],right:[1,0,0],up:[0,-s,t],dir:[0,t,s],scale:[2*unit/w,2*unit/h,.1]},
         [{position:[0,0,0],yaw,phase:walking?now*.007:0,stride:walking?.86:0,selected:false,
           model:preview}]);
     }catch{unavailable();return}
     if(walking)schedule();
   }
   function stop(){
     cancelAnimationFrame(frame);frame=0;
     renderer?.dispose();renderer=null;
   }
   function unavailable(){
     stop();
     stageEl.classList.add('hs-unavailable');
     get('fallback').hidden=false;
   }
   function start(){
     if(closed)return;
     try{
       gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true});
       if(!gl){unavailable();return}
       renderer=RoomHero.create(gl);
       gl.clearColor(0,0,0,0);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
       stageEl.classList.remove('hs-unavailable');
       get('fallback').hidden=true;
       schedule();
     }catch{unavailable()}
   }
   function visible(){
     if(document.hidden){cancelAnimationFrame(frame);frame=0}
     else schedule();
   }
   function dispose(){
     if(closed)return;
     closed=true;
     observer?.disconnect();resizer?.disconnect();
     document.removeEventListener('visibilitychange',visible);
     stop();gl?.getExtension('WEBGL_lose_context')?.loseContext();gl=null;
   }
   function exit(){if(!closed){dispose();back()}}
   canvas.addEventListener('webglcontextlost',e=>{if(!closed){e.preventDefault();unavailable()}});
   canvas.addEventListener('webglcontextrestored',start);
   document.addEventListener('visibilitychange',visible);
   resizer=new ResizeObserver(schedule);resizer.observe(canvas);
   observer=new MutationObserver(()=>{if(!root.isConnected)dispose()});
   observer.observe(root.closest('.ar-page').parentNode,{childList:true});
   sync();start();
 }
 return Object.freeze({resolve,valid,value,read,write,reserve,models,label,picker,observe,choices,describe,catalog,colors});
})();
if(typeof module!=='undefined')module.exports=HeroAppearance;
