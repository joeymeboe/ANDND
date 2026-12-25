const DMTactics=(()=>{
 'use strict';
 const fail=()=>{throw Error('That choice is not available for this turn.')};
 const requireTurn=v=>{if(!v)fail()};
 const hash=o=>Area.hash(Area.canonical(o));
 const normalized=s=>s.trim().toLowerCase().replace(/\s+/gu,' ').replace(/[.!]$/,'').trim();
 const at=p=>p.q+','+p.r;
 const tally=s=>s.effects.reduce((n,e)=>n+e.rolls,s.battle?.rolls.length||0);
 const clarify=()=>({kind:'clarify',line:'Choose one available action and name its target.'});
 function owner(s){
   if(!s||s.outcome==='defeat')return null;
   if(!s.battle)return s.selected;
   const b=s.battle,id=b.pending?.actorId??b.active;
   return s.members.includes(id)&&b.units[id]?.hp?id:null;
 }
 function match(rows,input){
   if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1)return null;
   if(Object.hasOwn(input,'guided')){
     const g=input.guided;
     Area.keys(g,'text choice label');
     if(!Area.plain(g.text,240)||!Area.integer(g.choice,0,rows.length-1))return null;
     const row=rows[g.choice];
     return row.shown.label===g.label?row:null;
   }
   if(Object.hasOwn(input,'choice'))return Area.integer(input.choice,0,rows.length-1)?rows[input.choice]:null;
   if(!Object.hasOwn(input,'text')||!Area.plain(input.text,360))return null;
   if(/[\r\n\u2028\u2029"“”‘’]/u.test(input.text))return null;
   const raw=input.text.trim();
   if(raw.endsWith('?')||/^(can|could|may|what|when|who|how|why|where|should|would|is|are|do)\b/i.test(raw)){
     const text=normalized(raw.replace(/\?$/,'')).replace(/^(can|could|may) i /,'');
     const found=rows.filter(o=>o.names.includes(text));
     if(found.length===1&&found[0].blocked)return found[0];
     const a=found.length===1&&found[0].shown;
     const line=a?'You can choose “'+a.label+'”'+(a.cost?' for '+a.cost:'')+'.':
       'Choose a listed action or ask about one by name. Asking costs nothing.';
     return {kind:'question',line};
   }
   const text=normalized(raw).replace(/^(?:please |i )/,'').replace(/(\d),\s+(?=\d)/g,'$1,');
   // This authored action contains a conjunction. Accept only its entire
   // unique visible label, never a sequence of player instructions.
   if(text.startsWith('stick and move · ')){
     const exact=rows.filter(o=>normalized(o.shown.label)===text);
     return exact.length===1?exact[0]:null;
   }
   if(/\b(it|that|them|her|him|this|or|then|not|never|and)\b/u.test(text))return null;
   const matches=rows.filter(o=>o.names.includes(text));
   return matches.length===1?matches[0]:null;
 }
 function binding(doc,s,ctx){
   return hash({play:ctx.play,actor:ctx.actor,head:ctx.head??null,doc,s});
 }
 function suggestion(doc,s,ctx,input,rows){
   const row=match(rows,input);
   if(!row)return clarify();
   if(row.kind==='question')return row;
   if(row.blocked){
     // AreaStore recognizes saved guided drafts by kind. Let old drafts
     // reopen for editing without giving them an executable confirmation.
     return {kind:input.guided?'proposal':'unavailable',unavailable:true,
       line:'Clear the entrance before crossing.'};
   }
   const before=binding(doc,s,ctx);
   return {kind:'proposal',actor:ctx.actor,revision:s.revision,binding:before,
     request:hash({before,input}),input:Area.copy(input),...row.shown};
 }
 function verify(doc,s,ctx,evidence,next){
   requireTurn(evidence?.version===1&&evidence.actor===ctx.actor&&evidence.revision===ctx.revision);
   throw Error('Tactical evidence requires the original replay reader.');
 }
 return {owner,verify};
})();
