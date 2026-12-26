// Presentation only. The creator owns equipped rows and the session reader
// owns the two live sheets, including temporary changes during combat.
const HeroEquipment=(()=>{
 'use strict';
 const assets=typeof HeroAssets==='undefined'?{}:HeroAssets;
 const types=assets.gear||{},cosmetics=assets.itemSlots||{};
 const names=new Map();
 // Existing sheets expose catalog names, with " × 2" for identical weapons.
 // Never use a partial match or guess what is equipped from a bag or action.
 for(const [id,row] of Object.entries(types)){
   if(row.label)names.set(row.label,names.has(row.label)?null:id);
 }
 function worn(rows){
   const slots=new Map();
   function put(id,slot){
     if(slot==='main'&&slots.has(slot))slot='off';
     if(!slots.has(slot))slots.set(slot,{id,slot});
   }
   if(!Array.isArray(rows))return [];
   for(const row of rows){
     const label=typeof row==='string'?row:null;
     const pair=label?.endsWith(' × 2');
     // Typed rows use identity only, even if a player names a custom item
     // after a known weapon. Two old starter kits predate the catalog IDs.
     const type=row?.type;
     const id=label?names.get(pair?label.slice(0,-4):label):
       type==='sword'?'longsword':type==='great'?'greatsword':type;
     if(typeof id!=='string'||!Object.hasOwn(types,id))continue;
     const {slot}=types[id];
     put(id,slot);
     if(pair&&slot==='main')put(id,slot);
   }
   return [...slots.values()];
 }
 const inventory=rows=>worn(rows?.filter(row=>row?.equipped));
 const party=view=>[worn(view?.sheet?.equipment),worn(view?.companion?.sheet?.equipment)];
 function compose(model,gear){
   if(!model||!gear?.length)return model;
   const base=typeof model==='string'?HeroAppearance.describe(model):model;
   const hidden=new Set(base.hidden),used=new Set(),visible=[];
   for(const {id,slot} of gear){
     if(!Object.hasOwn(types,id)||hidden.has(slot)||used.has(slot))continue;
     const home=types[id].slot;
     if(home!==slot&&!(home==='main'&&slot==='off')&&
        !(slot==='stow'&&(home==='main'||home==='off')))continue;
     used.add(slot);
     visible.push({id,slot});
   }
   if(!visible.length)return model;
   // Worn pieces take precedence. Hiding a slot restores its cosmetic
   // without destroying that choice or persisting inventory in preferences.
   const {item,items=item?[item]:[],...body}=base;
   return {...body,v:3,items:items.filter(id=>!used.has(cosmetics[id])),gear:visible};
 }
 return Object.freeze({inventory,party,compose});
})();
