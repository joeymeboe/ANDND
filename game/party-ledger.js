// Character choices are inert data. No actor balances, campaign saves or private
// documents are read when the player explicitly saves or loads a build draft.
const PartyLedger=(()=>{
 'use strict';
 const key='andnd.player.build.bell.1';
 const check=(condition,text='That build is unavailable in this campaign.')=>{if(!condition)throw Error(text)};
 function campaign(spec){
   Area.keys(spec,'id revision level classes capacity packs');
   const {id,revision,level,classes,capacity,packs}=spec;
   check(Area.id(id)&&Area.integer(revision)&&[1,5].includes(level)&&[1,2].includes(capacity));
   check(Array.isArray(classes)&&classes.length&&new Set(classes).size===classes.length);
   for(const cls of classes){
     check(['fighter','wizard','pugilist'].includes(cls));
     if(level===1)check(cls==='wizard'||cls==='fighter');
     Characters.options(cls);
   }
   check(Array.isArray(packs)&&(level===5||!packs.length));
   const seen=new Set();
   for(const p of packs){
     Area.keys(p,'id revision digest');
     check(Area.id(p.id)&&Area.integer(p.revision)&&typeof p.digest==='string'&&/^[a-f0-9]{64}$/.test(p.digest)&&!seen.has(p.id));
     seen.add(p.id);
   }
   if(classes.includes('pugilist'))check(seen.has('pugilist'),'This class requires its reviewed pack.');
   return Area.freeze(Area.copy(spec));
 }
 function pin(pack){
   PlayerContent.validate(pack);
   return {id:pack.id,revision:pack.revision,digest:Area.hash(Area.canonical(pack))};
 }
 // Restrict a build to its campaign's enabled revision. Recreate it from
 // choices only, stripping transient values before it can become a new actor.
 function actor(spec,draft,pack=null,id='hero'){
   const cfg=campaign(spec);
   check(id==='hero'||(id==='ally'&&cfg.capacity>1));
   check(cfg.classes.includes(draft.cls));
   if(cfg.level===1){
     Area.keys(draft,'cls');
     check(!pack);
     return Characters.intro(draft.cls,id);
   }
   Area.keys(draft,'cls name origin background scores skills kit prepared','custom');
   if(pack){
     const v=pin(pack);
     check(cfg.packs.some(p=>p.id===v.id&&p.revision===v.revision&&p.digest===v.digest));
   }
   if(draft.custom){
     check(pack);
     PlayerContent.validate(draft.custom,draft.cls);
     const picks=Object.fromEntries(draft.custom.options.map(o=>[o.kind,o.id]));
     const selected=PlayerContent.select(pack,draft.cls,picks);
     check(selected&&Area.canonical(selected)===Area.canonical(draft.custom));
   }
   return Characters.create(draft,id);
 }
 function decode(raw){
   const frame=Area.parse(raw,155648,14);
   Area.keys(frame,'body digest');
   check(Area.hash(Area.canonical(frame.body))===frame.digest,'The saved build has changed.');
   const {config,draft,pack}=frame.body;
   Area.keys(frame.body,'config draft pack');
   check(config.id==='bell'&&config.revision===1&&config.level===5&&config.capacity===2);
   actor(config,draft,pack);
   return {draft,pack};
 }
 function loadDraft(storage=localStorage){
   const raw=storage.getItem(key);
   return raw===null?null:decode(raw);
 }
 /* outside-client */
 function saveDraft(draft,pack,replace=false,storage=localStorage){
   const config={id:'bell',revision:1,level:5,classes:[draft.cls],capacity:2,packs:pack?[pin(pack)]:[]};
   const body={config,draft,pack:pack??null};
   const raw=JSON.stringify({body,digest:Area.hash(Area.canonical(body))});
   decode(raw);
   const current=storage.getItem(key);
   if(current===raw)return;
   check(current===null||replace,'A build is already saved on this device.');
   storage.setItem(key,raw);
   check(storage.getItem(key)===raw,'Unable to confirm the saved build.');
 }
 function draftControls(){
   let saved=false,canRead=false;
   try{
     saved=localStorage.getItem(key)!==null;
     canRead=!!loadDraft();
   }catch{}
   return '<div class="sheetActions">'+button('saveBuildDraft',saved?'Replace draft':'Save draft','sub')+
      (canRead?button('loadBuildDraft','Load draft','sub'):'')+'</div>'+
      (saved&&!canRead?'<p>The local draft is unreadable. Your quest is separate.</p>':'')+
      '<p role="status" id="buildDraftNote" hidden></p>';
 }
 // Campaign adapters consume this pure, revision-bound equipment state. The
 // owning writer commits the returned state and action effect together.
 function gear(defs,state){
   Area.keys(state,'revision items');
   check(Area.integer(state.revision,0)&&Array.isArray(state.items)&&state.items.length<=256,'Invalid equipment state.');
   const seen=new Set(),occupied=new Set(),bindings=new Map();
   for(const item of state.items){
     Area.keys(item,'id type owner worn bound charges');
     check(Area.id(item.id)&&!seen.has(item.id)&&Area.id(item.type)&&Object.hasOwn(defs,item.type),'Unknown or duplicate item.');
     seen.add(item.id);
     const rule=defs[item.type];
     Area.keys(rule,'slots bind charges','renewal effect classes');
     check(Array.isArray(rule.slots)&&rule.slots.every(Area.id)&&new Set(rule.slots).size===rule.slots.length);
     check(typeof rule.bind==='boolean'&&Area.integer(rule.charges,0,9999));
     check(!rule.renewal||['shortRest','longRest','dawn'].includes(rule.renewal));
     check(!rule.effect||Area.id(rule.effect));
     check(!rule.classes||Array.isArray(rule.classes)&&rule.classes.every(Area.id));
     check(typeof item.owner==='string'&&/^[a-zA-Z][\w-]{0,63}$/.test(item.owner)&&
       typeof item.worn==='boolean'&&typeof item.bound==='boolean'&&(!item.bound||rule.bind)&&
       Area.integer(item.charges,0,rule.charges),'Invalid item owner or resources.');
     if(item.worn){
       check(rule.slots.length>0,'This item cannot be equipped.');
       for(const slot of rule.slots){
         const k=item.owner+'/'+slot;
         check(!occupied.has(k),'Equipment slot already occupied.');occupied.add(k);
       }
     }
     if(item.bound){
       const n=(bindings.get(item.owner)??0)+1;check(n<=3,'At most three attuned items.');
       bindings.set(item.owner,n);
     }
   }
   return Area.freeze(Area.copy(state));
 }
 function gearStep(defs,previous,owner,cmd){
   Area.keys(cmd,'revision kind','id');
   const state=Area.copy(gear(defs,previous));
   check(cmd.revision===state.revision&&owner.hp>0&&!owner.dead,'That item decision is unavailable.');
   let costSeconds=0,effect=null;
   if(['shortRest','longRest','dawn'].includes(cmd.kind)){
     check(cmd.id===undefined);
     for(const i of state.items){
       const d=defs[i.type];
       if(i.owner===owner.id&&d.renewal===cmd.kind)i.charges=d.charges;
     }
   }else{
     const item=state.items.find(i=>i.id===cmd.id&&i.owner===owner.id);
     check(item,'Choose an owned item.');
     const d=defs[item.type];
     if(!['unbind','remove'].includes(cmd.kind))check(!d.classes||d.classes.includes(owner.cls),'That class cannot use this item.');
     switch(cmd.kind){
       case 'wear':check(!item.worn);item.worn=true;break;
       case 'remove':check(item.worn);item.worn=false;break;
       case 'bind':case 'unbind':
         check(d.bind&&item.bound!==(cmd.kind==='bind'));
         item.bound=!item.bound;costSeconds=3600;break;
       case 'use':
         check(d.effect&&(!d.slots.length||item.worn)&&(!d.bind||item.bound)&&item.charges>0,'This item has no available use.');
         item.charges--;
         effect={source:item.id,owner:owner.id,id:d.effect};
         break;
       default:throw Error('Unsupported item action.');
     }
   }
   state.revision++;
   return {state:gear(defs,state),costSeconds,effect};
 }
 function worn(actor){
   Characters.validate(actor);
   const slots={mail:['armor'],leather:['armor'],sword:['hand'],great:['hand','offhand'],shield:['offhand'],
     cloak:['shoulders'],wand:['hand'],focus:['hand'],custom:['custom']};
   const defs={},items=[];
   for(const i of actor.inventory){
     const bind=['cloak','wand'].includes(i.type);
     defs[i.type]={slots:slots[i.type]??[],bind,charges:0};
     items.push({id:i.id,type:i.type,owner:actor.id,worn:i.equipped,bound:bind,charges:0});
   }
   return gear(defs,{revision:0,items}).items;
 }
 // An authorized encounter supplies only the accounts currently in reach.
 // Prices and capacity come from those accounts, never from the player intent.
 function transfer(defs,previous,accounts,cmd){
   Area.keys(cmd,'revision id from to');
   const state=Area.copy(gear(defs,previous));
   check(state.revision===cmd.revision&&cmd.from!==cmd.to);
   check([cmd.from,cmd.to].every(k=>typeof k==='string'&&Object.hasOwn(accounts,k)&&
     /^[a-zA-Z][\w-]{0,63}$/.test(k)&&!Object.hasOwn(Object.prototype,k)),'Owner out of reach.');
   const owners=Area.copy(accounts),from=owners[cmd.from],to=owners[cmd.to];
   for(const owner of [from,to]){
     Area.keys(owner,'kind copper capacity','buy sell');
     check(['actor','container','ground','merchant'].includes(owner.kind)&&
       Area.integer(owner.copper,0)&&Area.integer(owner.capacity,0,256));
   }
   check(from.kind==='actor'||to.kind==='actor');
   const item=state.items.find(i=>i.id===cmd.id&&i.owner===cmd.from);
   check(item&&!item.worn&&!item.bound,'Remove and release this item before transfer.');
   check(state.items.filter(i=>i.owner===cmd.to).length<to.capacity,'No room.');
   let price=0;
   if(from.kind==='merchant'||to.kind==='merchant'){
     const table=from.kind==='merchant'?from.sell:to.buy;
     check(table&&Object.hasOwn(table,item.type)&&Area.integer(table[item.type],1),'No offer for this item.');
     price=table[item.type];
     check(to.copper>=price&&Area.integer(from.copper+price,0),'Insufficient funds or purse overflow.');
     to.copper-=price;from.copper+=price;
   }
   item.owner=cmd.to;state.revision++;
   return {state:gear(defs,state),accounts:Area.freeze(owners),receipt:{...cmd,price}};
 }
 // An authored recovery service supplies its own reviewed rule and time
 // limit. No such service is present in Bell Lane. A refused recovery never
 // spends charges and cannot open a second copy of the fallen character.
 function recover(defs,state,helper,fallen,rule,cmd){
   Area.keys(rule,'effect restoreHP validThrough');
   Area.keys(cmd,'id revision now willing');
   check(Area.id(rule.effect)&&cmd.willing===true&&fallen.dead===true&&fallen.hp===0&&
     fallen.id!==helper.id&&Area.integer(rule.restoreHP,1,Characters.profile(fallen).maxHp)&&
     Area.integer(cmd.now,0)&&Area.integer(rule.validThrough,0)&&cmd.now<=rule.validThrough,'Recovery is unavailable.');
   const result=gearStep(defs,state,helper,{kind:'use',id:cmd.id,revision:cmd.revision});
   check(result.effect?.id===rule.effect,'That item cannot restore this character.');
   const recipient=Characters.validate({...Area.copy(fallen),dead:false,hp:rule.restoreHP});
   return {...result,recipient};
 }
 /* end-outside-client */
 return {key,loadDraft/* outside-client */,campaign,pin,actor,saveDraft,draftControls,gear,gearStep,worn,transfer,recover/* end-outside-client */};
})();
