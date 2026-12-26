// Owners stay scoped to this observation. A piece of static scenery is
// never an offer. Only currently available commands receive pick handles.
const CampaignScenery=(()=>{
 'use strict';
 function picks(portals,points,ranges){
   const byCell=new Map();
   for(const [id,row] of portals.entries()){
     const cell=points[row.at].slice(0,2).map(Math.floor).join();
     if(!byCell.has(cell))byCell.set(cell,[]);
     byCell.get(cell).push(id);
   }
   const result=[];
   for(const [cell,ids] of byCell){
     const faces=ranges.get(cell);
     if(faces?.length)result.push({portals:ids,ranges:faces,label:ids.length===1?
       portals[ids[0]].label.slice(0,64):'Choose an interaction'});
   }
   return result;
 }
 function mine(s,portals,points){
   const {o,hits}=MineScene65.mesh(s),ranges=new Map();
   for(let i=0;i<hits.length;){
     const start=i,owner=hits[i++];
     while(i<hits.length&&hits[i]===owner)i++;
     if(!owner?.at||owner.kind==='floor'||owner.team)continue;
     const key=owner.at.join();
     if(!ranges.has(key))ranges.set(key,[]);
     ranges.get(key).push([start,i-start]);
   }
   return {orbit:o,picks:picks(portals,points,ranges),nativeFoes:true};
 }
 // Rendered handles are derived from this observation only. Reject a
 // stale producer before painting a pressure point over the wrong tile.
 function validate(area,s,portals,points){
   const leader=s.actors.find(a=>a.id===s.active),seen=new Set();
   const solid=new Set(s.actors.filter(a=>a.team!=='party'&&a.hp>0&&a.at).map(a=>String(a.at)));
   const walls=new Set(area.walls.map(String));
   const props=new Map(s.props.map(p=>[p.id,p]));
   const offers=new Map(s.actions.filter(c=>c.at&&c.kind!=='walk'&&s.mode==='explore').map(c=>[c.id,c]));
   const blocked=new Set(s.locked?.map(c=>c.id));
   const fail=(id,msg)=>{throw Error('Interaction '+id+' · '+msg)};
   const edge=([x,y],[a,b])=>Math.abs(a-x)+Math.abs(b-y)===1&&
     !walls.has(String([x,y,a-x,b-y]))&&!walls.has(String([a,b,x-a,y-b]));
   for(const p of s.props){
     const anchor=area.anchors[p.id];
     if(!anchor||String(anchor.at)!==String(p.at)||(anchor.kind==='link'?'door':anchor.kind)!==p.kind)
       fail(p.id,'wrong visual anchor');
   }
   for(const p of portals){
     const id=p.choice,c=offers.get(id),a=area.anchors[id],pt=points[p.at];
     if(!a||!c||!props.has(id)||blocked.has(id)||seen.has(id)||!p.available||p.label!==c.label)
       fail(id,'stale or unavailable action');
     if(a.kind!==c.kind||String(c.at)!==String(a.at)||!pt||pt[0]!==a.at[0]+.5||pt[1]!==a.at[1]+.5)
       fail(id,'wrong action anchor');
     if(!c.path?.length||String(c.path[0])!==String(leader?.at))fail(id,'wrong approach start');
     for(const [i,q] of c.path.entries()){
       if(s.grid[q[1]]?.[q[0]]!=='.'||solid.has(String(q)))fail(id,'occupied or blocked approach');
       if(i&&!edge(c.path[i-1],q))fail(id,'disconnected approach');
     }
     const end=c.path.at(-1);
     if(String(end)!==String(a.at)&&!edge(end,a.at))fail(id,'out of reach');
     seen.add(id);
   }
   for(const id of offers.keys())if(!seen.has(id))fail(id,'missing action');
 }
 function threshold(m,x,y,u,v,open){
   const rail=(t,z,w,d,h,c,top=c)=>{
     m.box(x+u*.47+v*t,y+v*.47+u*t,z,u?d:w,v?d:w,h,c,top);
   };
   rail(0,0,.98,.2,.045,'89643d','e5b86c');
   for(const t of [-.411,.411]){
     m.plane([-u,-v]);
     rail(t,.19,.13,.18,1.19,'55332a','ab8255');
     rail(t,1.19,.16,.21,.09,'b47a3c');
     m.plane();
     rail(t,0,.16,.21,.19,'74685e','ac9374');
   }
   m.plane([-u,-v]);
   rail(0,1.34,1,.2,.14,'69432c','ac7541');
   rail(0,1.36,.19,.22,.13,'c39351');
   if(!open){
     for(let n=-2;n<=2;n++)rail(n*.144,.045,.14,.07,1.29,'704637');
     for(const z of [.27,1.04])rail(0,z,.73,.09,.08,'3e393b');
   }
   m.plane();
 }
 function steps(m,x,y,open,locked){
   const oak='966443',iron='484041';
   if(open){
     for(let i=0;i<5;i++)m.box(x,y-.4+i*.2,0,.91,.195,(i+1)*.09,'674738',oak);
   }else{
     for(let i=0;i<6;i++)m.box(x-.375+i*.15,y,0,.146,.94,.07,'553a2b',oak);
     for(const a of [-1,1])m.box(x,y+a*.32,.07,.91,.075,.04,iron);
     if(locked)m.box(x,y,.07,.18,.14,.11,'926635','f0ba65');
   }
 }
 function scenery(area,s,assets,portals,geometry=WorldGeometry,wire=false){
   const m=geometry.mesh(),ranges=new Map(),dynamicDoors=new Set(),groups=new Map();
   const active=new Set(portals.map(p=>p.choice));
   if(area.interior)m.o.lights=area.interior.lights;
   for(const prop of s.props){
     const cell=String(prop.at);
     if(!groups.has(cell))groups.set(cell,[]);
     groups.get(cell).push(prop);
   }
   const objects=area.objects.slice(),edges=area.openings.slice();
   // A physically adjacent fixture is usable only if its role also
   // matches the visible subject. Never attach nearby unrelated scenery.
   for(const [cell,props] of groups){
     const [i,j]=props[0].at,x=i+.5,y=j+.5,start=m.o.tri.length;
     const has=surface=>props.some(p=>area.anchors[p.id].surface===surface);
     const enabled=props.filter(p=>active.has(p.id));
     const passage=enabled.some(p=>p.kind==='door');
     const facade=objects.find(o=>o.entrance&&String(o.entrance)===cell);
     const openings=area.openings.filter(([a,b])=>i===a&&j===b);
     if(facade)geometry.frontDoor(m,facade);
     if(has('stair')){
       dynamicDoors.add(cell);
       if(area.interior){
         const up=!area.interior.upper;
         m.box(x,y,0,.972,.96,.035,'433439','2b212b');
         for(let t=0;t<7;t++){
           const level=up?.849-.13*t:.057+.01*t;
           m.box(x,y-.411+.137*t,.035,.78,.135,level,'764534',t%2?'c18c54':'ae744d');
         }
         for(const s of [-1,1]){
           for(const v of [-1,1])m.box(x+s*.433,y+.39*v,.033,.095,.096,up?.873-.363*v:.47,'805038','c99b65');
           m.box(x+s*.433,y,.452,.094,.95,.074,'a36036');
         }
         const z=up?.899:.147;
         m.face('ffcd7e',[x-.194,y-.338,z],[x+.194,y-.338,z],[x,y-(up?.474:.232),z]);
       }else steps(m,x,y,passage,props.some(p=>/\b(?:pad)?lock\b/i.test(p.name)));
     }else if(openings.length){
       dynamicDoors.add(cell);
       for(const [,,u,v] of openings)threshold(m,x,y,u,v,passage);
       if(area.interior){
         // The landing stays visible on the cut side of the door, even
         // with a party member standing in the frame.
         const [,,u,v]=openings[0],landing=geometry.doorFrame(m,x,y,u,v);
         landing.box(0,.81,-.25,1.06,.64,.26,'655356','948177');
         landing.box(0,1.20,-.25,1.23,.16,.15,'554753','766960');
         for(const t of [-.46,.46]){
           landing.box(t,.54,.15,.18,.18,.47,'704834');
           landing.box(t,.54,.62,.156,.156,.204,'ffc35e','ffe5a1');
           landing.box(t,.54,.824,.195,.195,.054,'a07141');
         }
         landing.face('ffe499',[-.28,.796,.018],[.28,.796,.018],[0,1.05,.018]);
         landing.quad(0,.739,.018,.176,.177,'ffe499');
       }
     }else if(has('door')&&!facade&&!area.outdoor){
       const outer=[[0,1],[0,-1],[1,0],[-1,0]].filter(([u,v])=>s.grid[j+v]?.[i+u]===undefined);
       if(area.map&&outer.length===1){
         edges.push([i,j,...outer[0]]);
         dynamicDoors.add(cell);
         threshold(m,x,y,...outer[0],passage);
       }
     }
     for(const k of new Set(props.flatMap(p=>area.anchors[p.id].fittings||[]))){
       const o=geometry.roomFitting(area,objects[k]);
       if(!o)continue;
       geometry.furnishing(m,o,assets,0);
       objects[k]={...o,live:true};
     }
     const seat=props.map(p=>area.anchors[p.id].seat).find(Boolean);
     if(seat){
       geometry.resident(m,seat,false,true);
     }else if(has('npc')){
       const a=x-.26,b=y-.24;
       m.box(a,b,0,.3,.23,.67,'404359');
       m.box(a,b,.55,.37,.26,.24,'8e4640');
       m.box(a,b,.79,.23,.2,.27,'bb926e','795c44');
       m.box(a,b,1.01,.27,.25,.11,'5d4334');
       m.box(a,b,.52,.33,.25,.05,'bd955e');
     }
     if(has('loot')){
       m.box(x+.26,y-.26,.01,.38,.32,.24,'805533','c1965a');
       for(const t of [-.11,.11])m.box(x+.26+t,y-.26,.01,.035,.33,.25,'caa662');
     }
     // Keep a flush, tappable inlay where a full-size figure or a door
     // would cover walking space. Locked sites have no actionable handles.
     if(!has('stair')&&(m.o.tri.length===start||has('door')||has('search'))){
       const c=!enabled.length?'877667':has('hazard')||has('encounter')?'c3614d':passage?'f1c77f':'cca460';
       for(const sign of [-1,1]){
         m.quad(x+.37*sign,y,.012,.05,.79,c);
         m.quad(x,y+.37*sign,.012,.79,.05,c);
       }
       if(passage)m.quad(x,y,.013,.65,.11,c);
       if(enabled.some(p=>p.kind==='event')){
         for(const side of [-1,1])m.quad(x+side*.28,y-.28,.015,.12,.12,'ffe2a3');
       }
     }
     ranges.set(cell,[[start,m.o.tri.length-start]]);
   }
   if(wire){
     // Transmit only static drawing instructions for this area. No callbacks,
     // action map, triggers, room names or links leave the rules worker.
     const {outdoor,walls,stairs,cells,land,interior}=area;
     const models={};
     for(const o of objects)if(!o.live){
       for(const id of o.pieces?.map(piece=>piece[0])??[o.kind])
         if(Object.hasOwn(assets,id))models[id]=assets[id];
     }
     m.o.terrain={area:{outdoor,walls,stairs,cells,land,interior,objects,openings:edges},
       doors:[...dynamicDoors],assets:models};
   }else m.o.chunks=geometry.chunks({...area,objects,openings:edges,dynamicDoors},s,assets);
   return {orbit:m.o,ranges};
 }
 function frame(entry,s,portals,points){
   if(entry.reader==='mine-2014')return mine(s,portals,points);
   const env=entry.environment;
   if(env?.campaign!==entry.id||env.revision!==entry.pack.revision)throw Error('Stale environment');
   const area=env.areas[s.areaId];
   if(!area)throw Error('No verified environment for this area');
   validate(area,s,portals,points);
   const {orbit,ranges}=scenery(area,s,env.assets,portals);
   return {orbit,picks:picks(portals,points,ranges)};
 }
 return Object.freeze({frame,scenery,picks});
})();
if(typeof module!=='undefined')module.exports=CampaignScenery;
