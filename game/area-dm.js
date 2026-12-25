// Local dialogue gets only a traveler's published view. A proposed action is
// always presented for confirmation and rechecked against the live decision.
const AreaDM=(()=>{
 'use strict';
 const question=/^(?:what|how|when|where|why|who|can|could|may|do|did|is|are|would|will|should|does|was|have|has)\b/i;
 const normalized=s=>s.trim().toLowerCase().replace(/[^\p{L}\p{N} ]+/gu,' ').replace(/\s+/g,' ').trim();
 // A request addressed to the lost companion must not silently fall back
 // to the only NPC nearby. The survivor can still talk about the companion.
 function missingListener(v,s){
   if(!v.lostCompanion)return false;
   const target=s.match(/^(?:tell|promise|say|whisper|correct|talk|speak|ask|nod|wave|bow|give|hand|report|show|switch) (?:to |at |with )?(\S+)/);
   return target?.[1]===normalized(v.lostCompanion);
 }
 function interpret(v,text){
   const raw=text.trim(),q=normalized(raw),s=q.replace(/^(i |please )/,'');
   const only=matches=>matches.length===1?matches[0]:null;
   const clarify={line:'Tell me which person, object or path you mean. Nothing has changed.'};
   if(v.pending)return {line:'Finish or cancel your current choice first.'};
   if(missingListener(v,s))return {line:v.lostCompanion+' is gone. Choose someone here.'};
   const kinds={go:/\b(climb|ladder|stairs|ascend|descend)\b/,take:/\b(pick up|take|grab)\b/,
     show:/\b(show|present)\b/,give:/\b(give|hand)\b/,advance:/\b(advance|wait)\b/,
     talk:/\b(speak|talk|ask)\b/,ring:/\b(ring|bell)\b/};
   const verbs=Object.keys(kinds).filter(verb=>kinds[verb].test(s));
   const possible=v.actions.filter(o=>verbs.includes(o.verb));
   const words=s.split(' ').filter(w=>w.length>=3&&!['the','and','can','from','for','with'].includes(w));
   const match=only(v.actions.filter(o=>normalized(o.label)===s))||
     only(possible.filter(o=>words.some(w=>normalized(o.label).split(' ').includes(w))))||only(possible);
   if(/^[“"'‘]/.test(raw))return clarify;
   if(question.test(raw)||raw.endsWith('?')||/^(look|help|look around)$/.test(s)){
     if(/\b(know|learn|remember|signal|pattern|clue)\b/.test(q))
       return {line:v.facts.join(' ')||'You haven’t learned any clues yet.'};
     if(/\b(carry|holding|inventory|bag)\b/.test(q))return {line:v.bag.length?'You carry '+v.bag.join(', ')+'.':'Your bag is empty.'};
     if(match)return {line:'You can choose “'+match.label+'” here. Asking has no cost.'};
     return {line:[v.text,...v.items.map(n=>'You see '+n.toLowerCase()+'.'),...v.people.map(n=>n+' is here.')].join(' ')};
   }
   if(/^(promise|tell|say|whisper)\b/.test(s)){
     const person=only(v.people.filter(n=>s.includes(normalized(n))))||(v.people.length===1?v.people[0]:null);
     if(!person)return clarify;
     return {speak:text,index:v.people.indexOf(person),line:'Say this privately to '+person+'? “'+text+'”'};
   }
   if(!match||/\b(it|that|them|this|him|her|then|or|don t|never|not)\b/.test(s))return clarify;
   if(match.verb==='advance'&&!/^(advance( the tide)?|wait)( (one|1)( tick)?)?$/.test(s))return clarify;
   if(match.verb==='ring'){
     const beats=s.match(/\b(short|long)\b/g)||[];
     if(!beats.length)return {line:'Choose the length of each ring at the bell. Nothing has sounded yet.'};
     const pattern=beats.map(b=>b[0]).join('').repeat(beats.length===1&&/\b(twice|two|2)\b/.test(s)?2:1);
     if(pattern.length>6)return clarify;
     return {line:'Ring this pattern? '+[...pattern].map(b=>b==='s'?'Short':'Long').join(' · '),n:match.n,pattern};
   }
   return {n:match.n,line:'Do you want to '+match.label.charAt(0).toLowerCase()+match.label.slice(1)+'?'};
 }
 // The original interpreter is pinned for 0.15 journal replay.
 function reply(v,text,memories=[]){
   const q=normalized(text),s=q.replace(/^(i |please )/,'');
   const clarify={line:'Choose one action and name its target. Nothing has changed.'};
   const spoken=/^(promise|tell|say|whisper|correct|nod|wave|bow)\b/.test(s);
   const matches=v.people.filter(person=>(' '+s+' ').includes(' '+normalized(person)+' '));
   const person=matches.length===1?matches[0]:matches.length===0&&v.people.length===1?v.people[0]:null;
   if(/^[“"'‘]/.test(text.trim())||v.pending)return clarify;
   if(missingListener(v,s))return {line:v.lostCompanion+' is gone. Choose someone here.'};
   if(question.test(text.trim())||text.trim().endsWith('?')){
     if(v.hint&&/^(what (now|next|should i do|do i do)|where (do i go|should i go))( next)?$/.test(q))
       return {line:v.hint};
     if(/\b(promise|promised|said|say|told|tell|gesture|witness|last words)\b/.test(q)){
       if(!person)return {line:'Name one person who is here.'};
       const messages=memories.filter(m=>m.name===person);
       const choose=/\bpromis(e|ed)\b/.test(q)?m=>/\bpromise\b/.test(normalized(m.text)):
         /\bgesture\b/.test(q)?m=>/\b(nod|bow|wave)\b/.test(normalized(m.text)):()=>true;
       const memory=messages.filter(choose).at(-1);
       return {line:memory?person+' remembers your words. “'+memory.text+'”':'You have no matching exchange with '+person+'.'};
     }
     return interpret(v,text);
   }
   if(spoken){
     if(!person||matches.length>1)return clarify;
     return {speak:text,index:v.people.indexOf(person),line:'Share this privately with '+person+'? “'+text+'”'};
   }
   const exact=v.actions.filter(o=>normalized(o.label)===s);
   if(exact.length>1||!exact.length&&/\b(and|then|instead|or|never|not|it|her|him|that|them|this|don t)\b/.test(s))return clarify;
   const answer=interpret(v,text);
   if(!Number.isInteger(answer.n)||exact.length===1)return answer;
   // A sole candidate is insufficient when the player named something else.
   const choice=v.actions[answer.n];
   const terms=new Set(normalized(choice.label).split(' '));
   const aliases={take:'pick up grab',go:'climb stairs ascend descend ladder',give:'hand',talk:'speak ask with',
       show:'present',ring:'short long twice two 2 once 1',advance:'advance wait tide one 1 tick'};
   for(const word of ('a an the '+(aliases[choice.verb]||'')).split(' '))terms.add(word);
   if(s.split(' ').some(word=>!terms.has(word)))return clarify;
   if(choice.verb==='go'&&/\b(up|down|ascend|descend)\b/.test(s)){
     if(/\b(down|descend)\b/.test(s)!==terms.has('down'))return clarify;
   }
   return answer;
 }
 // A remote ranker, if configured, may choose only an existing public
 // option. It has no write path, speaker authority or free-form output.
 function packet(view,token,text){
   Area.valid(Area.plain(text,360)&&Area.plain(token,96)&&!view.pending);
   return {version:1,token,text,place:view.place,observations:[view.text,...view.items,...view.people],
     facts:view.facts.slice(),choices:view.actions.slice(0,24).map((o,i)=>({index:i,label:o.label}))};
 }
 function proposal(packet,raw,expected){
   const data=Area.parse(raw,1024,3);
   Area.keys(data,'token index');
   Area.valid(packet.token===expected&&data.token===expected&&Area.integer(data.index,0,packet.choices.length-1),'Stale or invalid proposal');
   return packet.choices[data.index].label;
 }
 function unresolved(answer){
   return !answer.speak&&!Number.isInteger(answer.n)&&
     ['Choose one action and name its target. Nothing has changed.',
      'Tell me which person, object or path you mean. Nothing has changed.'].includes(answer.line);
 }
 // Keep legacy ask and consult deterministic for historical receipts.
 function converse(v,text,memories=[]){
   return typeof DMNarrator==='undefined'?reply(v,text,memories):DMNarrator.converse(v,text,memories,reply);
 }
 return {interpret,reply,converse,packet,proposal,unresolved};
})();
