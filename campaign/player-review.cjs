// Desktop-only comparison. A source index describes the authoring backlog.
// It cannot grant an option to an actor. Only the reviewed player pack can.
'use strict';
const {createHash}=require('node:crypto');
const sha=s=>createHash('sha256').update(s).digest('hex');
// Preserve the archived row judgments. Anyone rewriting a status, a source
// location, or a dependency must review a new index, even for the same pack.
const reviewed=new Map([['pugilist@35','97524f481e94fa54a3a72b9f9f9a8ca5c11adb10833fa00d47047e5b0e8c5e22']]);
function review(A,P,C,text,index){
 const pack=P.read(text),trace=A.parse(index,512*1024,16);
 const requireMatch=ok=>{if(!ok)throw Error('Source review mismatch')};
 const same=(left,right)=>A.canonical(left)===A.canonical(right);
 const level=n=>Number.isSafeInteger(n)&&n>=1&&n<=20;
 requireMatch(P.independent(pack)&&trace.packHash===sha(text)&&trace.sourceHash===pack.digest&&
   trace.revision===pack.revision&&trace.edition===pack.edition);
 requireMatch(reviewed.get(pack.id+'@'+pack.revision)===sha(A.canonical(trace)));
 const [base,specialty]=pack.options;
 requireMatch(base.kind==='class'&&specialty.kind==='subclass'&&specialty.parent===base.id);
 requireMatch(Array.isArray(trace.clubs)&&trace.clubs.length&&Array.isArray(trace.rows)&&
   trace.rows.length>0&&trace.rows.length<=1024&&trace.progression.length===20);
 const enabled=trace.clubs.filter(c=>c.enabled);
 requireMatch(enabled.length===1&&enabled[0].title===specialty.name&&enabled[0].page===specialty.page);
 const rows=new Map(),clubs=new Map();
 for(const [list,map] of [[trace.rows,rows],[trace.clubs,clubs]]){
   for(const entry of list){
     requireMatch(A.plain(entry.id,128)&&entry.id!=='base'&&!rows.has(entry.id)&&!clubs.has(entry.id)&&level(entry.firstLevel));
     if(map===clubs)requireMatch(typeof entry.enabled==='boolean');
     else requireMatch(['trial','partial','unsupported'].includes(entry.status));
     map.set(entry.id,entry);
   }
 }
 const grants=trace.progression.map(()=>[]),links=new Map();
 for(const e of [...rows.values(),...clubs.values()]){
   let item=e,club=null;
   const seen=new Set();
   while(item){
     requireMatch(!seen.has(item.id));seen.add(item.id);
     if(clubs.has(item.id)){requireMatch(!club);club=item.id}
     if(item.requires==='base')break;
     const parent=rows.get(item.requires)||clubs.get(item.requires);
     requireMatch(parent&&parent.firstLevel<=item.firstLevel);
     item=parent;
   }
   if(clubs.has(e.id))continue;
   links.set(e.id,club);
   const starts=[e.firstLevel,...(e.alsoAt||[])];
   for(const [i,n] of starts.entries()){
     requireMatch(level(n)&&(!i||n>starts[i-1]));
     grants[n-1].push(e.id);
   }
 }
 const table=trace.progression,active=[];
 for(const [i,step] of table.entries()){
   const n=i+1;
   requireMatch(step.level===n&&same(base.progression[i],[n,step.proficiency,step.die,step.points])&&
     same(grants[i],step.grants)&&['start','award required','table only'].includes(step.gate));
   if(step.gate!=='table only')active.push(n);
 }
 // Confirm which levels the executable class actually emits. Never infer
 // playability or full feature support from a numeric advancement row.
 const first=C.create(C.defaults(pack.id,pack)),earned=C.levelUp(first);
 requireMatch(same(active,[first.level,earned.level])&&same(active,trace.activeLevels)&&
   table[first.level-1].gate==='start'&&table[earned.level-1].gate==='award required');
 const outcomes=[];
 for(const club of clubs.values()){
   const tally={trial:0,partial:0,unsupported:0};
   const byLevel=[];
   for(const [i,ids] of grants.entries()){
     const n=i+1,newAt={trial:0,partial:0,unsupported:0};
     for(const id of ids){
       if(links.get(id)&&links.get(id)!==club.id)continue;
       const status=rows.get(id).status;
       tally[status]++;newAt[status]++;
     }
     const gate=club.enabled&&n>=club.firstLevel?table[i].gate:'table only';
     byLevel.push({level:n,gate,newAt,cumulative:{...tally}});
   }
   outcomes.push({included:club.enabled,byLevel});
 }
 // Count distinct source rows, separately from repeated grant occurrences.
 // The historical presets remain a separate list. Check every named 2014
 // tool as both an owned choice and an independently selected proficiency.
 // The Wharf trial covers timed activity, legal landmarks and the
 // ordinary/magical distinction. No general city catalogue is implied.
 const changes=new Map([['tools','trial'],['start-tool','trial'],['start-pack','trial'],['core-3-55','partial'],
   ['core-3-33','trial'],
   ['weapons','partial'],['core-3-30','trial']]);
 // This is a trial verdict for the nine reviewed starting choices only.
 // A carried item outside that list cannot silently grant a class action.
 const eligible=['club','dagger','handaxe','javelin','hammer','mace','quarterstaff','sickle','spear'];
 for(const item of Object.keys(C.study.starters)){
   const kit=C.study.kitId('explorer','dice','dice',item);
   requireMatch(C.study.classItem(kit)===(eligible.includes(item)?item:null));
 }
 const choices=C.options(pack.id,first.background,pack);
 const kits=Object.keys(choices.kits).map(key=>C.study.kitChoices[key]);
 requireMatch(choices.scores.length===21&&kits.length===18&&
   new Set(kits.map(k=>k.pack)).size===2&&new Set(kits.map(k=>k.training)).size===3);
 const sets=Object.keys(C.study.toolTypes);
 requireMatch(sets.length===22&&Object.keys(C.study.starters).length===15);
 for(const [i,tool] of sets.entries()){
   for(const training of [tool,sets[(i+1)%sets.length]]){
     const kit=C.study.kitId('explorer',tool,training);
     const set=C.toolSet(C.create({...C.defaults(pack.id,pack),kit}));
     requireMatch(set.tool===tool&&set.training===training&&set.trained===(tool===training));
   }
 }
 const counts=()=>({trial:0,partial:0,unsupported:0});
 const current={all:counts(),selected:counts(),throughEarnedLevel:counts(),unresolvedByOwner:{}};
 for(const row of rows.values()){
   const status=changes.get(row.id)||row.status;
   current.all[status]++;
   if(links.get(row.id)&&links.get(row.id)!==enabled[0].id)continue;
   current.selected[status]++;
   if(row.firstLevel>earned.level)continue;
   current.throughEarnedLevel[status]++;
   if(status!=='trial')for(const id of row.owners)
     current.unresolvedByOwner[id]=(current.unresolvedByOwner[id]||0)+1;
 }
 return {format:1,revision:pack.revision,stages:active,rows:rows.size,paths:outcomes,current,
   allRowsMarkedTrial:outcomes.every(c=>c.byLevel.every(x=>x.cumulative.partial+x.cumulative.unsupported===0))};
}
module.exports={review};
