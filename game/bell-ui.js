const Bell=(()=>{
 'use strict';
 let frame=null, failure=null, nextWalk=0, storage;
 // WebView can delay flushing localStorage past a force-stop. On Android
 // replace only the campaign slots with synchronous, app-private files.
 function questStorage(){
   const disk=globalThis.BellDisk;
   if(!disk)return localStorage;
   const previous=['',''];
   const slot=key=>{
     if(key===BellSave.key+'.0')return 0;
     if(key===BellSave.key+'.1')return 1;
     throw Error('Unknown quest save.');
   };
   return {
     getItem(key){
       const i=slot(key),text=disk.read(i);
       if(typeof text!=='string')throw Error('Cannot read your quest. Try reopening the app.');
       previous[i]=text;
       return text||null;
     },
     setItem(key,body){
       const i=slot(key);
       if(!disk.write(i,previous[0],previous[1],body))
         throw Error('Could not save this turn. Check your free space and reopen the quest.');
       previous[i]=body;
     }
   };
 }
 const hex=c=>[c.q,c.r];
 // Isolated legacy readers omit the tactics engine and still exercise v2.
 const current=s=>typeof Tactics==='undefined'?s:typeof Explore==='undefined'?Party.upgrade(s):Explore.upgrade(Party.upgrade(s));
 
 
 
 
 
 
 
 
 function bypass(b){
   return {current:hex(b.current),turn:b.turn,budget:b.budget,route:b.route.map(hex),pins:b.pins.map(hex),locked:b.locked};
 }
 function restoreBypass(b,s){
   const cell=coords=>{
     const c=Array.isArray(coords)&&coords.length===2&&coords.every(Number.isInteger)&&b.cellAt(...coords);
     if(!c||c.block)throw Error('Invalid trail position.');
     return c;
   };
   b.current=cell(s.current);b.turn=s.turn;b.budget=s.budget;
   b.route=s.route.map(cell);b.pins=s.pins.map(cell);b.locked=s.locked;
   let from=b.current,last=0;
   for(const next of b.route){
     if(WolfRules.distance(from,next)!==1)throw Error('Invalid trail path.');
     from=next;
   }
   for(const point of b.pins){
     last=b.route.indexOf(point,last)+1;
     if(!last)throw Error('Invalid trail waypoint.');
   }
   if(b.current===b.goal||!Number.isSafeInteger(b.turn)||b.turn<1||
     !Number.isInteger(b.budget)||b.budget<0||b.budget>6||b.route.length>b.budget||
     !Number.isInteger(b.locked)||b.locked!==last)throw Error('Invalid trail movement.');
 }
 function validateBypass(s){restoreBypass(encounter(),s)}
 
 
 
 
 return {validateBypass};
})();
