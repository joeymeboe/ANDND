// One presentation per accepted combat view. The session's original controls
// still own the offer IDs, pending choices, payment, roll and cancellation.
const CombatHUD=(()=>{
 'use strict';
 const paths={
   heart:'M12 21 3 12C-2 4 8-1 12 6 16-1 26 4 21 12Z',
   step:'M11 3h8l-2 8 3 4v4L3 21v-4l6-4 2-10M10 8h5M10 11h4',
   attack:'M4 20 19 5M4 13l7 7M9 12l9-9 3-.5-.5 3-9 9M3 19l2 2',
   shield:'M12 2 3 5v6q0 6 9 11 9-5 9-11V5Z',
   more:'M4 12h.1M12 12h.1M20 12h.1',
   end:'M3 5v14l9-7ZM12 5v14l9-7Z'
 };
 const icon=k=>Object.hasOwn(paths,k)?
  '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="'+
  (k==='more'?4:2)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>':ObjectHUD.svg(k,1.9);
 function node(parent,tag,cls,text){
   const n=document.createElement(tag);n.className=cls;
   if(text)n.textContent=text;
   parent.append(n);return n;
 }
 function mount({v,play,photos,models,el,restore,live,leave,camera}){
   const c=v.combat,units=new Map(c.units.map(u=>[u.id,u])),actor=units.get(v.actor);
   const box=el('room').closest('.ar-inner'),page=box.parentElement;
   const source=Array.from(box.children).filter(n=>n!==el('room'));
   const offers=new Map(v.actions.map((a,i)=>[a.id,{...a,button:el('action-'+i)}]));
   const usable=id=>offers.get(id)?.button&&!offers.get(id).button.hidden;
   const valid=id=>units.has(id)&&!units.get(id).anonymous&&(units.get(id).offMap||!c.positioned||units.get(id).side==='party'||!!units.get(id).point);
   const choices=id=>c.targets.filter(t=>t.unit===id&&usable(t.id)).map(t=>offers.get(t.id));
   let aiming=null;
   const groups=new Map(),generated=[];
   const forced=!!(v.pending||v.aiming||c.reaction||v.actor!==c.active||el('roll')?.firstChild||
     !c.end&&!c.moves.length&&!c.targets.length);
   let picked=restore&&valid(restore.id)?restore.id:undefined,tracker,room,history,dead=false,opener,magicTimer;
   const hud=node(box,'section','ch-hud'),head=node(hud,'div','ch-head');
   const field=node(hud,'div','ch-field');
   const tools=node(field,'div','ch-tools'),sheet=node(hud,'div','ch-sheet');
   const logHost=node(hud,'div','ch-feedback'),corner=node(hud,'div','oh-hud');
   const bottom=node(corner,'div','oh-bottom');
   const book=button(bottom,'book','journal','',()=>history?.open(),'Game Log');
   book.classList.add('oh-round');book.dataset.oh='book';
   const shade=node(box,'div','ch-shade'),drawer=node(box,'section','ch-drawer');
   drawer.setAttribute('role','dialog');drawer.setAttribute('aria-modal','true');
   const top=node(drawer,'div','ch-bar'),title=node(top,'h2','ch-title');
   title.id='ch-title';drawer.setAttribute('aria-labelledby',title.id);
   const list=node(drawer,'div','ch-list');
   const content=node(list,'div','ch-options'),specific=node(list,'div','ch-specific');
   const alive=()=>!dead&&hud.isConnected&&live();
   function press(id){
     if(alive()&&usable(id)&&box.contains(offers.get(id).button))offers.get(id).button.click();
   }
   function button(parent,cls,glyph,caption,run,label){
     const b=node(parent,'button','ch-'+cls);
     b.type='button';b.innerHTML=icon(glyph);
     if(caption)node(b,'span','',caption);
     if(label)b.setAttribute('aria-label',label);
     b.onclick=()=>{
       if(!alive()){globalThis.AppTrace?.mark(62,5,52);return}
       globalThis.AppTrace?.mark(62);run(b);
     };
     return b;
   }
   function select(id){
     if(!alive()||!drawer.hidden||!valid(id)){globalThis.AppTrace?.mark(81,5,34);return}
     if(aiming){
       const offer=aiming.targets.get(id);
       if(!offer){globalThis.AppTrace?.mark(81,5,34);return}
       globalThis.AppTrace?.mark(81,1,60);
       aiming=null;
       press(offer.id);
       return;
     }
     picked=id;paint();globalThis.AppTrace?.shown(81);
   }
   function aim(option){
     if(!alive())return;
     dismiss();aiming=option;paint();globalThis.AppTrace?.shown(62);
   }
   function markOptions(button,options){
     const ids=options.flatMap(o=>Array.from(o.targets.values(),r=>r.command)).filter(Boolean);
     if(ids.length)button.dataset.worldOffers=JSON.stringify(ids);
   }
   function chooseGroup(group,from){
     if(!alive())return;
     if(group.options.length===1)return aim(group.options[0]);
     open(from,'variants');
     title.textContent=group.name;
     specific.replaceChildren();
     for(const option of group.options){
       const b=node(specific,'button','ar-wide ar-line',option.label);
       markOptions(b,[option]);
       b.type='button';b.onclick=()=>aim(option);
     }
     const back=node(specific,'button','ar-wide ar-line','Back to actions');
     back.type='button';back.onclick=()=>open(from);
   }
   function prepare(){
     if(forced)return;
     // Labels are display text only. Unit association and spending always
     // come from this revision's projection and its original button.
     for(const {id,unit} of c.targets){
       const offer=offers.get(id);
       if(!valid(unit)||!usable(id)||offer.button.disabled||offer.button.closest('.cp-walk'))continue;
       const parts=offer.label.split(' · '),u=units.get(unit);
       const index=parts.findIndex((x,i)=>i>0&&(x===u.name||unit==='guardian'&&x==='Armor'));
       // Some spells embed the target in a longer warning. Preserve that
       // wording rather than removing a name from an ambiguous sentence.
       if(index>=0)parts.splice(index,1);
       const label=parts.join(' · '),name=parts.slice(0,parts[0]==='Attack'&&index!==1?2:1).join(' · ');
       if(!groups.has(name))groups.set(name,{name,options:[],first:offer.button});
       const group=groups.get(name);
       let option=group.options.find(o=>o.label===label&&!o.targets.has(unit));
       if(!option){
         option={name,label,targets:new Map()};
         group.options.push(option);
       }
       option.targets.set(unit,offer);
       offer.button.classList.add('ch-original');
     }
     for(const group of groups.values()){
       const b=document.createElement('button');
       b.type='button';b.className='ar-wide ar-line ch-pick';
       markOptions(b,group.options);
       b.textContent=group.options.length===1?group.options[0].label:group.name+' · Choose option ›';
       b.onclick=()=>chooseGroup(group,b);
       group.first.before(b);generated.push(b);
     }
     if(c.unavailable?.length){
       const details=node(content.querySelector('.ar-rule')||content,'details','cp-moves ch-blocked');
       generated.push(details);
       node(details,'summary','','Unavailable this turn · '+c.unavailable.length);
       for(const {name,reason} of c.unavailable)node(details,'p','',name+' · '+reason);
     }
   }
   function open(from,mode='all'){
     if(!alive())return;
     opener=from;drawer.dataset.mode=mode;
     specific.hidden=mode!=='target'&&mode!=='variants';content.hidden=!specific.hidden;
     if(!specific.hidden){
       specific.replaceChildren();
       for(const a of choices(picked)){
         const b=node(specific,'button','ar-wide ar-line',a.label);
         b.type='button';b.onclick=()=>press(a.id);
       }
     }
     title.textContent=mode==='target'?units.get(picked).name:mode==='result'?'Roll result':mode==='decision'?
       (c.reaction?'Reaction':v.aiming?'Choose targets':'Your decision'):mode==='actions'?'Choose action':'All actions';
     hud.inert=true;drawer.hidden=shade.hidden=false;
     list.scrollTop=0;
     closeButton.focus({preventScroll:true});
   }
   function dismiss(){
     if(drawer.hidden){if(!aiming)return false;aiming=null;paint();return true}
     drawer.hidden=shade.hidden=true;hud.inert=false;
     if(opener?.isConnected)opener.focus({preventScroll:true});
     else sheet.querySelector('button')?.focus({preventScroll:true});
     return true;
   }
   const closeButton=button(top,'close','close','',dismiss,'Close panel');
   shade.onclick=dismiss;
   drawer.hidden=shade.hidden=true;
   // Refreshes use the same view identity. A new decision never inherits
   // a target, scroll position or command from an older revision.
   function remember(){
     leave({id:picked,mode:drawer.hidden?null:drawer.dataset.mode,scroll:list.scrollTop});
   }
   function dispose(){
     if(dead)return;
     dead=true;clearTimeout(magicTimer);history?.dispose();
     tracker?.dispose();
     for(const b of generated)b.remove();
     for(const a of offers.values())a.button?.classList.remove('ch-original');
     page.classList.remove('ch-play','oh-play');
     hud.remove();shade.remove();drawer.remove();
     box.append(...source);
   }
   function paint(){
     tracker.highlight(aiming?undefined:picked);
     for(const card of head.querySelectorAll('[data-unit]'))
       card.classList.toggle('ch-legal',!!aiming?.targets.has(card.dataset.unit));
     room?.redraw?.();
     sheet.replaceChildren();
     const line=node(sheet,'div','ch-stats');
     const whose=actor.name+(c.reaction?' · Reaction':v.actor!==c.active?' · Decision':'’s turn');
     node(line,'strong','ch-whose',whose).title=whose;
     for(const [k,num,suffix] of [['heart',actor.hp,' HP'],['step',actor.move,' ft']]){
       if(!Number.isFinite(num))continue;
       const stat=node(line,'span','ch-stat');
       stat.innerHTML=icon(k);stat.append(num+suffix);
     }
     const unit=units.get(picked),row=node(sheet,'div','ch-target'+(unit?.side==='enemy'?' ch-enemy':''));
     row.setAttribute('aria-live','polite');
     row.innerHTML=icon('target');
     if(aiming){
       node(row,'span','ch-name',aiming.name+' · Choose target');
       const targets=node(sheet,'div','ch-aim');
       for(const [id,offer] of aiming.targets){
         const b=node(targets,'button','ch-recipient',units.get(id).name);
         if(offer.command)b.dataset.command=offer.command;
         b.type='button';b.title=offer.label;b.onclick=()=>select(id);
       }
       button(targets,'cancel','close','Cancel',dismiss);
       return;
     }
     const label=unit?.name||'Choose an action, then a target';
     const name=node(row,'span','ch-name',label);
     name.title=label;
     if(unit?.unavailable)node(name,'small','ch-reason',unit.unavailable);
     if(unit)button(row,'clear','close','',()=>{picked=undefined;paint()},'Clear selection');
     const caption=forced?(c.reaction?'Choose reaction':'Review decision'):'Choose action';
     button(sheet,'main','list',caption,b=>open(b,forced?'decision':'actions'));
     const row2=node(sheet,'div','ch-row');
     const dodge=v.actions.find(a=>a.verb==='tactic'&&a.label==='Dodge · Action'&&usable(a.id));
     if(!forced&&dodge)button(row2,'dodge','shield','Dodge',()=>press(dodge.id),dodge.label);
     button(row2,'more','more','More',b=>open(b),'More actions and settings');
     if(!forced&&usable(c.end)){
       const end=offers.get(c.end);
       if(/^End turn$/i.test(end.label))button(row2,'end','end','End turn',()=>press(c.end));
       else button(row2,'end','end','End turn…',b=>{open(b);focusOffer(end.button)});
     }
   }
   function focusOffer(b){
     if(!b)return;
     const group=b.closest('details');if(group)group.open=true;
     b.focus({preventScroll:true});b.scrollIntoView({block:'center'});
   }
   try{
     page.classList.add('ch-play','oh-play');
     content.append(...source);
     prepare();
     tracker=CombatTracker.mount(head,{v,play,select,photos,models});
     history=GameLog.mount({play,v,button:book,host:logHost});
     function cameraChanged(mode,announce){ObjectHUD.setCamera(tools.querySelector('.ch-center'),mode,announce)}
     function connect(active){
       room=active;
       if(!room.tools||room.tools.hidden)return;
       const cameraTool=(cls,icon,command,label)=>button(tools,cls,icon,'',()=>room.tools.querySelector(command)?.click(),label);
       const center=button(tools,'center','target','',()=>room.cycleCamera());
       center.dataset.oh='camera';
       cameraChanged(room.cameraMode);
       const grid=button(tools,'grid','top-down','',()=>{
         room.setTopDown(!room.topDown());
         ObjectHUD.setView(tools,room.topDown());
       });
       grid.dataset.oh='view';
       ObjectHUD.setView(tools,room.topDown());
       if(!room.tools.querySelector('.rv-levels')?.hidden)
         cameraTool('levels','angled','.rv-levels','Show all explored floors');
     }
     // Preserve the opener across subpages, while original delegated controls
     // handle all commands, including compare, ability pages and area aiming.
     content.addEventListener('click',e=>{if(e.target.closest('button[data-area]'))remember()},true);
     paint();
     const mode=restore?.mode==='target'&&(forced||!choices(picked).length)?(forced?'decision':null):
       restore?restore.mode:forced?'decision':el('dice')?.firstChild?'result':null;
     const magic=content.querySelector('.magic-strip');
     if(magic&&!mode){
       field.append(magic);
       magicTimer=setTimeout(()=>content.prepend(magic),4200);
     }
     if(mode){
       open(null,mode);
       if(restore)list.scrollTop=restore.scroll;
     }
     function move(id){
       if(!aiming&&!forced&&drawer.hidden&&usable(id)&&c.moves.some(m=>m.id===id)){
         globalThis.AppTrace?.mark(62,1,60);room.resumeCamera();press(id);
       }else globalThis.AppTrace?.mark(62,5,22);
     }
     return {combat:true,dispose,dismiss,connect,select,move,cameraChanged,get selected(){return aiming?new Set(aiming.targets.keys()):picked},
       blocked:()=>!drawer.hidden||!alive(),refresh(){},suspend:dismiss,
       restorePowers(i){open(null);focusOffer(el('action-'+i))}};
   }catch(error){dispose();throw error}
 }
 return {mount};
})();
