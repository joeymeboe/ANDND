// Validated, measured square floors. q and r are the column and row in the
// source image, never axial coordinates. A new adapter owns each floor revision.
const SquareMap=(()=>{
 'use strict';
 const assert=(ok,message='Invalid measured map.')=>{if(!ok)throw Error(message)};
 const kind=(v,fields,optional=[])=>{
   assert(v&&typeof v==='object'&&!Array.isArray(v));
   assert(fields.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>fields.includes(k)||optional.includes(k)));
 };
 const id=s=>typeof s==='string'&&/^[a-z][a-z0-9_-]{0,49}$/.test(s)&&!Object.hasOwn(Object.prototype,s);
 const title=s=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=40&&!/[<>\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(s);
 const at=p=>({q:p[0],r:p[1]});
 const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);
 const pos=p=>({q:p.q,r:p.r});
 const key=p=>p.q+','+p.r;
 const same=(a,b)=>a.q===b.q&&a.r===b.r;
 const distance=(a,b)=>5*Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r));
 const directions=[[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]];
 const enemy=u=>u.cls==='wolf'||u.cls==='armor';
 const profiles={
   'dire-wolf':{name:'Dire wolf',cls:'wolf',ac:14,maxHp:37,speed:10,dexSave:2,strSave:3,attack:5},
   'rune-armor':{name:'Rune sentinel',cls:'armor',ac:16,maxHp:33,speed:5,dexSave:0,strSave:2,attack:4,missile:true},
   'animated-armor':{name:'Armor',cls:'armor',ac:18,maxHp:33,speed:5,dexSave:0,strSave:2,attack:4}
 };
 // Each span is [number of grid intervals, pixels, independent feet].
 // Reject a stretched grid and never infer a missing axis from the other one.
 function calibration(f){
   const {x,y,tolerance:t}=f.scale;
   kind(f.scale,['x','y','tolerance']);
   assert(Number.isFinite(t)&&t>=0&&t<=4);
   for(const [a,n] of [[x,f.rows[0].length],[y,f.rows.length]]){
     assert(Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)&&
       Number.isInteger(a[0])&&a[0]>=2&&a[0]<=n&&a[1]>=8*a[0]&&a[1]<=1e6&&a[2]===5*a[0], 'Unverified grid span.');
   }
   const residual=Math.max(Math.abs(y[1]-y[0]*x[1]/x[0]),Math.abs(x[1]-x[0]*y[1]/y[0]));
   assert(residual<=t+1e-8,'Measured spans disagree.');
   return {pixelWidth:x[1]/x[0],pixelHeight:y[1]/y[0],residual};
 }
 function compile(doc){
   kind(doc,['format','id','revision','feet','entry','start','encounter','floors'],['item','startLevel','encounters','rest']);
   assert(!Object.hasOwn(doc,'rest')||doc.rest===true,'Rest must be explicitly enabled.');
   assert([1,5].includes(doc.startLevel??5),'Unsupported starting level.');
   assert(doc.format==='andnd.square.1'&&id(doc.id)&&Number.isSafeInteger(doc.revision)&&doc.revision>0&&doc.feet===5);
   assert(Array.isArray(doc.floors)&&doc.floors.length&&doc.floors.length<=12);
   const byId=new Map(),linkIds=new Set(),e=doc.encounter;
   for(const f of doc.floors){
     kind(f,['id','name','theme','rows','scale','links'],['heights','silence','furnishings']);
     assert(id(f.id)&&!byId.has(f.id)&&title(f.name)&&['quay','hall','study'].includes(f.theme));
     assert(Array.isArray(f.rows)&&f.rows.length>=3&&f.rows.length<=16&&
       f.rows.every(row=>typeof row==='string'&&/^[.#~lf]{3,16}$/.test(row)&&row.length===f.rows[0].length));
     if('heights' in f)assert(Array.isArray(f.heights)&&f.heights.length===f.rows.length&&f.heights.every((row,i)=>
       Array.isArray(row)&&row.length===f.rows[i].length&&row.every(n=>Number.isInteger(n)&&n>=0&&n<=60&&n%5===0)),'Invalid elevations.');
     if('silence' in f){
       const quiet=f.silence;
       assert(Array.isArray(quiet)&&quiet.length>0&&quiet.length<=256&&quiet.every(p=>pair(p)&&
         /^[.~]$/.test(f.rows[p[1]]?.[p[0]]))&&new Set(quiet.map(p=>key(at(p)))).size===quiet.length,'Invalid silence.');
     }
     const grid=floor(f,doc,calibration(f));
     byId.set(f.id,grid);
   }
   const get=name=>{assert(byId.has(name),'Unknown floor.');return byId.get(name)};
   kind(doc.start,['hero','ally']);
   const start=get(doc.entry);
   assert(start.land(doc.start.hero)&&start.land(doc.start.ally)&&!same(at(doc.start.hero),at(doc.start.ally)));
   const linked=Object.hasOwn(doc,'encounters');
   if(linked)assert(Array.isArray(doc.encounters)&&doc.encounters.length>0&&doc.encounters.length<byId.size&&
     e.floor===doc.entry,'Linked encounters must begin at entry and occupy distinct floors.');
   const bindings=new Map();
   for(const fight of [e,...(doc.encounters||[])]){
     kind(fight,['floor','objective','template','at','effects'],['surprised','pickup']);
     if('surprised' in fight)assert(Array.isArray(fight.surprised)&&fight.surprised.length>0&&
       fight.surprised.every((v,i)=>['hero','ally','guardian'].includes(v)&&fight.surprised.indexOf(v)===i),'Invalid surprise.');
     if('pickup' in fight)assert(fight.pickup===true&&doc.item?.floor===fight.floor,'No object here.');
     assert(fight.objective==='clear'&&typeof fight.template==='string'&&Object.hasOwn(profiles,fight.template),'Unsupported encounter binding.');
     assert(!bindings.has(fight.floor),'Multiple encounters on one floor.');
     assert(get(fight.floor).land(fight.at)&&!(fight.floor===doc.entry&&Object.values(doc.start).some(p=>same(at(p),at(fight.at)))));
     kind(fight.effects,['victory','defeat','withdrawal']);
     assert(Object.values(fight.effects).every(id)&&new Set(Object.values(fight.effects)).size===3);
     bindings.set(fight.floor,fight);
   }
   const encounter=name=>bindings.get(name),profileAt=name=>profiles[encounter(name)?.template];
   if(doc.item){
     const i=doc.item;kind(i,['id','name','floor','at']);
     assert(id(i.id)&&title(i.name)&&get(i.floor).land(i.at)&&!(encounter(i.floor)&&same(at(encounter(i.floor).at),at(i.at))));
   }
   for(const f of doc.floors){
     const grid=get(f.id);
     assert(Array.isArray(f.links)&&f.links.length<=8);
     const used=new Set();
     for(const a of f.links){
       kind(a,['id','kind','label','from','via','to','back'],['hidden','locked','disabled']);
       for(const k of ['hidden','locked','disabled'])if(k in a)assert(typeof a[k]==='boolean');
       assert(id(a.id)&&!linkIds.has(a.id)&&title(a.label)&&['door','up','down'].includes(a.kind));
       linkIds.add(a.id);
       assert(grid.land(a.from)&&pair(a.via)&&!grid.land(a.via)&&
         Math.abs(a.via[0]-a.from[0])+Math.abs(a.via[1]-a.from[1])===1&&!used.has(key(at(a.via))));
       if(linked){
         assert(!encounter(f.id)||!same(at(encounter(f.id).at),at(a.from)),'Encounter blocks a landing.');
         assert(grid.neighbors(at(a.from)).some(p=>!encounter(f.id)||!same(p,at(encounter(f.id).at))),'No room for a party.');
       }
       used.add(key(at(a.via)));
       const target=get(a.to);
       assert(a.to!==f.id&&Array.isArray(target.links));
       const back=target.links.find(b=>b.id===a.back);
       assert(back&&back.to===f.id&&back.back===a.id&&back.kind===({door:'door',up:'down',down:'up'})[a.kind],'Unpaired passage.');
     }
     if(Object.hasOwn(f,'furnishings')){
       // A prop replaces a visual primitive only. Reserve both sides of every
       // passage, even when concealed, plus all authored occupant/item cells.
       const props=f.furnishings;
       assert(Array.isArray(props)&&props.length<=64,'Invalid furnishings.');
       for(const link of f.links)used.add(key(at(link.from)));
       if(f.id===doc.entry)for(const p of Object.values(doc.start))used.add(key(at(p)));
       if(encounter(f.id))used.add(key(at(encounter(f.id).at)));
       if(f.id===doc.item?.floor)used.add(key(at(doc.item.at)));
       // The registered Floodgate flight spans the same two cells upstairs
       // and down. Each floor declares only one of those cells as its via.
       if(doc.id==='lockhouse'&&doc.revision===1&&grid.columns===7&&grid.rows===5&&
         (f.id==='works'&&f.theme==='hall'||f.id==='loft'&&f.theme==='study')&&
         f.rows[0].slice(3,5)==='##'){
         used.add('3,0');used.add('4,0');
       }
       for(const o of props){
         kind(o,['kind','at']);
         assert(['shelf','bed','desk','hearth','table','column','bench','rug'].includes(o.kind)&&pair(o.at),'Invalid furnishing.');
         const point=at(o.at),k=key(point),cell=grid.cell(null,point);
         // Leave difficult terrain visible. Entering a rug still costs one square.
         assert(cell&&!used.has(k)&&(o.kind==='rug'?cell.terrain==='open':cell.block),'Blocked furnishing.');
         used.add(k);
       }
     }
   }
   if(linked){
     for(const f of doc.floors){
       const grid=get(f.id),first=grid.cells.find(c=>!c.block);
       assert(first,'Empty floor.');
       const seen=new Map([[key(first),first]]);
       for(const p of seen.values())for(const n of grid.neighbors(p))if(grid.distance(n,p)<=5)seen.set(key(n),n);
       assert(grid.cells.every(c=>c.block||seen.has(key(c))),'Disconnected walking surface.');
     }
     // Linked objectives need routes to and from the entry that do not
     // depend on a hidden, sealed or disabled passage.
     for(const from of byId.keys()){
       const reachable=new Set([from]);
       for(const floor of reachable)for(const link of get(floor).links)
         if(!link.hidden&&!link.locked&&!link.disabled)reachable.add(link.to);
       assert(reachable.size===byId.size,'Unreachable linked objective or return.');
     }
   }
   const reached=new Set([doc.entry]);
   for(const floor of reached)for(const link of get(floor).links)if(!link.disabled)reached.add(link.to);
   assert(reached.size===byId.size,'Unreachable floor.');
   const profile=profiles[e.template];
   function adapter(s){
     let grid=get(s.floor);
     // Keep the resting companion's space clear across battle, withdrawal
     // and rejoin. Their waiting square grants cover but no extra turn.
     if(s.waiting?.floor===s.floor){
       const p=s.waiting.at;
       const room=doc.floors.find(o=>o.id===s.floor),rows=room.rows.slice();
       rows[p.r]=rows[p.r].slice(0,p.q)+'l'+rows[p.r].slice(p.q+1);
       grid=floor({...room,rows},doc,grid.measurement);
     }
     const starts=Object.fromEntries(Object.entries(s.positions).map(([k,p])=>[k,pos(p)]));
     if(encounter(s.floor))starts.guardian=pos(s.foe);
     const map={...grid,starts,enemies:{guardian:profileAt(s.floor)||profile},revision:doc.revision};
     const fight=encounter(s.floor);
     if(fight?.surprised&&!s.outcome)map.surprised=fight.surprised;
     if(fight?.pickup&&!s.itemOwner)map.loot={name:doc.item.name,id:doc.item.id,at:at(doc.item.at)};
     return {...grid,get:(k,rev=doc.revision)=>{
       assert(k===grid.id&&rev===doc.revision,'Wrong measured floor or revision.');return map;
     }};
   }
   return {doc,profile,get,adapter,encounter,profileAt};
 }
 function floor(f,doc,measurement,topology){
   const cells=topology?.cells??[],columns=topology?.columns??f.rows[0].length,rows=topology?.rows??f.rows.length;
   const terrain={'.':'open','#':'wall','~':'rough',l:'low',f:'fence'};
   if(!topology)for(let r=0;r<rows;r++)for(let q=0;q<columns;q++){
     const k=f.rows[r][q];
     const quiet=f.silence?.some(p=>p[0]===q&&p[1]===r);
     cells.push({q,r,...(quiet?{silence:true}:{}),...(f.heights?{height:f.heights[r][q]}:{}),terrain:terrain[k],block:'#lf'.includes(k),opaque:k==='#',
       cover:k==='#'?Infinity:k==='l'?2:k==='f'?5:0});
   }
   const cell=topology?topology.cell:(_,p)=>Number.isInteger(p?.q)&&Number.isInteger(p.r)&&p.q>=0&&p.q<columns&&p.r>=0&&p.r<rows?
     cells[p.r*columns+p.q]:undefined;
   const height=p=>cell(null,p)?.height||0;
   const distance=topology?topology.distance:(a,b)=>Math.max(5*Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r)),Math.abs(height(a)-height(b)));
   const walkable=p=>cell(null,p)?.block===false;
   const land=p=>pair(p)&&walkable(at(p));
   const occupied=(b,p,id)=>Object.values(b.units).find(u=>u.id!==id&&!u.dead&&same(p,u));
   function neighbors(p){
     if(topology)return topology.neighbors(p);
     const out=[];
     for(const [x,y] of directions){
       const dest={q:p.q+x,r:p.r+y};
       if(!walkable(dest))continue;
       if(x&&y&&(!walkable({q:p.q+x,r:p.r})||!walkable({q:p.q,r:p.r+y})))continue;
       out.push(dest);
     }
     return out;
   }
   // 2014 Halfling Nimbleness. This board's guardians are the Large
   // dire wolf and Medium armor variants. Keep their saved profiles stable.
   // Occupied squares still cost difficult terrain and cannot be endpoints.
   function canCross(b,a,u){
     if(!b.tactical||a.profile?.creator!==2||a.profile.size!=='Small'||
        !a.profile.features.includes('halfling-nimbleness')||!enemy(u)||u.stationary||u.invisible&&!u.outlined)return false;
     const size=u.profile?.size??(u.cls==='wolf'?'Large':'Medium');
     return ['Medium','Large','Huge','Gargantuan'].includes(size)&&sight(b,a,u).visible;
   }
   function stepCost(b,id,p,from=b.units[id]){
     const a=b.units[id],u=occupied(b,p,id);
     if(!a||!walkable(p)||u?.stationary||(u&&enemy(a)!==enemy(u)&&!canCross(b,a,u)))return Infinity;
     const rise=height(p)-height(from);
     if(!a.fly&&(rise>5||rise< -5&&(!b.tactical||enemy(a)||u)))return Infinity;
     const wave=b.tactical&&a.profile?.mystic?.order==='clairvoyant'&&a.fate?.until?.wave>a.fateClock;
     const rough=cell(b,p).terrain==='rough'||b.ground?.some(r=>r.cells.includes(key(p)));
     const span=topology?topology.length(from,p):5;
     return (a.fly?Math.max(span,Math.abs(rise)):span)+(a.prone?span:0)+(!wave&&(u||rough&&!a.fly)?span:0);
   }
   function paths(b,id){
     if(topology?.paths)return topology.paths(b,id,stepCost);
     return RouteTree.board(pos(b.units[id]),key,neighbors,(p,at)=>stepCost(b,id,at,p),
       (p,at)=>!b.units[id].fly&&height(p)-height(at)>=10);
   }
   // A House turn can offer dozens of destinations. One shortest-path tree
   // suffices for a frozen decision. Live reaction continuations stay uncached.
   const routes=new WeakMap();
   function route(b,id,dest){
     if(!walkable(dest)||!b.units[id]?.hp||occupied(b,dest))return null;
     if(!topology||!Object.isFrozen(b))return paths(b,id).get(key(dest))||null;
     if(!routes.has(b))routes.set(b,new Map());
     const plans=routes.get(b);
     if(!plans.has(id))plans.set(id,paths(b,id));
     return plans.get(id).get(key(dest))||null;
   }
   // Clip the segment to each cell. A ray grazing a vertex does not pass
   // through that square. Movement separately rejects squeezing past corners.
   function ray(a,b){
     if(topology)return topology.ray(a,b);
     if(same(a,b))return [];
     return cells.filter(c=>{
       if(same(a,c)||same(b,c))return false;
       let lo=0,hi=1;
       for(const axis of ['q','r']){
         const offset=c[axis]-a[axis],d=b[axis]-a[axis];
         if(!d){if(offset)return false;continue}
         lo=Math.max(lo,offset/d-.5/Math.abs(d));hi=Math.min(hi,offset/d+.5/Math.abs(d));
       }
       return hi-lo>1e-9;
     });
   }
   function sight(b,a,t){
     if(!walkable(a)||!cell(b,t)||cell(b,t).opaque)return {cover:Infinity,clear:false,visible:false};
     let cover=0;
     for(const c of ray(a,t)){
       if(f.heights){
         const dq=t.q-a.q,dr=t.r-a.r;
         const ratio=((c.q-a.q)*dq+(c.r-a.r)*dr)/(dq*dq+dr*dr);
         const line=height(a)+5+(height(t)-height(a))*ratio;
         if(height(c)>=line)cover=Infinity;
         else if(height(c)+2.5>=line)cover=Math.max(cover,2);
       }
       const u=occupied(b,c);
       cover=Math.max(cover,c.cover,u&&(!u.invisible||u.outlined)?2:0);
     }
     const clear=Number.isFinite(cover),blind=a.cls==='armor';
     return {cover,clear,visible:clear&&(blind?distance(a,t)<=60:!t.invisible||t.outlined===true||same(a,t))};
   }
   function sound(a,b,feet=30){
     return !!cell(null,a)&&!!cell(null,b)&&distance(a,b)+ray(a,b).filter(c=>c.opaque).length*10<=feet;
   }
   function ai(b,id,perceives){
     const a=b.units[id];
     const targets=Object.values(b.units).filter(u=>!enemy(u)&&u.hp&&
       (perceives?perceives(b,a,u):sight(b,a,u).visible));
     const seen={ground:b.ground,units:Object.fromEntries([a,...targets].map(u=>[u.id,u]))};
     const best=paths(seen,id),options=[];
     for(const u of targets)for(const p of neighbors(u)){
       if(distance(p,u)>5)continue;
       const plan=best.get(key(p));
       if(plan&&!occupied(seen,p,id))options.push({...plan,target:u});
     }
     options.sort((x,y)=>x.cost-y.cost||x.target.hp-y.target.hp);
     // An isolated visible target can be remembered without granting
     // a route. Never refresh that memory from a concealed position.
     const chosen=options[0],memory=chosen?pos(chosen.target):
       perceives&&targets.length?pos(targets[0]):a.memory;
     const path=[];
     let from=a,budget=a.move;
     const plan=chosen||(memory&&best.get(key(memory)));
     for(const step of plan?.path||[]){
       const cost=stepCost(b,id,step,from);
       if(cost>budget)break;
       path.push(step);budget-=cost;from=step;
     }
     return {path,target:chosen&&distance(from,chosen.target)===5&&
       (!perceives||sight(b,from,chosen.target).clear)?chosen.target.id:null,
       memory:!memory||same(from,memory)?null:pos(memory)};
   }
   return {id:f.id,name:f.name,columns,rows,theme:f.theme,links:f.links,measurement,
     cells,land,walkable,neighbors,cell,occupied,height,distance,stepCost,route,paths,sight,sound,ai,canCross,
     tileName:'square',revision:doc.revision};
 }
 // An uncalibrated room can use the grid for local picking and navigation
 // only. It is never a combat map or a source of distances for 5e rules.
 function scene(room,revision){
   const grid=floor({id:room.place,rows:room.rows,theme:'hall',links:[]},
     {revision},null);
   return Object.assign(grid,{get:()=>grid});
 }
 // A measured connected floor passes its surveyed graph here. All spending,
 // occupancy, difficult ground, cover, invisibility and AI use the same rules.
 function connected(base,topology){
   const grid=floor(base,base,base.measurement,topology);
   return {...grid,connected:true,get:(id,revision)=>{
     const layout=base.get(id,revision);
     return {...grid,starts:layout.starts,enemies:layout.enemies};
   }};
 }
 return {compile,at,pos,key,same,distance,enemy,scene,connected};
})();
