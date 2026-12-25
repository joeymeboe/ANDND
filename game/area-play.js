const AreaPlay=(()=>{
 'use strict';
 const {valid,keys,plain,copy,integer,canonical,hash}=Area;
 const actors=['hero','ally'],names={hero:'Elara',ally:'Rowan'};
 const other=k=>k==='hero'?'ally':'hero';
 const editor=version=>version===2?Characters.creator2:version===1?Characters.creator:null;
 const classOf=(k,s)=>k==='hero'?(s.partyBuild?.cls||'wizard'):s.partyBuild?.creator?
   s.partyBuild.ally.cls:s.partyBuild?.cls==='fighter'?'wizard':'fighter';
 function nameOf(s,k){
   if(!s.partyBuild)return names[k];
   if(k==='hero')return s.partyBuild.name;
   if(s.partyBuild.creator)return s.partyBuild.ally.name;
   const ally=classOf(k,s)==='fighter'?names.ally:names.hero;
   return ally===s.partyBuild.name?'Nell':ally;
 }
 function character(a,k,s){
   valid(actors.includes(k));
   if(s.partyBuild?.creator||a.heroes?.creator){
     valid(editor(a.heroes?.creator)&&a.heroes.creator===s.partyBuild?.creator);
     return editor(a.heroes.creator).members(s.partyBuild)[k];
   }
   const cls=classOf(k,s),draft=k==='hero'&&s.partyBuild;
   let actor=a.startLevel===1?
     (draft?Characters.starting(draft,k):Characters.intro(cls,k)):
     Characters.create(draft||Characters.defaults(cls),k);
   if(a.heroes?.milestones){
     valid(integer(s.level,1,1+a.heroes.milestones.length));
     while(actor.level<s.level)actor=Characters.advanceEarly(actor);
   }
   if(k==='ally'&&s.partyBuild)actor.name=nameOf(s,k);
   return actor;
 }
 // These two published adventures predate the optional party policy.
 const openParty=['555a935f037a7d99ebfe5fa8f344043bb7a0194b3d1095a217a15556aa9b0808',
   'd916f9f3c98c5a41b4c944027fb6c889d0ca846a3e9d9dcc0279aadbccf39a46'];
 function canBuild(a,d,values={}){
   if(!d)return false;
   try{
     if(Object.hasOwn(d,'creator')||a.heroes?.creator){
       if(a.startLevel!==1||!editor(a.heroes?.creator)||a.heroes.creator!==d.creator)return false;
       const party=editor(d.creator).members(d,values);
       return actors.every(id=>a.heroes.classes.includes(party[id].cls));
     }
     keys(d,'cls name origin background scores skills kit prepared','custom');
     if(a.startLevel===1){
       if(Object.hasOwn(d,'custom')||!a.heroes?.classes.includes(d.cls)||a.heroes.packs.length)return false;
       Characters.starting(copy(d),'hero');
       return true;
     }
     if(!a.encounter?.map.encounters)return false;
     Characters.create(copy(d),'hero');
     const c=d.custom;
     return openParty.includes(a.digest)||!!(a.heroes?.classes.includes(d.cls)&&(!c||
       a.heroes.packs.some(p=>p.id===c.id&&p.revision===c.revision&&p.digest===hash(canonical(c)))));
   }catch{return false}
 }
 const find=(a,g,id)=>a[g].find(r=>r.id===id);
 const has=(s,k,f)=>s.known[k].includes(f);
 // Legacy single-map trials did not record party losses in the reader.
 const tracksParty=a=>!!(a.encounter&&(a.encounter.map.encounters||a.startLevel===1&&a.heroes));
 // A party change is final only after the encounter has resolved.
 const lossReady=b=>!!b&&!b.battle&&b.actors.ally.dead&&b.outcome!=='defeat'&&b.actors.hero.hp>0;
 
 // A receipt created before living-witness filtering retains its original
 // command and audience. Every fresh ending or clock update uses the living party.
 const afterLoss=(s,x)=>s.lostAlly&&(['advance','ring'].includes(x.verb)||x.verb==='confirm'&&
   ['advance','finish','ring'].includes(s.pending?.action.verb));
 
 function recorded(a,s,action,id){
   return {campaign:a.campaign,digest:a.digest,play:s.play,writer:s.writer,epoch:s.epoch,actor:s.actor,head:s.revision,id,action};
 }
 const permitted=(e,s,k)=>(e.needs||[]).every(f=>has(s,k,f));
 // Authored reactions match committed observations, never a draft or a fact
 // passed along by a different traveler. Earlier rows have higher priority.
 function reaction(person,s,k){
   if(!person.reactions)return null;
   const said=s.memory.filter(m=>m.by===k&&m.to===person.id).at(-1)?.text;
   return person.reactions.find(r=>
     (!r.heard||r.heard===said)&&
     (!r.met||s.history.some(h=>h.actor===k&&h.met===person.id))&&
     (!r.shown||s.history.some(h=>h.actor===k&&h.shown===r.shown))&&
     (!r.returned||s.history.some(h=>h.action.verb==='victory'&&h.audience.includes(k)))&&
     (!r.ending||s.ending===r.ending));
 }
 function hint(a,s,k){
   if(!a.guidance||s.pending||s.ending)return null;
   if(!s.lostAlly&&s.cleared&&a.encounter?.victoryFact&&!has(s,k,a.encounter.victoryFact))
     return 'Switch to '+nameOf(s,other(k))+' for their account of the journey.';
   return a.guidance.find(row=>row.at===s.at[k]&&permitted(row,s,k)&&
     (!row.holding||s.owners[row.holding]===k)&&
     (!row.attempted||s.attempts.includes(k+'/'+row.attempted)))?.text;
 }
 const room=(a,place)=>a.rooms.find(x=>x.place===place);
 const legFor=(a,route)=>a.journey?.legs.find(x=>x.route===route);
 
 // Pure, exact clock projection shared by the travel writer and other time
 // consumers. An equal-time batch is always settled together, ordered by ID.
 function timeline(journey,start,seconds){
   valid(integer(start,0,Number.MAX_SAFE_INTEGER)&&integer(seconds,0,31536000)&&Number.isSafeInteger(start+seconds));
   const events=journey.events.filter(e=>e.at>start&&e.at<=start+seconds)
     .sort((a,b)=>a.at-b.at||(a.id<b.id?-1:1));
   const end=events.find(e=>e.stop)?.at??start+seconds;
   return {elapsed:end,remaining:start+seconds-end,due:events.filter(e=>e.at<=end)};
 }
 const battleSeconds=b=>b.effects.reduce((t,e)=>t+e.round*6+e.hours*3600,
   b.battle?(b.battle.round-1)*6:0);
 // A saved clock entry names one resolved board transition. Rebuild the
 // boundaries once per tape on import. Never take the duration from a caller.
 const timings=new WeakMap();
 function clockAt(map,board,revision){
   const identity=canonical([map,board]);
   let cached=timings.get(board);
   if(cached?.identity!==identity){
     Square.validate(map,board);
     const records=new Map();
     let q=Square.create(map,board.startSeed,board.heroClass,board.heroBuild),before=0;
     for(const command of board.history){
       q=Square.replayStep(map,q,command);
       const after=battleSeconds(q);
       if(after>before)records.set(q.revision,{before,after,seen:q.members.filter(k=>q.actors[k].hp>0)});
       before=after;
     }
     cached={identity,records};timings.set(board,cached);
   }
   return cached.records.get(revision);
 }
 
 // This is knowledge of a place, never permission to enter it. Only
 // explicit public landmarks in a reviewed hero's own settlement qualify.
 const familiarAt=8*3600;
 const townAt=(a,s,k)=>k==='hero'&&s.partyBuild?.cls==='pugilist'&&
   a.journey?.settlements?.find(t=>t.places.includes(s.at.hero));
 const timeSpent=(s,town)=>s.carousing?.find(r=>r.town===town.id)?.seconds||0;
 const lightRests=['socialRest','shadowRest','sparRest'];
 const duration=seconds=>[Math.floor(seconds/3600)+' h',Math.floor(seconds/60)%60+' m',seconds%60+' s']
   .filter(v=>!v.startsWith('0 ')).join(' ')||'0 s';
 const meetTime=(s,town,id)=>Math.min(id==='hour'?3600:familiarAt,familiarAt-timeSpent(s,town));
 
 
 function speaker(a,s,key){
   const who=find(a,'people',key);
   valid(who,'Unknown speaker');
   return {name:who.name,location:find(a,'places',who.at).name,text:who.text,
     knowledge:a.facts.filter(f=>f.knows.includes(key)).map(f=>f.text),
     memories:s.memory.filter(m=>m.to===key).map(m=>({who:nameOf(s,m.by),words:m.text,turn:m.turn}))};
 }
 // Never reveal a route from a landmark name. Hints can only reuse a
 // currently offered exit with a public destination in this settlement.
 function wayfinding(a,s,magical=false){
   valid(typeof magical==='boolean');
   const town=townAt(a,s,s.actor);
   if(!town||s.trip&&!s.trip.activity&&!s.trip.camp)return null;
   const seconds=timeSpent(s,town),familiar=seconds>=familiarAt;
   const local={name:town.name,progress:duration(seconds),familiar,
     preventsGettingLost:familiar&&!magical,places:[],directions:[]};
   if(familiar){
     local.places=town.public.map(id=>find(a,'places',id).name);
     if(!magical)for(const o of options(a,s)){
       if(o.verb!=='go')continue;
       const r=find(a,'routes',o.id),to=r.from===s.at.hero?r.to:r.from;
       if(town.public.includes(to))local.directions.push({place:find(a,'places',to).name,label:o.label});
     }
   }
   return local;
 }
 
 // A later fight cannot change an earlier check. Recreate the board at
 // the recorded boundary for affected checks only. Old receipts did not
 // consult the board, even when the actor had returned with exhaustion.
 function replay(a,s,h,board){return replayEntry(a,s,h,board,null)}
 // Only a whole restore owns a fresh history. Never reuse a caller's array
 // or permit a caller to supply the duplicate check used by the live writer.
 function reconstruct(a,saved,board){
   const restore={ids:new Set(),snapshot:null};
   let prior=create(a,{play:saved.play,seed:saved.seed,rng:saved.rng,partyBuild:saved.partyBuild});
   valid(Array.isArray(saved.history)&&saved.history.length<=Area.maxHistory);
   for(const h of saved.history){
     prior=replayEntry(a,prior,h,board,restore);
     valid(prior.history.at(-1).line===h.line,'A past decision changed');
   }
   return prior;
 }
 function replayEntry(a,s,h,board,restore){
   let snapshot=board;
   const check=Object.hasOwn(h,'checkAt'),boundary=check?h.checkAt:h.milestone?.at;
   if(check||boundary!=null){
     valid(board&&integer(boundary,check?1:0,board.revision)&&
       (check?a.encounter?.map.encounters:a.heroes?.milestones),'Invalid board boundary');
     if(board.revision!==boundary){
       const map=a.encounter.map;
       // Preview and confirmation usually share a boundary. Reuse only a
       // prefix rebuilt from this board during this one reconstruction.
       snapshot=restore?.snapshot;
       if(!snapshot||snapshot.revision>boundary)
         snapshot=Square.create(map,s.seed,classOf('hero',s),s.partyBuild);
       for(let i=snapshot.revision;i<boundary;i++)snapshot=Square.replayStep(map,snapshot,board.history[i]);
       if(restore)restore.snapshot=snapshot;
     }
   }else if(!['loss','victory','battleTime'].includes(h.action.verb))snapshot=null;
   const next=applyEntry(a,s,recorded(a,s,h.action,h.id),snapshot,restore?.ids);
   valid(next.history.at(-1).checkAt===h.checkAt,'Changed condition boundary');
   if(h.milestone||next.history.at(-1).milestone)
     valid(canonical(next.history.at(-1).milestone)===canonical(h.milestone),'Changed level boundary');
   return next;
 }
 // Handoffs change ownership but leave the original check preview in force.
 // Older previews have no board stamp and may still have a reserved single die.
 function requiresCheckBoard(s){
   if(s.pending?.action.verb!=='check')return false;
   for(let i=s.history.length-1;i>=0;i--){
     const h=s.history[i];
     if(h.action.verb!=='handoff')return Object.hasOwn(h,'checkAt');
   }
   return false;
 }
 
 
 throw Error('Retired Area gameplay');
})();
