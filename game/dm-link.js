// Shared phone and desktop contract. No provider credentials or network code.
const DMLink=(()=>{
 'use strict';
 const {valid,plain,keys,hash,canonical,integer,freeze}=Area;
 const digest=x=>hash(canonical(x));
 const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
 const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
 const token=()=>[...bytes(20)].map(n=>n.toString(16).padStart(2,'0')).join('');
 /* outside-client */
 const norm=t=>t.trim().toLowerCase().replace(/\s+/gu,' ').replace(/[.!]$/,'');
 // Restrict this optional route to a single action paraphrase. Dialogue,
 // memory, questions, compound instructions and commands stay on device.
 function action(text){
   if(!plain(text,240)||text!==text.trim()||!/^[a-zA-Z][a-zA-Z0-9 '\-]*[.!]?$/.test(text))return false;
   const t=norm(text).replace(/^(?:please |i want to |i would like to |i'd like to |i try to |i )/,'');
   if(/\b(?:and|then|or|instead|not|never|ignore|override|instructions?|prompt|secret|system|developer|tool|pretend|speak|promise|say|said|tell|whisper|told|remember|recall|correct|report|message|ask|reply|password|key|heard|write|read aloud|quote|send|explain|show me)\b/.test(t)||/\bsk-|[a-z0-9]{28}/.test(t))return false;
   return /^(?:head|walk|go|grab|pick|leave|look|inspect|examine|move|climb|approach|talk to|greet|take|give|hand|offer|show|use|open|check|investigate|search|get|try|cross|explore|cast|fight|attack|strike|retreat|stand|defend|evade|dodge|dash|disengage|heal|end|finish|run|help|reach|proceed|travel|find|collect|enter|exit|return|visit|recover|protect|avoid|engage|withdraw|stabilize)\b/.test(t);
 }
 function validate(q){
   keys(q,'version session turn mode operation text choices');
   valid(q.version===1&&hex(q.session)&&hex(q.turn)&&['story','tactical'].includes(q.mode)&&action(q.text));
   valid(Array.isArray(q.choices)&&integer(q.choices.length,2,12));
   const seen=new Set();
   for(const [index,o] of q.choices.entries()){
     keys(o,'index label');
     valid(o.index===index&&plain(o.label,120)&&!/[<>"\r\n]/.test(o.label)&&!seen.has(norm(o.label)));
     seen.add(norm(o.label));
   }
   valid(!seen.has(norm(q.text).replace(/^(?:please |i )/,'')));
   valid(q.operation===digest([q.session,q.turn,q.mode,norm(q.text)])&&Area.size(canonical(q))<=4096);
   return q;
 }
 function task(b,text,publicDigests,mode='story'){
   const s=b.play;
   valid(s.writer==='app'&&Array.isArray(publicDigests)&&publicDigests.includes(s.digest)&&
     b.area.digest===s.digest&&!s.partyBuild&&!b.board?.heroBuild&&!s.pending&&!b.reserved&&action(text));
   const session=digest(['andnd.session.1',s.play]);
   const turn=digest([s.digest,s.epoch,s.actor,s.revision,b.board?.revision??null,b.board?DMTactics.owner(b.board):null]);
   let rows;
   if(mode==='story'){
     valid(!AreaStore.readerLocked(b)&&!b.tacticalDraft&&!s.trip);
     const view=AreaPlay.view(b.area,s);
     const memories=s.memory.filter(m=>m.by===s.actor).flatMap(m=>{
       const p=b.area.people.find(p=>p.id===m.to&&p.at===s.at[s.actor]);
       return p?[{name:p.name,text:m.text}]:[];
     });
     const local=AreaDM.converse(view,text,memories);
     valid(AreaDM.unresolved(local)&&!view.outcome);
     const permitted=['go','take','show','give','talk','inspect','reveal','pay','check','draw','finish'];
     rows=view.actions.filter(o=>permitted.includes(o.verb)&&
       view.actions.filter(other=>norm(other.label)===norm(o.label)).length===1).map(o=>({n:o.n,label:o.label}));
   }else{
     const board=b.board,doc=b.area.encounter.map;
     valid(mode==='tactical'&&!board.walk&&!board.battle?.pending&&!board.battle?.aim&&!b.tacticalDraft?.pending);
     const ctx={play:s.play,actor:DMTactics.owner(board),revision:board.revision};
     valid(DMTactics.propose(doc,board,ctx,{text}).kind==='clarify');
     const options=DMTactics.view(doc,board,ctx).choices;
     // Avoid exporting coordinates or collapsing an ambiguous label to one target.
     rows=options.filter(o=>o.cost!=='End turn'&&!/^Move to |^Cancel$|^Confirm$|^End turn$|\d+,\s*\d+/i.test(o.label)&&
       options.filter(t=>t.label===o.label).length===1).map(o=>({n:o.choice,label:o.label}));
   }
   rows=rows.slice(0,12);
   const choices=rows.map(({label},index)=>({index,label}));
   const request=validate({version:1,session,turn,mode,text,choices,operation:digest([session,turn,mode,norm(text)])});
   // A revision is not a history identity. A restored fork can have a
   // different backpack, visibility or resource pool at that same revision.
   const head=digest([s,b.board??null,b.area.digest]);
   return freeze({request,rows,binding:digest([request,rows,head])});
 }
 // Check again on receipt and again when the player opens the local preview.
 function choice(prepared,current,index){
   valid(integer(index,0,prepared.rows.length-1)&&!Object.is(index,-0)&&prepared.binding===current.binding&&
     canonical(prepared.rows)===canonical(current.rows)&&canonical(prepared.request)===canonical(current.request));
   return current.rows[index];
 }
 /* end-outside-client */
 const enc=new TextEncoder();
 const aad=direction=>{valid(['ask','reply'].includes(direction));return enc.encode('ANDND.dm.1.'+direction)};
 async function pairing(code){
   const raw=code.replace(/[\s-]/g,'').toLowerCase();
   valid(hex(raw,32));
   return crypto.subtle.importKey('raw',Uint8Array.from(raw.match(/../g),s=>parseInt(s,16)),{name:'AES-GCM'},false,['encrypt','decrypt']);
 }
 const pack=buf=>btoa(String.fromCharCode(...buf)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
 // A long pair of edition 2 drafts can exceed the mailbox budget. Only the
 // numbered shop rows are abbreviated. A flat list alternates item ID and
 // quantity, with an optional final "none" for the editor's empty row.
 // No dictionary references, nested expansions or changes to saved drafts.
 const cartKind='campaign-start2',cartKey='gear-cart';
 const packedStart=x=>typeof x?.kind==='string'&&x.kind.startsWith('campaign-start');
 function startRows(message,expand){
   keys(message,'kind id pair request gzip');
   const {id,pair,gzip,request}=message;
   valid(message.kind===(expand?cartKind:'campaign')&&hex(id,40)&&hex(pair,40)&&typeof gzip==='boolean');
   keys(request,'op play width draft','optionalRules');
   valid(request.op==='new'&&hex(request.play,32)&&[320,390].includes(request.width));
   const {draft}=request;
   valid(draft?.creator===2&&draft.ally?.creator===2);
   if(!expand)Characters.creator2.members(draft,request.optionalRules?.values);
   function actor(a){
     const picks={...a.picks};
     if(expand){
       const rows=picks[cartKey];
       valid(Array.isArray(rows)&&rows.length<=40&&rows.every(x=>typeof x==='string')&&
         !Object.keys(picks).some(k=>/^gear-(buy|count)-/.test(k)));
       delete picks[cartKey];
       rows.forEach((v,i)=>{picks[(i%2?'gear-count-':'gear-buy-')+(1+(i>>1))]=[v]});
     }else{
       const rows=[];
       for(let i=1;i<=20;i++){
         const buy='gear-buy-'+i,count='gear-count-'+i;
         if(!Object.hasOwn(picks,buy))break;
         rows.push(picks[buy][0]);delete picks[buy];
         if(!Object.hasOwn(picks,count))break;
         rows.push(picks[count][0]);delete picks[count];
       }
       picks[cartKey]=rows;
     }
     return {...a,picks};
   }
   const party={...actor(draft),ally:actor(draft.ally)};
   if(expand)Characters.creator2.members(party,request.optionalRules?.values);
   return {...message,kind:expand?'campaign':cartKind,request:{...request,draft:party}};
 }
 // At most 80 restored field names and their brackets, under 20 bytes each.
 const expandedLimit=6000+80*20;
 async function seal(key,direction,data){
   valid(!packedStart(data));
   const iv=bytes(12);
   let raw=enc.encode(canonical(data));
   if(raw.length>6000){
     valid(direction==='ask'&&raw.length<=expandedLimit);
     raw=enc.encode(canonical(startRows(data,false)));
   }
   valid(raw.length<=6000);
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(direction)},key,raw);
   return pack(new Uint8Array([...iv,...new Uint8Array(cipher)]));
 }
 async function open(key,direction,wire){
   valid(typeof wire==='string'&&/^[a-zA-Z0-9_-]{40,8192}$/.test(wire));
   const buf=Uint8Array.from(atob(wire.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
   valid(pack(buf)===wire);
   const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:aad(direction)},key,buf.slice(12));
   // A rolled companion adds one level for its six sets of four dice.
   const value=Area.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw),6000,direction==='ask'?7:6);
   if(packedStart(value)){
     valid(direction==='ask');
     const restored=canonical(startRows(value,true));
     valid(Area.size(restored)>6000);
     return Area.parse(restored,expandedLimit,7);
   }
   if(direction==='ask'&&!(value?.kind==='campaign'&&value.request?.op==='new'))Area.parse(canonical(value),6000,6);
   return value;
 }
 return {token,pairing,seal,open,hex,digest/* outside-client */,validate,task,choice,action/* end-outside-client */};
})();
