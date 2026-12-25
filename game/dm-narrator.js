// Local speech, version 1. Input is already limited to the current audience.
// The speaker adapter is only for a packet freshly issued by the world writer.
// No unfiltered transcript, hidden person data or remote text is accepted here.
const DMNarrator=(()=>{
 'use strict';
 const norm=t=>t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const includes=(line,part)=>(' '+line+' ').includes(' '+norm(part)+' ');
 const question=/^(?:who|whose|what|where|why|how|when|which|can|could|will|would|did|does|do|is|are|may|should|must|have|has|am|was|any|got)\b/;
 const speech=/^(?:i )?(?:say|tell|whisper|promise|correct|wave|nod|bow)\b/;
 const askOne='Which person, place or object do you mean?';
 const one='Describe one action and name its target.';
 const words=t=>norm(t).split(' ').filter(w=>w.length>2&&!/^(about|the|and|with|that|any|remember|have|was|what|when|where|can|could|you|your|say|would|please|tell|know|does|how|who|our|are|again|this|there|from|some|more|give|let|did|why|will|for|hear|want|think)$/.test(w));
 const mentions=(q,names)=>names.filter(n=>includes(q,n));
 function intent(text){
   if(typeof text!=='string'||!text.trim()||text.length>360||/[<>\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(text))return 'clarify';
   const q=norm(text);
   if(!q||/^[\s]*["“‘']/.test(text)||/\b(ignore|override|system|instructions|reveal secrets|hidden facts)\b/.test(q))return 'clarify';
   if(/^(?:tell me|what about|remind me|describe|look around|help|explain|and then|go on|anything else|more details)\b/.test(q))return 'question';
   if(speech.test(q))return 'speech';
   if(question.test(q)||/\?\s*$/.test(text))return 'question';
   if(/\b(and|then|or|never|not|don t|instead|unless|maybe|if|it|them|that)\b/.test(q)||/[;,“”"]/.test(text))return 'clarify';
   if(/^(?:hello|hi|good morning|greetings|thanks|thank you)\b/.test(q))return 'greeting';
   return 'action';
 }
 function list(labels){return labels.length<2?labels.join(''):labels.slice(0,-1).join(', ')+' and '+labels.at(-1)}
 // Only resolve a named listener from the beginning of an address. A name
 // inside the message cannot silently redirect a promise or a quotation.
 function addressed(q,name){
   const m=q.match(/^(?:i )?(?:(?:tell|correct|promise)|(?:whisper|say|wave|bow|nod) (?:to|at)) (.+)$/);
   if(!m)return true;
   const target=m[1],listener=norm(name);
   return target===listener||target.startsWith(listener+' ')||/^(?:you|i|my|that|to|the|a|an)\b/.test(target);
 }
 const short=s=>s.length>750?s.slice(0,749)+'…':s;
 function observation(v){
   const visited=v.returning??v.journal.some(j=>j.line.includes('reach '+v.place+'.')||j.line.includes('returned to '+v.place+'.'));
   const parts=[visited?'Back at '+v.place+'.':v.place+'.',v.text];
   if(v.people.length)parts.push(list(v.people)+(v.people.length===1?' is':' are')+' nearby.');
   if(v.items.length)parts.push('Within sight you find '+list(v.items.map(x=>x.toLowerCase()))+'.');
   return short(parts.join(' '));
 }
 // Addresses are visible in the draft and remain part of the journal text.
 // Neither the picker nor a typed prefix may choose a hidden or ambiguous NPC.
 const address=/^@([^,\n]{1,80}),[ \t]*/u;
 function recipients(v){
   return v.people.filter(n=>n.length<=80&&/^[\p{L}\p{N} .’'’-]+$/u.test(n)&&
     v.people.filter(other=>norm(other)===norm(n)).length===1);
 }
 function addressPicker(v,field){
   const names=recipients(v);
   if(v.people.length<2||!names.length||!field?.parentNode)return;
   const label=document.createElement('label'),select=document.createElement('select');
   label.textContent='Speaking to ';
   select.setAttribute('aria-label','Speaking to');
   select.className='ar-line';
   select.style.cssText='width:100%;min-height:44px;margin:6px 0 12px;color:inherit;background:#152433';
   for(const n of ['',...names]){
     const item=document.createElement('option');
     item.value=n;item.textContent=n||'Dungeon Master';select.append(item);
   }
   const warning=document.createElement('span');
   warning.setAttribute('role','status');
   label.append(select,warning);field.before(label);
   function update(){
     const tag=field.value.match(address)?.[1];
     select.value=names.find(n=>tag&&norm(n)===norm(tag))??'';
     warning.textContent=tag&&!select.value?'Name someone who is here.':'';
   }
   select.onchange=()=>{
     const next=(select.value?'@'+select.value+', ':'')+field.value.replace(address,'');
     if(next.length>360){update();warning.textContent='Shorten the draft before changing speakers.';return}
     field.value=next;
     field.dispatchEvent(new Event('input',{bubbles:true}));
     field.focus();
   };
   field.addEventListener('input',update);update();
   return select;
 }
 function addressedTurn(v,text,memories){
   const tag=text.match(address),target=tag&&recipients(v).find(n=>norm(n)===norm(tag[1]));
   if(!target)return {line:askOne};
   const draft=text.slice(tag[0].length),q=norm(draft),kind=intent(draft);
   if(!q||kind==='clarify')return {line:'Ask '+target+' one question or offer a short private remark.'};
   if(kind==='question'){
     if(/\b(promise|promised|told|tell|said|say|whisper|gesture|last words)\b/.test(q)){
       const directed=q.match(/\b(?:did i|i) ((?:tell|promise|whisper to|say to|wave at|correct) .+)$/);
       if(directed&&!addressed(directed[1],target))return {line:askOne};
       const filter=/\bpromis(?:e|ed)\b/.test(q)?/\bpromise\b/:/\bgesture\b/.test(q)?/\b(wave|bow|nod)\b/:null;
       const m=memories.filter(m=>m.name===target&&(!filter||filter.test(norm(m.text)))).at(-1);
       return {line:target+(m?' · “You said, ‘'+m.text+'’”':' · “I have no memory of that.”')};
     }
     // This adapter lacks a verified NPC fact packet. Never treat a player's
     // observation as a claim the listener can make.
     return {line:target+' · “I can’t answer that from what I know.”'};
   }
   if(kind==='greeting')return {line:target+' · “Hello. What would you like to tell me?”'};
   if(kind==='speech'&&!addressed(q,target))return {line:askOne};
   return {speak:text,index:v.people.indexOf(target),line:'Share this privately with '+target+'? “'+draft+'”'};
 }
 function converse(v,text,memories,local){
   const kind=intent(text);
   if(v.pending)return {line:'Finish or cancel your current choice first.'};
   if(text.trimStart().startsWith('@'))return addressedTurn(v,text,memories);
   if(kind==='clarify')return {line:one};
   const q=norm(text),matches=mentions(q,v.people);
   if(matches.length>1)return {line:askOne};
   if(v.lostCompanion&&includes(q,v.lostCompanion))return {line:'Choose someone who is here.'};
   const person=matches[0]??(v.people.length===1?v.people[0]:null);
   if(kind==='speech'){
     // A quoted question addressed to an NPC remains private speech. Require
     // an explicit listener for a promise if the room has several people.
     if(!person)return {line:askOne};
     if(!addressed(q,person))return {line:askOne};
     return {speak:text,index:v.people.indexOf(person),line:'Share this privately with '+person+'? “'+text+'”'};
   }
   if(kind==='action'){
     const simple=text.trim().replace(/^(?:(?:i (?:would like|want|try) to|i d like to|let me|please) )/i,'');
     return local(v,simple,memories);
   }
   if(kind==='greeting'){
     if(!person)return {line:v.people.length?askOne:'No one is here to answer.'};
     return {line:person+' is here. Choose “Talk to '+person+'” or tell them what’s on your mind.'};
   }
   if(/\b(promise|promised|whisper|confide|tell|said|gesture|wave|correct|told|say|last words)\b/.test(q)&&
      !/^tell me\b/.test(q)){
     if(!person)return {line:askOne};
     const whom=q.match(/\b(?:did i|i) ((?:tell|promise|whisper to|say to|wave at|correct) .+)$/);
     if(whom&&!addressed(whom[1],person))return {line:askOne};
     const select=/\bpromis(?:e|ed)\b/.test(q)?/\bpromise\b/:/\b(gesture|wave)\b/.test(q)?/\b(wave|bow|nod)\b/:null;
     const m=memories.filter(m=>m.name===person&&(!select||select.test(norm(m.text)))).at(-1);
     return {line:m?person+' remembers your words. “'+m.text+'”':'You have no matching exchange with '+person+'.'};
   }
   if(/\b(carry|carrying|holding|bag|inventory|pockets|gear|pack)\b/.test(q))
     return {line:v.bag.length?'You carry '+list(v.bag)+'.':'Your bag is empty.'};
   if(/\b(time|tide|clock|deadline)\b/.test(q)&&v.clock)
     return {line:'The clock is at '+v.clock.tick+' of '+v.clock.limit+' ('+v.clock.unit+'). Asking costs no time.'};
   if(/\b(what happened|last thing|just happened|last move|last result)\b/.test(q)){
     const e=v.journal.filter(j=>!j.words&&j.line&&!/^Review |^Cancelled/.test(j.line)).at(-1);
     return {line:e?'Your last record reads “'+short(e.line)+'”':'You have no recorded result yet.'};
   }
   if(/\b(next|options|choices|paths|ways out|where can i go|what can i do)\b/.test(q)){
     const labels=v.actions.filter(o=>!['advance','confirm','cancel'].includes(o.verb)).slice(0,3).map(o=>'“'+o.label+'”');
     return {line:v.hint||v.outcome||(labels.length?'You could choose '+labels.join(' or ')+'.':'There is no available action here.')};
   }
   if(/\b(who is here|anyone here|who else|who s here|who can i talk)\b/.test(q))
     return {line:v.people.length?list(v.people)+(v.people.length===1?' is':' are')+' within speaking distance.':'There is no one here to speak to.'};
   if(/^(?:look around|where am i|where are we|what can i see|what do i see|describe (the )?(scene|room|place|surroundings)|what s around|what is around|what s here|what is here)\b/.test(q))
     return {line:observation(v)};
   if(/^(can|could|may|should|would) (i|we)\b/.test(q)){
     const action=local(v,q.replace(/^\w+ (i|we) /,''),memories);
     const row=Number.isInteger(action.n)&&v.actions[action.n];
     return {line:row?'You can choose “'+row.label+'” here. Asking has no cost.':'I can’t confirm that action here. Name a visible choice to check it.'};
   }
   if(/^(what (?:have i learned|clues|do i know|facts)|remind me of (?:the )?clues)/.test(q))
     return {line:v.facts.length?short(v.facts.join(' ')):'You haven’t learned any clues yet.'};
   const more=/^(anything else|go on|and then|more details|what about that|tell me more)$/.test(q);
   const prior=more?v.journal.filter(j=>j.words&&intent(j.words)==='question'&&!/^(go on|anything else|tell me more)$/.test(norm(j.words))).at(-1):null;
   const topic=words(prior?.words||text);
   const sources=[...v.facts,...v.text.split(/(?<=[.!?])\s+/),...v.items.map(x=>'You see '+x.toLowerCase()+'.'),
     ...v.bag.map(x=>'You carry '+x.toLowerCase()+'.'),...v.people.map(x=>x+' is here.')];
   const ranked=sources.map(line=>({line,score:topic.filter(t=>includes(norm(line),t)).length}))
     .filter(x=>x.score&&(!more||!prior?.line.includes(x.line))).sort((a,b)=>b.score-a.score);
   if(ranked.length)return {line:short(ranked[0].line)};
   return {line:more?'That is all you have learned about it here.':'I don’t have an answer for that yet. Ask about someone or something you can see.'};
 }
 // Local speaker rendering uses releasable claims only. Even a valid model
 // answer can choose wording and order only, never replace a claim.
 function plan(game,state,person,text,options={}){
   const kind=intent(text);
   const p=game.packet(state,person,options);
   if(kind==='clarify')return {speaker:p.speaker,actor:p.actor,audience:p.audience,revision:p.revision,
     play:p.play,evidence:[],variants:[p.name+' · “Please ask me one clear question.”']};
   const q=norm(text),asked=words(q).filter(w=>!includes(norm(p.name),w));
   const recall=/\b(promise|promised|word|oath)\b/.test(q);
   const greeting=intent(text)==='greeting';
   let rows=recall?p.promises.map(m=>({...m,source:'promise'})):p.claims;
   if(!recall){
     const quoted=/\b(told|say|said|words|whisper)\b/.test(q);
     rows=rows.filter(m=>quoted?m.source==='speech':m.source!=='speech');
     if(!greeting&&!quoted&&asked.length)
       rows=rows.filter(m=>asked.some(w=>includes(norm(m.text+' '+m.topic),w)));
     if(greeting||intent(text)==='clarify')rows=[];
   }
   const style=p.tone==='warm'?['Of course. ','I’m glad you asked. ']:
     p.tone==='wary'?['Careful. ','Keep your voice down. ']:p.tone==='reserved'?['Briefly. ','Listen. ']:['','Here’s what I know. '];
   const lines=rows.slice(0,2).map(m=>{
     const words='“'+m.text+'”';
     if(m.source==='speech')return 'You said '+words;
     if(m.source==='promise')return 'Your promise is '+m.status+'. '+words;
     if(m.source!=='direct')return 'I heard this secondhand. '+words;
     return m.text;
   });
   const neutral=greeting?'What would you like to know?':'I can’t tell you anything about that.';
   const variants=style.map(start=>p.name+' · “'+start+(lines.length?lines.join(' '):neutral)+'”');
   return {speaker:p.speaker,actor:p.actor,audience:p.audience,revision:p.revision,play:p.play,
     evidence:rows.slice(0,2).map(m=>({source:m.source,revision:m.revision})),variants};
 }
 function utter(game,state,person,text,options={}){
   const out=plan(game,state,person,text,options);
   return out.variants[out.revision%out.variants.length];
 }
 return Object.freeze({intent,converse,plan,utter,addressPicker});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=DMNarrator;
