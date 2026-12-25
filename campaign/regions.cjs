// Compile reviewed, adjacent area documents locally. The reader receives
// one closed set of namespaced IDs. Paths never belong in the result.
'use strict';
const fs=require('node:fs');
const {Area}=require('./game-runtime.cjs');
const {valid,keys,id}=Area;
const groups=['places','people','items','routes','facts','events'];
function compose(spec,regions){
 keys(spec,'campaign area title revision entry bridges','entryPlace timebase');
 const aliases=Object.keys(regions).sort();
 valid(aliases.length>=2&&aliases.length<=32&&aliases.every(id)&&aliases.includes(spec.entry),'Bad region set');
 const src=new Map(aliases.map(k=>[k,Area.read(regions[k])]));
 const first=src.get(spec.entry),level=first.startLevel||5;
 const modeled=!!first.rooms;
 valid([...src.values()].every(a=>!!a.rooms===modeled),'All regions need compatible staging');
 // Merging elapsed-time narratives is never implicit. The author must
 // designate all timed announcements as shared world events at one origin.
 const timed=[...src.values()].some(a=>a.journey);
 valid(!('timebase' in spec)||spec.timebase==='global-seconds','Unrecognized world clock');
 valid(!timed||spec.timebase==='global-seconds','A shared elapsed-time policy is required');
 function ref(prefix,local){
   const qualified=prefix+'.'+local;
   valid(src.has(prefix)&&id(local)&&id(qualified),'Invalid cross-region ID');
   return qualified;
 }
 const named=pair=>{valid(Array.isArray(pair)&&pair.length===2,'Invalid endpoint');return ref(...pair)};
 const out={format:1,campaign:spec.campaign,area:spec.area,title:spec.title,revision:spec.revision,rules:first.rules,
   entry:ref(spec.entry,spec.entryPlace||first.entry),startLevel:level,clock:null};
 for(const g of groups)out[g]=[];
 const seen=new Set();
 for(const [alias,r] of src){
   valid(!seen.has(r.digest),'Duplicate revision');
   seen.add(r.digest);
   valid((r.startLevel||5)===level&&r.rules===first.rules,'Incompatible rules');
   valid(r.clock===null,'A crossing needs an authored clock policy');
   if(r.encounter){
     valid(!out.encounter,'This reader supports one measured encounter per play');
     out.encounter={...r.encounter,at:ref(alias,r.encounter.at)};
     if(r.encounter.victoryFact)out.encounter.victoryFact=ref(alias,r.encounter.victoryFact);
   }
   // Preserve the author's first-match order. Only story references cross
   // the boundary. Dialogue, flags and the board's local IDs stay unchanged.
   function qualify(value,fields){
     const row={...value};
     for(const k of fields)if(Object.hasOwn(row,k))row[k]=ref(alias,row[k]);
     for(const k of ['needs','knows','results'])if(Object.hasOwn(row,k))row[k]=row[k].map(s=>ref(alias,s));
     return row;
   }
   if(r.rooms){
     out.rooms??=[];
     for(const room of r.rooms){
       const row=qualify(room,['place','region']);
       row.exits=room.exits.map(x=>qualify(x,['route']));
       out.rooms.push(row);
     }
   }
   if(r.journey){
     out.journey??={legs:[],events:[]};
     for(const x of r.journey.legs)out.journey.legs.push(qualify(x,['route','fare']));
     for(const event of r.journey.events){
       const row=qualify(event,['id']);
       if(event.shut)row.shut=event.shut.map(route=>ref(alias,route));
       out.journey.events.push(row);
     }
   }
   if(r.guidance){
     out.guidance??=[];
     for(const hint of r.guidance)out.guidance.push(qualify(hint,['at','holding','attempted']));
   }
   for(const g of groups)for(const value of r[g]){
     const row=qualify(value,['id','at','from','to','person','item','fact']);
     if(row.reactions)row.reactions=row.reactions.map(rule=>qualify(rule,['shown','ending']));
     out[g].push(row);
   }
 }
 valid(Array.isArray(spec.bridges)&&spec.bridges.length>0,'No reviewed boundaries');
 const crossings=new Set();
 for(const [i,b] of spec.bridges.entries()){
   keys(b,'from to label back','needs landings travel');
   const from=named(b.from),to=named(b.to);
   valid(b.from[0]!==b.to[0]&&!crossings.has(from+'>'+to),'Duplicate or internal bridge');
   crossings.add(from+'>'+to);
   if(b.back!==null){valid(!crossings.has(to+'>'+from),'Duplicate return');crossings.add(to+'>'+from)}
   const edge={id:'link.'+(i+1),from,to,label:b.label,back:b.back};
   if(Object.hasOwn(b,'needs'))edge.needs=b.needs.map(named);
   if(modeled){
     valid(Array.isArray(b.landings)&&b.landings.length===2,'Bridge needs both landings');
     for(const [n,p] of [from,to].entries()){
       const room=out.rooms.find(x=>x.place===p);
       valid(room,'Unmatched bridge landing');
       keys(b.landings[n],'from via');
       room.exits.push({route:edge.id,...b.landings[n]});
     }
   }else valid(!('landings' in b),'No room for bridge landing');
   if('travel' in b){
     valid(spec.timebase==='global-seconds','A shared elapsed-time policy is required');
     keys(b.travel,'mode amount unit','feet');
     out.journey??={legs:[],events:[]};
     out.journey.legs.push({route:edge.id,...b.travel});
   }
   out.routes.push(edge);
 }
 const result=Area.pack(out);Area.read(result);return result;
}
module.exports={compose};
if(require.main===module){
 try{
   const [manifest,...files]=process.argv.slice(2);
   const r=Object.create(null);
   for(const part of files){
     const i=part.indexOf('='),k=part.slice(0,i);
     valid(i>0&&id(k)&&!Object.hasOwn(r,k));r[k]=fs.readFileSync(part.slice(i+1),'utf8');
   }
   process.stdout.write(compose(Area.parse(fs.readFileSync(manifest,'utf8')),r)+'\n');
 }catch{console.error('Region compile refused. Check the reviewed handoff and pinned input documents.');process.exitCode=1}
}
