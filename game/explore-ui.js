const ExploreUI=(()=>{
 'use strict';
 const places={lane:'Bell Lane',bakery:'Bakery',loft:'Bakery loft',gate:'Mill gate',yard:'Mill yard',tower:'Watchtower'};
 const titles={main:'Bell Lane',bag:'Party bags',shop:'Merchant’s cart',wait:'Wait',trail:'Follow the tracks',
   chest:'Loft chest',quote:'Confirm',menu:'Journey',notes:'Field notes',tools:'Tool check'};
 const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const text=t=>'<p>'+esc(t)+'</p>';
 const group=body=>'<div class="e-row">'+body+'</div>';
 const caption=t=>'<h3>'+esc(t)+'</h3>';
 const itemName={goods:'Roll of cloth',potions:'Healing potion',tally:'Brass tally',copper:'Copper'};
 const player=(s,id)=>s.actors[id].name;
 let host,tab,selection='hero',revision,tick,quote,field;
 function tradeReceipt(s){
   const r=Explore.transactions(s,selection).findLast(e=>
     e.actorId===selection&&(e.kind==='buy'||e.kind==='sell'));
   return r?text('Last trade · '+player(s,selection)+(r.kind==='buy'?' bought ':' sold ')+
     r.count+' × '+itemName[r.item]+' for '+r.price+' cp.'):'';
 }
 const abilityNames={str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'};
 function lastCheck(s){
   const r=s.world.toolCheck;
   if(!r||r.actorId!==selection)return '';
   const rolls=r.faces.length===2?'Lower of '+r.faces.join(' and '):'d20';
   return '<p role="status">'+esc('Last check · '+Characters.study.toolTypes[r.tool]+' · '+abilityNames[r.ability]+
     ' · '+rolls+' · '+Math.min(...r.faces)+' '+Party.signed(r.bonus)+' = '+r.total+' vs DC '+r.dc+
     (r.total>=r.dc?' · Success':' · Failure'))+'</p>';
 }
 
 
 
 
 
 
 
 
 return Object.freeze({});
})();
