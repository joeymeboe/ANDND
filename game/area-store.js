// Synchronous dual-generation vault. Serialize all changes, including the
// selected play, so that closing the app never resumes a half-switched book.
const AreaStore=(()=>{
 'use strict';
 const {keys,valid,hash,parse,integer,copy,plain,size}=Area;
 const key='andnd.area.v1',limit=2*1024*1024;
 const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
 function storage(){
   const d=globalThis.AreaDisk;
   if(d)return {read:i=>d.read(key,i),write:(i,old,body)=>d.write(key,i,old[0],old[1],body)};
   const read=i=>localStorage.getItem(key+'.'+i)||'';
   return {read,write(i,old,body){
     if(read(0)!==old[0]||read(1)!==old[1])return false;
     localStorage.setItem(key+'.'+i,body);return true;
   }};
 }
 const empty=()=>({version:1,active:null,mode:'lane',slots:[],large:false,still:false,muted:true});
 const selected=data=>data.slots.find(b=>b.play.play===data.active);
 
 const awards=s=>s.history.filter(h=>h.milestone).map(h=>h.milestone);
 // A party may advance before its first map visit. Apply only committed
 // grants, in order, without exposing a map or consuming a turn in advance.
 
 function add(data,slot,mode='read'){
   valid(data.slots.length<12&&data.slots.every(b=>b.play.play!==slot.play.play),'Pick a different play.');
   return {...data,active:slot.play.play,mode,slots:[...data.slots,slot]};
 }
 const update=(data,b,mode=data.mode)=>({...data,mode,slots:data.slots.map(x=>x.play.play===data.active?b:x)});
 // Only cache objects that have been verified here and recursively frozen.
 const approved=new WeakSet();
 function inspect(b,restore=false){
   keys(b,'area play board draft','tacticalDraft tacticalLog reserved');
   const a=b.area,s=b.play;
   if(!approved.has(a)){
     Area.read(JSON.stringify(a));
     if(Object.isFrozen(a)&&Object.keys(a).every(k=>typeof a[k]!=='object'||a[k]===null||Object.isFrozen(a[k])))approved.add(a);
   }
   valid(s.version===1&&(s.rng===undefined||s.rng===2)&&s.campaign===a.campaign&&s.area===a.area&&s.digest===a.digest&&
     typeof b.draft==='string'&&b.draft.length<=360&&/^[a-f0-9]{24}$/.test(s.play)&&
     ['hero','ally'].includes(s.actor)&&Array.isArray(s.history)&&s.history.length===s.revision&&s.history.length<=Area.maxHistory);
   if(Object.hasOwn(s,'partyBuild'))valid(AreaPlay.canBuild(a,s.partyBuild),'Character unavailable');
   if(a.heroes?.milestones){
     const grants=awards(s);
     valid(integer(s.level,1,1+a.heroes.milestones.length)&&grants.length===s.level-1&&
       (b.board?b.board.actors.hero.level===s.level&&
         Area.canonical(grants)===Area.canonical(b.board.history.filter(c=>c.kind==='milestone')):
         grants.every(g=>g.at===null)),'Unmatched party advancement');
   }else valid(!Object.hasOwn(s,'level')&&!b.board?.history.some(c=>c.kind==='milestone'),'Unapproved advancement');
   if(b.board!==null){
     const isolated=b.board.heroBuild&&a.startLevel!==1&&a.campaign==='beacon-watch'&&a.area==='quay'&&a.revision===1&&
       a.encounter?.map?.id==='beacon'&&!a.encounter.victoryFact&&!s.revision&&!b.draft;
     valid(!!a.encounter&&b.board.startSeed===s.seed&&(s.partyBuild?
       b.board.heroClass===s.partyBuild.cls&&Area.canonical(b.board.heroBuild)===Area.canonical(s.partyBuild):
       b.board.heroBuild?isolated:b.board.heroClass==='wizard'),'Unrelated encounter');
     Square.validate(b.area.encounter.map,b.board);
   }
   if(Object.hasOwn(s,'battleSeconds'))valid(a.journey&&b.board&&
     s.battleSeconds===AreaPlay.battleSeconds(b.board),'Inconsistent combat time');
   if(a.encounter?.map.rest){
     const tape=b.board?.history||[],effects=[],actual=[];
     let cut=0;
     for(const h of s.history){
       if(h.action.verb==='battleTime')cut=h.action.revision;
       if(h.region)effects.push([cut,h.region]);
     }
     const rounds=new Set(s.history.filter(h=>h.action.verb==='battleTime').map(h=>h.action.revision));
     cut=0;
     tape.forEach((c,i)=>{
       if(rounds.has(i+1))cut=i+1;
       if(c.kind==='camp'||c.kind==='time')actual.push([cut,c]);
     });
     valid(Area.canonical(effects)===Area.canonical(actual)&&s.lastLong===b.board?.lastLong,'Rest and travel receipts disagree');
     valid(!b.board||AreaPlay.battleSeconds(b.board)===(s.battleSeconds||0),'Missing combat time');
   }
   if(a.encounter?.victoryFact)valid(s.cleared===Square.complete(a.encounter.map,b.board),'Encounter and story disagree');
   if(AreaPlay.tracksParty(a)&&b.board){
     valid(!readerLocked(b)||!s.pending,'Story choice while the map is busy');
     if(!b.board.battle&&b.board.outcome!=='defeat')
       valid(!!s.lostAlly===AreaPlay.lossReady(b.board),'Party and story disagree');
   }
   if(b.reserved){
     const r=b.reserved;
     keys(r,'command result','checkAt');
     if(Object.hasOwn(r,'checkAt'))valid(b.board&&r.checkAt===b.board.revision&&
       b.board.actors[s.actor]?.fatigue&&s.pending?.action.verb==='check','Changed draw boundary');
     else valid(!AreaPlay.requiresCheckBoard(s),'Missing draw boundary');
     valid(s.pending&&['check','draw'].includes(s.pending.action.verb)&&r.command.action.verb==='confirm'&&
       r.command.head===s.revision&&r.command.play===s.play&&r.command.actor===s.actor&&
       (!r.result||r.result.roll.id===r.command.id),'Wrong draw');
   }
   if(b.tacticalDraft!=null){
     const t=b.tacticalDraft;
     keys(t,'actor revision text pending','guided');
     valid(!!b.board&&t.actor===DMTactics.owner(b.board)&&['hero','ally'].includes(t.actor)&&t.revision===b.board.revision&&
        typeof t.text==='string'&&t.text.length<=360&&typeof t.pending==='boolean','Wrong board decision');
     if(Object.hasOwn(t,'guided')){
       valid(t.pending&&t.guided?.text===t.text,'Invalid suggestion');
       const ctx={play:s.play,actor:t.actor,revision:t.revision};
       valid(DMTactics.propose(a.encounter.map,b.board,ctx,{guided:t.guided}).kind==='proposal','Unavailable action');
     }
   }
   if('tacticalLog' in b){
     valid(!!b.board&&Array.isArray(b.tacticalLog)&&b.tacticalLog.length<=b.board.revision);
     let cursor=0;
     for(const e of b.tacticalLog){
       valid(e.version===1&&integer(e.revision,cursor,b.board.revision-1)&&e.receipt.from===e.revision&&
          integer(e.receipt.to,e.revision+1,b.board.revision),'Invalid board receipt');
       cursor=e.receipt.to;
     }
     if(restore&&b.tacticalLog.length)verifyLog(b);
   }
   if(restore){
     const expected=AreaPlay.reconstruct(a,s,b.board);
     valid(Area.canonical(s)===Area.canonical(expected),'Play does not match its history');
   }
   return b;
 }
 function readerLocked(b){
   const s=b.board;
   return !!(s&&(s.battle||s.walk||s.waiting||s.floor!==b.area.encounter.map.entry||s.outcome==='defeat'));
 }
 
 const canonicalTape=t=>Area.canonical(t);
 function verifyLog(b,newPlay=null){
   const map=b.area.encounter.map,out=[];
   let s=Square.create(map,b.play.seed,b.board.heroClass,b.board.heroBuild);
   for(const e of b.tacticalLog){
     while(s.revision<e.revision)s=Square.replayStep(map,s,b.board.history[s.revision]);
     const ctx={play:b.play.play,actor:DMTactics.owner(s),revision:s.revision};
     const proposal=DMTactics.propose(map,s,ctx,e.input);
     const done=DMTactics.resolve(map,s,ctx,proposal,true,b.board.history);
     valid(Area.canonical(e)===Area.canonical(done.evidence),'Changed decision');
     if(newPlay){
       const changed={...ctx,play:newPlay};
       const replacement=DMTactics.propose(map,s,changed,e.input);
       const fresh=DMTactics.resolve(map,s,changed,replacement,true,b.board.history);
       valid(Area.canonical(done.board)===Area.canonical(fresh.board));
       out.push(fresh.evidence);
     }
     s=done.board;
   }
   valid(canonicalTape(s.history)===canonicalTape(b.board.history.slice(0,s.revision)));
   return out;
 }
 function fork(b){
   inspect(b,true);valid(b.play.writer==='app');
   const play=AreaPlay.reconstruct(b.area,{...b.play,play:code()},b.board);
   return inspect({...b,play,...(b.tacticalLog?{tacticalLog:verifyLog(b,play.play)}:{})},true);
 }
 function validate(data,cold=false){
   keys(data,'version active mode slots large still muted');
   valid(data.version===1&&['read','board','shelf','lane'].includes(data.mode)&&
     ['large','still','muted'].every(k=>typeof data[k]==='boolean'));
   valid(Array.isArray(data.slots)&&data.slots.length<=12);
   // A matching board command alone cannot demonstrate a party witnessed
   // the required fact. Rebuild milestone plays on load, not on each write.
   for(const b of data.slots)inspect(b,cold&&!!b.area.heroes?.milestones);
   valid(new Set(data.slots.map(b=>b.play.play)).size===data.slots.length);
   const b=selected(data);
   valid(data.active===null?['lane','shelf'].includes(data.mode):!!b);
   if(data.mode==='board')valid(!!b.board);
   return data;
 }
 // Preserve the legacy representation when it fits. Near the byte limit
 // a short, dense history may need the same packing as a long play.
 // Preserve optional attributes such as witnessed meetings on each receipt.
 function compact(slot,force=false){
   const p=slot.play;
   if(p.history.length<=3000&&(!force||!p.history.length))return slot;
   const rows=p.history.map((entry,i)=>{
     const {id,body,action,actor,turn,words,audience,line,...rest}=entry;
     valid(turn===i+1&&typeof id==='string'&&typeof body==='string'&&
       typeof words==='string'&&Array.isArray(audience)&&typeof line==='string'&&
       ['hero','ally'].includes(actor)&&action&&typeof action==='object','Incomplete history');
     const row=[id===p.play+'-'+i?null:id,body,action,actor,audience,
       words===action.text?null:words,line];
     if(Object.keys(rest).length)row.push(rest);
     return row;
   });
   return {...slot,play:{...p,history:{format:1,rows}}};
 }
 function expand(slot){
   const p=slot.play,h=p.history;
   if(Array.isArray(h))return slot;
   keys(h,'format rows');
   valid(h.format===1&&Array.isArray(h.rows)&&h.rows.length<=Area.maxHistory);
   const history=h.rows.map((row,i)=>{
     valid(Array.isArray(row)&&(row.length===7||row.length===8));
     const [id,body,action,actor,audience,words,line,extra={}]=row;
     valid(extra&&typeof extra==='object'&&!Array.isArray(extra));
     return {...extra,id:id??p.play+'-'+i,body,action,actor,turn:i+1,words:words??action.text,audience,line};
   });
   return {...slot,play:{...p,history}};
 }
 function decode(raw){
   const o=parse(raw,limit,55);
   // A well-formed file written by a newer app should never become the
   // writable "bad" half of an older reader's recovery pair.
   if(o?.version>1||o?.payload?.version>7||Array.isArray(o?.payload?.slots)&&
      o.payload.slots.some(b=>b?.play?.version>1||b?.play?.history?.format>1))
     throw Object.assign(Error('Newer save format'),{newer:true});
   keys(o,'version generation previous payload checksum');
   valid(o.version===1&&integer(o.generation)&&typeof o.previous==='string'&&
     hash(JSON.stringify([o.generation,o.previous,o.payload]))===o.checksum);
   if([2,3,4,5,6,7].includes(o.payload.version))o.payload.version=1;
   o.payload.slots=o.payload.slots.map(expand);
   validate(o.payload,true);
   return o;
 }
 function open(disk=storage()){
   const read=i=>{const s=disk.read(i);valid(typeof s==='string','Storage unavailable');return s};
   let raw=[read(0),read(1)];
   const slots=raw.map(x=>{try{return x?decode(x):null}catch(e){if(e.newer)throw e;return null}});
   valid(!raw.some(Boolean)||slots.some(Boolean),'No readable save');
   const slot=(slots[1]?.generation||0)>(slots[0]?.generation||0)?1:0;
   let latest=slots[slot],i=slot,stale=false;
   const parent=slots[1-slot];
   if(parent)valid(latest.generation===parent.generation+1&&latest.previous===parent.checksum,'Save conflict');
   let data=Area.freeze(latest?.payload||empty()),used=size(raw[i]);
   return {
     recovered:raw.some((v,j)=>v&&!slots[j]),
     get data(){return data},
     get current(){return selected(data)},
     get bytes(){return used},
     // Compute on demand from the actual generation, including compact rows.
     sizes(){return latest?JSON.parse(raw[i]).payload.slots.map(b=>size(JSON.stringify(b))):[]},
     get revision(){return latest?.generation||0},
     commit(next){
       valid(!stale,'Reopen the save');
       if(next===data)return;
       validate(next);
       const generation=(latest?.generation||0)+1,previous=latest?.checksum||'',payload={...next,slots:next.slots.map(b=>compact(b))};
       if(next.slots.some(b=>b.play.partyBuild||b.area.heroes||b.area.encounter?.map.floors.some(f=>f.heights||f.silence)||
         [b.area.encounter?.map.encounter,...(b.area.encounter?.map.encounters||[])].some(e=>e&&(e.surprised||e.pickup||e.template==='rune-armor'))||
         b.board?.history.some(c=>c.initiative===2||c.medicine===2)||b.play.history.some(h=>h.action.version===2)))payload.version=2;
       if(next.slots.some(b=>b.reserved?.checkAt||b.play.history.some(h=>h.checkAt)))payload.version=3;
       if(next.slots.some(b=>b.area.encounter?.map.rest||Object.hasOwn(b.play,'battleSeconds')))payload.version=4;
       if(next.slots.some(b=>b.area.encounter?.map.floors.some(f=>Object.hasOwn(f,'furnishings'))))payload.version=5;
       if(next.slots.some(b=>b.area.journey?.settlements))payload.version=6;
       // Older readers reject the area policy even if this play uses presets.
       if(next.slots.some(b=>b.area.startLevel===1&&b.area.heroes))payload.version=7;
       // Reserve before the first draw write, without peeking at the result.
       // A result can add an escaped 400-unit fact, two 128-unit command
       // IDs, 32 cancelled schedule IDs, the roll and the new receipt.
       const reserve=next.slots.some(b=>b.reserved&&!b.reserved.result)?8192:0;
       const encode=()=>({version:1,generation,previous,payload,
         checksum:hash(JSON.stringify([generation,previous,payload]))});
       let candidate=encode(),body=JSON.stringify(candidate),cost=size(body);
       if(cost+reserve>limit){
         payload.slots=next.slots.map(b=>compact(b,true));
         candidate=encode();body=JSON.stringify(candidate);cost=size(body);
       }
       valid(cost+reserve<=limit,'Save too large');
       const j=latest?1-i:0;
       try{
         valid(read(0)===raw[0]&&read(1)===raw[1]&&disk.write(j,raw,body),'Could not commit');
         valid(read(j)===body&&read(1-j)===raw[1-j],'Save readback failed');
       }catch(e){stale=true;throw e}
       raw[j]=body;i=j;used=cost;data=Area.freeze(next);latest={generation,checksum:candidate.checksum};this.recovered=false;
     },
   };
 }
 // A content revision is a new branch. Recreate earned outcomes from the
 // same seed and reject reinterpretation of any previously committed choice.
 function revise(b,raw){
   inspect(b,true);
   const a=b.area,s=b.play,d=s.partyBuild,old=d?.custom;
   valid(old&&!PlayerContent.independent(old)&&!s.pending&&!s.trip&&!b.reserved&&s.writer==='app'&&
     !b.tacticalDraft&&!b.draft&&!readerLocked(b)&&!b.tacticalLog?.length,'Finish the current action first');
   const pack=PlayerContent.read(raw);
   valid(!PlayerContent.independent(pack)&&pack.id===old.id&&pack.revision>old.revision,'Expected a newer edition');
   const ids=o=>Object.fromEntries(o.options.map(x=>[x.kind,x.id]));
   const custom=PlayerContent.select(pack,d.cls,ids(old));
   valid(custom&&Area.canonical(ids(old))===Area.canonical(ids(custom)),'A selected option was removed');
   const partyBuild={...d,custom};
   let board=null;
   if(b.board){
     const map=a.encounter.map;
     board=Square.create(map,s.seed,d.cls,partyBuild);
     for(const h of b.board.history)board=Square.replayStep(map,board,h);
     const progress=x=>{
       const y=Area.copy(x);delete y.heroBuild;delete y.actors.hero.custom;
       if(!y.encounters){delete y.actors.hero.hp;delete y.actors.hero.inventory}
       return Area.canonical(y);
     };
     valid(progress(board)===progress(b.board),'Prior map outcomes changed');
   }
   const play=AreaPlay.reconstruct(a,{...s,partyBuild},board);
   const history=({partyBuild,play,...rest})=>Area.canonical(rest);
   valid(history(play)===history(s),'Prior choices changed');
   return fork({...b,play,board});
 }
 function upgrade(slot,a){
   valid(!slot.reserved);Area.replace(slot.area,a);
   const state=AreaPlay.reconstruct(a,slot.play,slot.board);
   valid(Area.canonical(state.pending)===Area.canonical(slot.play.pending),'Pending choice changed');
   return inspect({...slot,area:a,play:state});
 }
 const bytes=s=>new TextEncoder().encode(s);
 const base=b=>{
   let r='';const v=new Uint8Array(b);
   for(let i=0;i<v.length;i+=16384)r+=String.fromCharCode(...v.subarray(i,i+16384));
   return btoa(r);
 };
 const binary=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
 // A nearly full vault can still exceed the file picker's cap after base64.
 // Only such backups use gzip. Bound expansion before parsing untrusted input.
 async function transfer(input,Codec){
   const reader=new Blob([input]).stream().pipeThrough(new Codec('gzip')).getReader();
   const parts=[];let length=0;
   try{
     for(;;){
       const {done,value}=await reader.read();
       if(done)break;
       length+=value.length;valid(length<=limit,'Backup too large');
       parts.push(value);
     }
   }finally{await reader.cancel().catch(()=>{})}
   const output=new Uint8Array(length);let at=0;
   for(const part of parts){output.set(part,at);at+=part.length}
   return output;
 }
 async function derive(pass,salt){
   valid(typeof pass==='string'&&pass.length>=12&&pass.length<=256);
   const k=await crypto.subtle.importKey('raw',bytes(pass),'PBKDF2',false,['deriveKey']);
   return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},k,
     {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 function field(text){
   valid(typeof text==='string'&&text.length>0&&text.length%4===0,'Invalid backup data');
   const value=binary(text);
   valid(base(value)===text,'Invalid backup data');
   return value;
 }
 function legacy(doc){
   keys(doc,'backup salt iv data');
   valid(doc.backup===1||doc.backup===2,'Unsupported backup');
   const salt=field(doc.salt),iv=field(doc.iv),cipher=field(doc.data);
   valid(salt.length===16&&iv.length===12&&cipher.length>64,'Incomplete backup');
   return {salt,iv,cipher};
 }
 // Only a structurally valid, older encrypted envelope can request a password.
 // Authentication of its ciphertext still requires the original passphrase.
 function needsPassword(raw){
   try{legacy(parse(raw,limit,3));return true}catch{return false}
 }
 // Version 3 is portable and readable by anyone holding the file. Its digest
 // detects accidental corruption. Gameplay validation always replays the save.
 async function unpack(doc){
   keys(doc,'backup encoding data checksum');
   valid(doc.backup===3&&(doc.encoding==='base64'||doc.encoding==='gzip')&&
     typeof doc.data==='string'&&hash(doc.encoding+'\n'+doc.data)===doc.checksum,'Damaged backup');
   const input=field(doc.data);
   return doc.encoding==='gzip'?transfer(input,DecompressionStream):input;
 }
 async function backup(slot,pass){
   valid(!slot.reserved&&slot.play.writer==='app');inspect(slot,true);
   const serialize=force=>{
     const {area,...saved}=compact(slot,force);
     return bytes(JSON.stringify({digest:area.digest,...saved}));
   };
   let raw=serialize(false);
   // Prefer the smaller gzip export where supported. Older WebViews
   // may still fit the base64 envelope after lossless row packing.
   const gzip=globalThis.CompressionStream&&globalThis.DecompressionStream;
   if(raw.length>limit||(!gzip&&raw.length*4/3+160>limit))raw=serialize(true);
   valid(raw.length<=limit,'Backup too large');
   const compressed=raw.length*4/3+160>limit;
   if(compressed)valid(gzip,'Backup too large');
   const input=compressed?await transfer(raw,CompressionStream):raw;
   if(pass===undefined){
     const encoding=compressed?'gzip':'base64',data=base(input);
     const result=JSON.stringify({backup:3,encoding,data,checksum:hash(encoding+'\n'+data)});
     valid(size(result)<=limit,'Backup too large');
     const checked=await unpack(JSON.parse(result));
     valid(checked.length===raw.length&&checked.every((v,i)=>v===raw[i]),'Backup check failed');
     return result;
   }
   const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
   const key=await derive(pass,salt);
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,input);
   const result=JSON.stringify({backup:compressed?2:1,salt:base(salt),iv:base(iv),data:base(cipher)});
   valid(size(result)<=limit,'Backup too large');
   const decrypted=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,binary(JSON.parse(result).data)));
   const checked=compressed?await transfer(decrypted,DecompressionStream):decrypted;
   valid(checked.length===raw.length&&checked.every((v,i)=>v===raw[i]),'Backup check failed');
   return result;
 }
 async function restore(raw,pass,areas){
   const doc=parse(raw,limit,3);
   let data;
   if(doc.backup===3)data=await unpack(doc);
   else{
     const {salt,iv,cipher}=legacy(doc);
     const decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv},await derive(pass,salt),cipher);
     data=doc.backup===2?await transfer(decrypted,DecompressionStream):decrypted;
   }
   const b=parse(new TextDecoder('utf8',{fatal:true}).decode(data),limit,48);
   keys(b,'digest play board draft','tacticalDraft tacticalLog');
   const area=areas.find(a=>a.digest===b.digest);
   valid(area,'Missing content');
   const {digest,...saved}=b;
   valid(saved.play.writer==='app');
   return inspect(expand({area,...saved}),true);
 }
 throw Error('Retired area board. Original vault and backups require a compatible reader.');
})();
