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
   let aiming=null,variants=null,actionMode='actions',actionScroll=0;
   const groups=new Map(),generated=[];
   const forced=!!(v.pending||v.aiming||c.reaction||v.actor!==c.active||el('roll')?.firstChild||
     !c.end&&!c.moves.length&&!c.targets.length);
   // Field projections carry their own counts. The retained board path
   // must also match this revision, active seat and exact end-turn offer.
   const turn=v.turn;
   const budget=forced||v.rollPrompt||!c.end||!usable(c.end)?null:
     Object.hasOwn(c,'economy')?c.economy:
     turn&&turn.revision===v.revision&&turn.actor===v.actor&&turn.end===c.end?turn.economy:null;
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
       if(!alive()||!b.isConnected){globalThis.AppTrace?.mark(62,5,52);return}
       globalThis.AppTrace?.mark(62);run(b);
     };
     return b;
   }
   function select(id){
     if(!alive()||!drawer.hidden||!valid(id)){globalThis.AppTrace?.mark(81,5,34);return}
     if(aiming){
       const matches=aiming.targets.get(id);
       if(!matches){globalThis.AppTrace?.mark(81,5,34);return}
       if(aiming.option.pair&&!aiming.first){
         aiming.first=id;updateAim();return;
       }
       // A final selection has to name exactly one live, original offer.
       if(matches.length!==1)return;
       const {offer}=matches[0];
       if(!usable(offer.id)||offer.button.disabled)return;
       globalThis.AppTrace?.mark(81,1,60);
       aiming=null;
       press(offer.id);
       return;
     }
     picked=id;paint();globalThis.AppTrace?.shown(81);
   }
   function updateAim(){
     const {option,first,healing}=aiming,targets=new Map();
     for(const row of option.rows){
       if(!!row.heal!==healing||first&&row.unit!==first)continue;
       const id=first?row.second:row.unit;
       if(!targets.has(id))targets.set(id,[]);
       targets.get(id).push(row);
     }
     aiming.targets=targets;paint();globalThis.AppTrace?.shown(62);
   }
   function aim(group,option){
     if(!alive())return;
     if(option.instant){
       const {offer}=option.rows[0];
       if(usable(offer.id)&&!offer.button.disabled)press(offer.id);
       return;
     }
     closePanel();
     aiming={group,option,first:null,healing:option.rows.every(r=>r.heal)};
     updateAim();
   }
   function markOffers(b,rows){
     const ids=rows.map(r=>r.offer.command).filter(Boolean);
     if(ids.length)b.dataset.worldOffers=JSON.stringify(ids);
   }
   function chooseGroup(group,from){
     if(!alive()||!from.isConnected)return;
     if(drawer.dataset.mode!=='variants'&&!drawer.hidden){
       actionMode=drawer.dataset.mode;actionScroll=list.scrollTop;
     }
     if(group.options.length===1)return aim(group,group.options[0]);
     open(from,'variants');
     variants=group;
     title.textContent=group.name;
     for(const option of group.options){
       const label=option.label.startsWith(group.name+' · ')?option.label.slice(group.name.length+3):option.label;
       const b=node(specific,'button','ar-wide ar-line',label);
       markOffers(b,option.rows);
       b.type='button';b.onclick=()=>{if(b.isConnected&&variants===group)aim(group,option)};
     }
     const back=node(specific,'button','ar-wide ar-line','Back to actions');
     back.type='button';back.onclick=dismiss;
   }
   function describe(offer,unit,second){
     const parts=offer.label.split(' · '),u=units.get(unit);
     const matches=(t,name)=>t.name===name||t.id==='guardian'&&name==='Armor';
     const pair=/^(?:The )?Old One-Two$|^Flurry of Blows$/.test(parts[0]);
     let index=parts.findIndex((x,i)=>i>0&&matches(u,x));
     if(pair){
       // Current ordered attacks carry two witnessed IDs. Older clients
       // have the same opaque offer but quote a repeat or an exact name.
       // Never combine two independent single attacks into a legal pair.
       const repeated=parts.findIndex((x,i)=>i>0&&/ × *2$/.test(x)&&matches(u,x.replace(/ × *2$/,'')));
       const split=parts.findIndex((x,i)=>i>0&&x.startsWith(u.name+' then '));
       if(repeated>=0){
         if(second!==undefined&&second!==unit)return;
         second=unit;index=repeated;
       }else if(split>=0){
         const label=parts[split].slice(u.name.length+6);
         if(second===undefined){
           const found=c.units.filter(t=>valid(t.id)&&t.side===u.side&&matches(t,label));
           if(found.length!==1)return;
           second=found[0].id;
         }
         if(!valid(second)||!matches(units.get(second),label))return;
         index=split;
       }
       if(!valid(second)||units.get(second).side!==u.side)return;
     }else if(second!==undefined)return;
     if(index>=0)parts.splice(index,1);
     else if(parts[0]==='Wake '+u.name)parts[0]='Wake';
     else if(parts[0].startsWith('Help ')&&parts[0].endsWith(' attack '+u.name))
       parts[0]=parts[0].slice(0,-u.name.length-1);
     // Retain all unrecognized qualifications, especially risk and cost.
     const full=parts.join(' · ');
     let heal=0;
     const room=/^Recover up to (\d+) HP$/.exec(parts.at(-2));
     const board=/^Bonus action to recover up to (\d+) HP$/.exec(parts.at(-1));
     if(room&&parts.at(-1)==='Bonus action'){heal=Number(room[1]);parts.splice(-2)}
     else if(board){heal=Number(board[1]);parts.pop()}
     const count=parts[0]==='Inert'||parts[0]==='Attack'&&index>1?2:1;
     return {name:parts.slice(0,count).join(' · '),label:parts.join(' · '),full,pair,offer,unit,second,heal};
   }
   function prepare(){
     if(forced)return;
     // Labels organize navigation. A decision, target, resource cost and
     // spending authority always stay with the original revision's button.
     for(const {id,unit,second} of c.targets){
       const offer=offers.get(id);
       if(!valid(unit)||!usable(id)||offer.button.disabled||offer.button.closest('.cp-walk'))continue;
       const row=describe(offer,unit,second);
       if(!row)continue;
       const {name,label,pair,heal}=row;
       if(!groups.has(name))groups.set(name,{name,options:[],first:offer.button});
       const group=groups.get(name);
       const key=JSON.stringify([unit,row.second,!!heal]);
       let option=group.options.find(o=>o.label===label&&o.pair===pair&&!o.keys.has(key)&&
         (!heal||!o.heal||o.heal===heal));
       if(!option){
         option={label,pair,keys:new Set(),rows:[]};
         group.options.push(option);
       }
       option.keys.add(key);option.rows.push(row);
       if(heal)option.heal=heal;
       offer.button.classList.add('ch-original');
     }
     // A self-only action may also have two prices. Keep one heading
     // while preserving the reader's distinct, opaque choices.
     if(budget?.v===1&&budget.granted>0){
       for(const name of ['Dash','Disengage']){
         if(groups.has(name))continue;
         const eligible=[...offers.values()].filter(o=>o.verb==='tactic'&&usable(o.id)&&
           !o.button.disabled&&!o.button.closest('.cp-walk')&&o.label.startsWith(name+' · '));
         const prices=['Action','Haste action'].map(cost=>eligible.filter(o=>o.label.split(' · ')[1]===cost));
         if(!prices.every(rows=>rows.length===1))continue;
         const options=prices.map(([offer])=>{
           offer.button.classList.add('ch-original');
           return {instant:true,label:offer.label,rows:[{offer}]};
         });
         groups.set(name,{name,options,first:prices[0][0].button});
       }
     }
     for(const group of groups.values()){
       for(const option of group.options){
         // Never default to a paid option disguised as the ordinary action.
         if(!option.rows.some(r=>!r.heal)){
           option.label=option.rows[0].full;option.heal=0;
         }
       }
       const b=document.createElement('button');
       b.type='button';b.className='ar-wide ar-line ch-pick';
       markOffers(b,group.options.flatMap(o=>o.rows));
       b.textContent=group.options.length===1?group.options[0].label:group.name+' · Choose option ›';
       b.onclick=()=>chooseGroup(group,b);
       group.button=b;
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
     variants=null;
     opener=from;drawer.dataset.mode=mode;
     specific.hidden=mode!=='variants';content.hidden=!specific.hidden;
     specific.replaceChildren();
     title.textContent=mode==='result'?'Roll result':mode==='decision'?
       (c.reaction?'Reaction':v.aiming?'Choose targets':'Your decision'):mode==='actions'?'Choose action':'All actions';
     hud.inert=true;drawer.hidden=shade.hidden=false;
     list.scrollTop=0;
     closeButton.focus({preventScroll:true});
   }
   function closePanel(){
     variants=null;
     if(drawer.hidden){if(!aiming)return false;aiming=null;paint();return true}
     drawer.hidden=shade.hidden=true;hud.inert=false;
     if(opener?.isConnected)opener.focus({preventScroll:true});
     else sheet.querySelector('button')?.focus({preventScroll:true});
     return true;
   }
   function dismiss(){
     if(!alive())return false;
     if(aiming?.first){aiming.first=null;updateAim();return true}
     const group=aiming?.group;
     if(!variants&&!group)return closePanel();
     aiming=null;paint();
     if(group?.options.length>1)chooseGroup(group,group.button);
     else{
       open(sheet.querySelector(actionMode==='actions'?'.ch-main':'.ch-more'),actionMode);
       list.scrollTop=actionScroll;
     }
     return true;
   }
   const closeButton=button(top,'close','close','',closePanel,'Close panel');
   shade.onclick=closePanel;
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
     // Only the current reader can quote remaining turn resources.
     // The player can never grant or locally spend one of these indicators.
     if(!forced&&budget?.v===1&&[budget.action,budget.bonus].every(n=>n===0||n===1)&&
       [budget.attacks,budget.granted].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=99)){
       const tally=node(sheet,'div','ch-economy');
       tally.setAttribute('role','status');
       tally.setAttribute('aria-label','Remaining this turn');
       for(const [key,title,long] of [['action','Action'],['bonus','Bonus','Bonus action'],
         ['attacks','Extra attack'],['granted','Granted','Granted action']]){
         const n=budget[key];
         const item=node(tally,'span','ch-resource'+(n?'':' ch-spent'),title);
         node(item,'b','',String(n));
         item.setAttribute('aria-label',(long||title)+' remaining · '+n);
       }
     }
     const unit=units.get(picked),row=node(sheet,'div','ch-target'+(unit?.side==='enemy'?' ch-enemy':''));
     row.setAttribute('aria-live','polite');
     row.innerHTML=icon('target');
     if(aiming){
       const {option,first,targets,healing}=aiming;
       const prompt=option.pair?'Strike '+(first?'2':'1')+' of 2':
         /^(Energy Burst|Solar Flare)\b/.test(option.label)?'Tap center':'Tap target';
       const name=node(row,'div','ch-prompt');
       node(name,'strong','',prompt);
       if(first)node(name,'span','ch-first','First · '+units.get(first).name);
       node(sheet,'div','ch-quote',option.label);
       if(option.heal){
         const toggle=button(sheet,'heal','heart','Recover up to '+option.heal+' HP · Bonus action',()=>{
           aiming.healing=!healing;aiming.first=null;updateAim();
         });
         toggle.setAttribute('aria-pressed',String(healing));
       }
       const bar=node(sheet,'div','ch-aim'),choices=node(bar,'div','ch-recipients');
       for(const [id,rows] of targets){
         const u=units.get(id),short=u.number&&targets.size>1;
         const b=node(choices,'button','ch-recipient',short?'#'+u.number:u.name);
         if(short)b.setAttribute('aria-label',u.name);
         if(option.pair&&!first)markOffers(b,rows);
         else if(rows[0].offer.command)b.dataset.command=rows[0].offer.command;
         b.type='button';b.title=option.pair&&!first?u.name:rows[0].offer.label;
         b.onclick=()=>{if(b.isConnected)select(id)};
       }
       if(first)button(bar,'undo','step','Undo',dismiss,'Undo first strike');
       button(bar,'cancel','close','',closePanel,'Cancel targeting');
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
     const mode=['target','variants'].includes(restore?.mode)?(forced?'decision':'actions'):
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
       blocked:()=>!drawer.hidden||!alive(),refresh(){},suspend:closePanel,
       restorePowers(i){open(null);focusOffer(el('action-'+i))}};
   }catch(error){dispose();throw error}
 }
 return {mount};
})();
