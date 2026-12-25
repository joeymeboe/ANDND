// One bounded document contract for preparation, browser and Android.
// Imported text is inert. Keep diagnostics with paths in the authoring tools only.
const Area=(()=>{
 'use strict';
 const encoder=new TextEncoder();
 const size=text=>encoder.encode(text).length;
 const valid=(ok,why='Invalid area')=>{if(!ok)throw Error(why)};
 const id=x=>typeof x==='string'&&/^[a-z][a-z0-9._-]{0,63}$/.test(x)&&
   !['constructor','prototype','__proto__','toString','valueOf','hero','ally'].includes(x);
 const integer=(v,min=1,max=1e8)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const plain=(v,n=400)=>typeof v==='string'&&v.length<=n&&v.trim().length>0&&!/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/u.test(v);
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 function keys(o,fields,optional='',path='area'){
   valid(object(o),path+' expected an object');
   const need=fields?fields.split(' '):[],allow=need.concat(optional?optional.split(' '):[]);
   for(const k of need)valid(Object.hasOwn(o,k),path+'.'+k+' required');
   for(const k of Object.keys(o))valid(allow.includes(k),path+' unsupported field '+k);
 }
 function parse(raw,limit=524288,depth=20){
   valid(typeof raw==='string'&&raw.length<=limit&&size(raw)<=limit,'Document too large');
   // JSON.parse alone silently accepts duplicate fields, even escaped keys.
   const stack=[];
   for(const match of raw.matchAll(/"(?:[^"\\]|\\[\s\S])*"\s*:?|[{}[\]]/g)){
     const token=match[0];
     if(token==='{'||token==='['){stack.push(new Set());valid(stack.length<=depth,'Too many levels')}
     else if(token==='}'||token===']')stack.pop();
     else if(token.endsWith(':')){
       const k=JSON.parse(token.slice(0,-1)),seen=stack.at(-1);
       valid(seen&&!seen.has(k)&&!['__proto__','prototype','constructor'].includes(k),'Duplicate or reserved property');
       seen.add(k);
     }
   }
   return JSON.parse(raw,(_k,v)=>{
     if(typeof v==='number')valid(Number.isSafeInteger(v),'Expected a safe integer');
     if(typeof v==='string')valid(!/[\ud800-\udfff]/u.test(v),'Invalid Unicode');
     return v;
   });
 }
 function canonical(x){
   if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
   if(object(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
   valid(x===null||['string','boolean'].includes(typeof x)||Number.isSafeInteger(x),'Unsupported value');
   return JSON.stringify(x);
 }
 const copy=x=>JSON.parse(JSON.stringify(x));
 function freeze(o){
   if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o)}
   return o;
 }
 // SHA-256 for synchronous save readback and portable file: play.
 // Portable backup encryption is handled separately by Web Crypto.
 const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
 0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
 0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
 0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
 0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
 0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
 0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
 0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
 function hash(text){
   const src=encoder.encode(text),bytes=new Uint8Array(Math.ceil((src.length+9)/64)*64);
   bytes.set(src);bytes[src.length]=128;
   const view=new DataView(bytes.buffer);view.setUint32(bytes.length-4,src.length*8);
   const h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
   const r=(x,n)=>(x>>>n)|(x<<(32-n)),w=new Uint32Array(64);
   for(let i=0;i<bytes.length;i+=64){
     for(let j=0;j<16;j++)w[j]=view.getUint32(i+4*j);
     for(let j=16;j<64;j++){
       const x=w[j-15],y=w[j-2];
       w[j]=w[j-16]+(r(x,7)^r(x,18)^(x>>>3))+w[j-7]+(r(y,17)^r(y,19)^(y>>>10));
     }
     let [a,b,c,d,e,f,g,z]=h;
     for(let j=0;j<64;j++){
       const u=z+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[j]+w[j],
         v=(r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c));
       z=g;g=f;f=e;e=d+u|0;d=c;c=b;b=a;a=u+v|0;
     }
     h[0]+=a;h[1]+=b;h[2]+=c;h[3]+=d;h[4]+=e;h[5]+=f;h[6]+=g;h[7]+=z;
   }
   return Array.from(h,n=>n.toString(16).padStart(8,'0')).join('');
 }
 /* outside-client */
 const groups=['places','routes','people','items','facts','events'];
 const types={talk:'person fact',show:'person item fact',check:'at label skill dc fact',
    inspect:'at label fact',finish:'at label needs text',ring:'at label pattern text',
    deadline:'text',pay:'at label item fact',draw:'at label results',reveal:'at label needs fact'};
 const skills=['Perception','Insight','Investigation','Survival','Stealth','Persuasion','Deception'];
 function index(a){
   keys(a,'format campaign area revision rules title entry clock '+groups.join(' '),'encounter startLevel guidance rooms journey heroes');
   if('heroes' in a){
     const h=a.heroes,first=a.startLevel===1;
     keys(h,'classes packs',first?'milestones creator':'');
     if(Object.hasOwn(h,'creator'))valid(first&&(h.creator===1||h.creator===2&&Characters.creator2)&&!Object.hasOwn(h,'milestones'),
       'This party builder is for level 1 openings without advancement.');
     // A first-level opening can begin in conversation before any grid exists.
     // Its class list must opt in and cannot enable higher-level pack effects.
     const classes=first?(h.creator?Object.keys((h.creator===2?Characters.creator2:Characters.creator).classes):
       ['fighter','wizard']):['fighter','wizard','pugilist'];
     valid((first||a.encounter?.map?.encounters)&&Array.isArray(h.classes)&&h.classes.length>0&&
       h.classes.every((c,i)=>classes.includes(c)&&h.classes.indexOf(c)===i)&&
       Array.isArray(h.packs)&&h.packs.length<=(first?0:64),'Invalid party policy');
     const seen=new Set();
     for(const p of h.packs){
       keys(p,'id revision digest');
       valid(id(p.id)&&integer(p.revision)&&typeof p.digest==='string'&&/^[0-9a-f]{64}$/.test(p.digest)&&
         !seen.has(p.digest),'Invalid player option');
       seen.add(p.digest);
     }
   }
   valid(!Object.hasOwn(a,'startLevel')||[1,5].includes(a.startLevel),'Unsupported level');
   valid(a.format===1&&a.rules==='5e-2014'&&integer(a.revision)&&id(a.campaign)&&id(a.area)&&plain(a.title,80),'Unsupported format or identity');
   const records=new Map(),out=new Map(),into=new Map();
   for(const g of groups){
     valid(Array.isArray(a[g])&&a[g].length<=512,g+' count');
     for(const row of a[g]){
       valid(object(row)&&id(row.id)&&!records.has(row.id),g+' invalid or repeated ID');
       records.set(row.id,{g,row});out.set(row.id,[]);into.set(row.id,[]);
     }
   }
   const link=(r,k,v,g)=>{
     valid(records.get(v)?.g===g,r.id+'.'+k+' → '+v+' expected '+g);
     out.get(r.id).push(v);into.get(v).push(r.id);
   };
   const links=(r,k,g)=>{
     valid(Array.isArray(r[k])&&new Set(r[k]).size===r[k].length,r.id+'.'+k);
     for(const x of r[k])link(r,k,x,g);
   };
   valid(records.get(a.entry)?.g==='places','entry → places');
   for(const {g,row:r} of records.values()){
     if(g==='events'){
       valid(Object.hasOwn(types,r.on),r.id+' unsupported event');
       keys(r,'id on '+types[r.on],'',r.id);
       if(r.on==='check')valid(skills.includes(r.skill)&&integer(r.dc,1,30),r.id+' skill');
       if(r.on==='ring')valid(/^[sl]{1,6}$/.test(r.pattern),r.id+' pattern');
       if(r.on==='draw'){links(r,'results','facts');valid(integer(r.results.length,2,100))}
     }else keys(r,{people:'id name at text',items:'id name at',facts:'id text knows',
       routes:'id from to label back',places:'id name text'}[g],g==='routes'?'needs':g==='people'?'reactions':'',r.id);
     for(const k of ['at','from','to','person','item','fact'])
       if(Object.hasOwn(r,k))link(r,k,r[k],({person:'people',item:'items',fact:'facts'})[k]||'places');
     if(Object.hasOwn(r,'needs'))links(r,'needs','facts');
     if(g==='facts')links(r,'knows','people');
     if(g==='routes')valid(r.from!==r.to&&(r.back===null||plain(r.back,90)),r.id+' route');
     for(const k of ['name','text','label'])if(Object.hasOwn(r,k))valid(plain(r[k],k==='text'?400:90),r.id+'.'+k);
     if(['talk','show'].includes(r.on))valid(records.get(r.fact).row.knows.includes(r.person),r.id+' speaker lacks fact');
     // Ordered, inert dialogue conditions. A reported fact cannot stand in
     // for an action the named character actually saw.
     if(g==='people'&&Object.hasOwn(r,'reactions')){
       valid(Array.isArray(r.reactions)&&integer(r.reactions.length,1,32),'Invalid reactions');
       for(const rule of r.reactions){
         keys(rule,'line','met heard shown returned ending');
         valid(plain(rule.line)&&Object.keys(rule).length>1,'Invalid response');
         if('met' in rule)valid(rule.met===true,'Expected a meeting');
         if('heard' in rule)valid(plain(rule.heard,360),'Invalid report');
         if('shown' in rule){
           link(r,'shown',rule.shown,'events');
           const proof=records.get(rule.shown).row;
           valid(proof.on==='show'&&proof.person===r.id,'Wrong witness');
         }
         if('returned' in rule)valid(rule.returned===true&&a.encounter?.victoryFact&&
           a.encounter.at===r.at,'Unwitnessed return');
         if('ending' in rule){
           link(r,'ending',rule.ending,'events');
           valid(records.get(rule.ending).row.on==='finish','Unknown ending');
         }
       }
     }
   }
   if(Object.hasOwn(a,'guidance')){
     valid(Array.isArray(a.guidance)&&integer(a.guidance.length,1,32),'Invalid guidance');
     for(const hint of a.guidance){
       keys(hint,'at needs text','holding attempted');
       valid(records.get(hint.at)?.g==='places'&&plain(hint.text,160),'Invalid hint');
       const place=records.get(hint.at).row;
       links({id:place.id,needs:hint.needs},'needs','facts');
       if('holding' in hint)link(place,'holding',hint.holding,'items');
       if('attempted' in hint){
         link(place,'attempted',hint.attempted,'events');
         valid(records.get(hint.attempted).row.on==='check','Unknown check');
       }
     }
   }
   const deadlines=a.events.filter(e=>e.on==='deadline');
   if(a.clock===null)valid(!deadlines.length,'Untimed deadline');
   else{
     keys(a.clock,'unit limit trigger event','schedule');
     valid(a.clock.trigger==='start'&&plain(a.clock.unit,24)&&integer(a.clock.limit,1,9999)&&
       deadlines.length===1&&a.clock.event===deadlines[0].id,'Unsupported deadline');
   }
   if(a.clock&&Object.hasOwn(a.clock,'schedule')){
     const list=a.clock.schedule;valid(Array.isArray(list)&&list.length<=32);
     const ids=new Set();let count=0;
     for(const t of list){
       keys(t,'id at interval until text cancelOn');
       valid(id(t.id)&&!ids.has(t.id)&&!records.has(t.id)&&integer(t.at,1,a.clock.limit-1)&&
         integer(t.until,t.at,a.clock.limit-1)&&integer(t.interval,1,9999)&&plain(t.text)&&
         (t.cancelOn===null||records.get(t.cancelOn)?.g==='facts'),'Invalid automatic event');
       ids.add(t.id);count+=1+Math.floor((t.until-t.at)/t.interval);
     }
     valid(count<=255,'Too many triggered transitions');
   }
   if(Object.hasOwn(a,'encounter')){
     keys(a.encounter,'at label map','victoryFact');
     if(Object.hasOwn(a.encounter,'victoryFact')){
       const f=a.encounter.victoryFact;
       valid(records.get(f)?.g==='facts'&&!records.get(f).row.knows.length&&
         !a.events.some(e=>e.fact===f||e.results?.includes(f)),'Expected an exclusive encounter fact');
       link({id:a.encounter.at},'victoryFact',f,'facts');
     }
     valid(records.get(a.encounter.at)?.g==='places'&&plain(a.encounter.label,80)&&typeof Square!=='undefined','Unsupported encounter');
     valid((a.startLevel||5)===(a.encounter.map.startLevel||5),'Mismatched party');
     if(a.encounter.map?.rest)valid(a.journey&&a.encounter.map.encounters&&a.encounter.victoryFact,'Regional rest needs a linked map and clock');
     Square.map(a.encounter.map);
   }
   // Least fixed point catches circular unlocks without forbidding return trips.
   if(Object.hasOwn(a,'journey'))checkJourney(a,records);
   const reached=new Set([a.entry]),facts=new Set(),ok=e=>(e.needs||[]).every(k=>facts.has(k));
   for(let last=-1;last!==reached.size+facts.size;){
     last=reached.size+facts.size;
     if(a.encounter?.victoryFact&&reached.has(a.encounter.at))facts.add(a.encounter.victoryFact);
     for(const r of a.routes)if(ok(r)){
       const fare=a.journey?.legs.find(x=>x.route===r.id)?.fare;
       if(fare&&!reached.has(records.get(fare).row.at))continue;
       if(reached.has(r.from))reached.add(r.to);
       if(r.back&&reached.has(r.to))reached.add(r.from);
     }
     for(const e of a.events)if(e.on!=='deadline'&&reached.has(e.at||records.get(e.person).row.at)&&
       (!e.item||reached.has(records.get(e.item).row.at))&&ok(e)){
       if(e.fact)facts.add(e.fact);
       for(const k of e.results||[])facts.add(k);
     }
   }
   valid(reached.size===a.places.length&&a.events.every(ok)&&a.routes.every(ok),'Unreachable prerequisite');
   // Optional, ordered fact IDs grant the opportunity to advance to levels
   // two and three. A reference to an inaccessible fact cannot open a level.
   if(a.heroes&&Object.hasOwn(a.heroes,'milestones')){
     const steps=a.heroes.milestones;
     valid(Array.isArray(steps)&&integer(steps.length,1,2)&&new Set(steps).size===steps.length&&
       steps.every(f=>facts.has(f)),'Expected distinct, attainable milestone facts');
   }
   if(Object.hasOwn(a,'rooms'))checkRooms(a,records);
   return {records,out,into};
 }
 // Routes retain their story gates. Each modeled end supplies an actual
 // landing and a rendered opening, even for an arrival-only direction.
 function checkRooms(a,records){
   valid(Array.isArray(a.rooms)&&a.rooms.length===a.places.length&&a.rooms.length>0,'Incomplete layout');
   const places=new Set();
   for(const room of a.rooms){
     keys(room,'place region level rows seats exits furnishings');
     valid(records.get(room.place)?.g==='places'&&!places.has(room.place)&&id(room.region)&&
       integer(room.level,-100,100),'Unknown room');
     places.add(room.place);
     valid(Array.isArray(room.rows)&&integer(room.rows.length,3,16)&&room.rows.every(r=>
       typeof r==='string'&&/^[.#]{3,16}$/.test(r)&&r.length===room.rows[0].length),'Bad room shape');
     const g=SquareMap.scene(room,a.revision),{at,key}=SquareMap;
     valid(Array.isArray(room.seats)&&room.seats.length===2&&room.seats.every(g.land)&&
       key(at(room.seats[0]))!==key(at(room.seats[1])),'Invalid party start');
     const seen=new Map([[key(at(room.seats[0])),at(room.seats[0])]]);
     for(const c of seen.values())for(const p of g.neighbors(c))seen.set(key(p),p);
     valid(g.cells.every(c=>c.block||seen.has(key(c))),'Disconnected room');
     const routes=new Set(a.routes.filter(r=>r.from===room.place||r.to===room.place).map(r=>r.id));
     const used=new Set();
     valid(Array.isArray(room.exits)&&room.exits.length===routes.size,'Missing exit');
     for(const x of room.exits){
       keys(x,'route from via');
       valid(routes.delete(x.route)&&g.land(x.from)&&Array.isArray(x.via)&&x.via.length===2&&
         x.via.every(Number.isSafeInteger)&&Math.abs(x.from[0]-x.via[0])+Math.abs(x.from[1]-x.via[1])===1&&
         !g.land(x.via)&&!used.has(key(at(x.via)))&&g.neighbors(at(x.from)).length>0,'Invalid opening');
       used.add(key(at(x.via)));
     }
     valid(Array.isArray(room.furnishings)&&room.furnishings.length<=64,'Bad scenery');
     for(const o of room.furnishings){
       keys(o,'at kind');
       valid(['shelf','bed','desk','hearth','table','column','bench','rug'].includes(o.kind)&&
         Array.isArray(o.at)&&o.at.length===2&&o.at.every(Number.isSafeInteger)&&
         g.cell(null,at(o.at))?.block===(o.kind!=='rug')&&!used.has(key(at(o.at))),'Blocked scenery');
       used.add(key(at(o.at)));
     }
   }
 }
 const seconds=leg=>leg.amount*({second:1,minute:60,hour:3600,day:86400})[leg.unit];
 function checkJourney(a,records){
   const {journey:j}=a;
   keys(j,'legs events','settlements');
   valid(a.clock===null&&Array.isArray(j.legs)&&j.legs.length<=a.routes.length&&
     Array.isArray(j.events)&&j.events.length<=128,'Journey clock');
   const seen=new Set();
   for(const leg of j.legs){
     keys(leg,'route amount unit mode','feet fare');
     valid(records.get(leg.route)?.g==='routes'&&!seen.has(leg.route)&&
       ['walk','ride','sail','climb'].includes(leg.mode)&&['day','hour','minute','second'].includes(leg.unit)&&
       integer(leg.amount)&&integer(seconds(leg),1,31536000),'Bad journey leg');
     if('feet' in leg)valid(integer(leg.feet),'Bad travel distance');
     if('fare' in leg)valid(records.get(leg.fare)?.g==='items'&&records.get(leg.route).row.back===null,'Fare needs an item and a one-way trip');
     seen.add(leg.route);
   }
   for(const ev of j.events){
     keys(ev,'id at text stop','shut');
     valid(id(ev.id)&&!records.has(ev.id)&&!seen.has(ev.id)&&integer(ev.at,1,3153600000)&&plain(ev.text)&&typeof ev.stop==='boolean','Bad timed event');
     seen.add(ev.id);
     if('shut' in ev)valid(Array.isArray(ev.shut)&&ev.shut.length<=a.routes.length&&
       ev.shut.every(r=>records.get(r)?.g==='routes'&&records.get(r).row.back),'Bad closure');
   }
   if('settlements' in j){
     const assigned=new Set();
     valid(Array.isArray(j.settlements)&&integer(j.settlements.length,1,32),'Invalid settlements');
     for(const town of j.settlements){
       keys(town,'id name places public');
       valid(id(town.id)&&!records.has(town.id)&&!seen.has(town.id)&&plain(town.name,80),'Invalid town');
       seen.add(town.id);
       valid(Array.isArray(town.places)&&integer(town.places.length,1,128),'Invalid town boundary');
       for(const place of town.places){
         valid(records.get(place)?.g==='places'&&!assigned.has(place),'Invalid or overlapping town');
         assigned.add(place);
       }
       valid(Array.isArray(town.public)&&new Set(town.public).size===town.public.length&&
         town.public.every(p=>town.places.includes(p)),'Invalid public place');
     }
   }
 }
 function sorted(body){
   const a=copy(body);
   for(const k of groups)a[k].sort((x,y)=>x.id<y.id?-1:x.id===y.id?0:1);
   return a;
 }
 function pack(body){
   index(body);
   const a=sorted(body);
   return canonical({...a,digest:hash(canonical(a))});
 }
 function read(raw){
   const {digest,...body}=parse(raw);
   index(body);
   const a=sorted(body);
   valid(hash(canonical(a))===digest,'Content fingerprint mismatch');
   return freeze({...a,digest});
 }
 function replace(old,next){
   valid(old.campaign===next.campaign&&old.area===next.area&&next.revision>old.revision,'Revision unavailable');
   // A label change is safe. A change of facts, rules or geometry needs a migration.
   const shape=a=>{
     const b=copy(a);delete b.title;delete b.digest;delete b.revision;
     for(const k of groups)for(const r of b[k]){delete r.name;delete r.label;if(r.back)r.back=true}
     return canonical(b);
   };
   valid(shape(old)===shape(next),'Keep the current revision');
   return next;
 }
 /* end-outside-client */
 return {valid,keys,id,plain,integer,canonical,hash,freeze,copy,parse,size/* outside-client */,pack,read,replace,index,seconds,maxHistory:6000/* end-outside-client */};
})();
if(typeof module!=='undefined')module.exports=Area;
