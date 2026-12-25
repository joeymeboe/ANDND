// Cosmetic preferences belong to the phone, keyed by bookmark and stable seat.
// The client never submits them to a campaign or adds them to a character sheet.
const HeroAppearance=(()=>{
 'use strict';
 const choices=Object.freeze({rogue:'Rogue',warrior:'Warrior',cleric:'Cleric',wizard:'Wizard',
   ranger:'Ranger',barbarian:'Barbarian',monk:'Monk',bard:'Bard'});
 const extra={fighter:'warrior',paladin:'warrior',druid:'ranger',sorcerer:'wizard',warlock:'wizard',
   pugilist:'monk',tarocchi:'wizard',mystic:'monk'};
 const valid=x=>typeof x==='string'&&Object.hasOwn(choices,x),seat=x=>x==='hero'||x==='ally';
 const value=x=>valid(x)?x:'auto';
 function resolve(cls,override){
   if(valid(override))return override;
   if(valid(cls))return cls;
   return typeof cls==='string'&&Object.hasOwn(extra,cls)?extra[cls]:null;
 }
 const key=id=>'andnd.appearance.1.'+id;
 function read(play){
   let stored;
   try{stored=JSON.parse(localStorage.getItem(key(play)))}catch{}
   const row=k=>({base:resolve(stored?.[k]?.base),pick:value(stored?.[k]?.pick)});
   return {hero:row('hero'),ally:row('ally')};
 }
 function write(play,rows){
   try{
     if(!/^[0-9a-f]{32}$/.test(play))return false;
     const json=JSON.stringify(rows);
     localStorage.setItem(key(play),json);
     return localStorage.getItem(key(play))===json;
   }catch{return false}
 }
 function observe(play,view){
   if(!seat(view.actor)||!play)return;
   const rows=read(play),base=resolve(view.role);
   if(base&&rows[view.actor].base!==base){rows[view.actor].base=base;write(play,rows)}
 }
 function models(play,view){
   if(!seat(view.actor))return [];
   const rows=read(play),a=view.actor;
   const id=k=>resolve(k===a?view.role:view.companion?.role??rows[k].base,rows[k].pick);
   return [id(a),id(a==='hero'?'ally':'hero')];
 }
 function label(cls,pick){
   return valid(pick)?choices[pick]:'Auto · '+(choices[resolve(cls)]||'Adventurer');
 }
 function picker(ui,{cls,pick,apply,back}){
   const automatic=label(cls,'auto');
   const options=Object.entries({auto:automatic,...choices}).map(([id,name])=>
     '<option value="'+id+'"'+(id===value(pick)?' selected':'')+'>'+name+'</option>').join('');
   ui.show('sessionAppearance',ui.page('Character model',
     '<label class="hero-appearance">Map appearance<select id="hero-appearance">'+options+'</select></label>'+
     ui.copy('Appearance only. Your class, abilities and equipment stay the same.')+
     '<p role="status" id="hero-feedback"></p><button class="ar-wide ar-main" type="button" id="hero-apply">Use model</button>'),back);
   const select=document.getElementById('hero-appearance');
   document.getElementById('hero-apply').onclick=()=>{
     if(!select.isConnected)return;
     if(apply(value(select.value))===false){
       document.getElementById('hero-feedback').textContent='Couldn’t save this appearance. Check phone storage.';
       return;
     }
     back();
   };
 }
 return Object.freeze({resolve,valid,value,read,write,models,label,picker,observe});
})();
if(typeof module!=='undefined')module.exports=HeroAppearance;
