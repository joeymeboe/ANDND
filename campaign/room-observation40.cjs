'use strict';
// Desktop owner boundary. This is a projection of independently approved
// observations, never a source of sight, travel permission or a move command.
const {fields,check,integer,list,digest}=require('./rules-expansion/record.cjs');
const coord=p=>integer(p.q,-8192,8192)&&integer(p.r,-8192,8192);
const key=p=>p.q+','+p.r;
const validId=x=>integer(x,0,Number.MAX_SAFE_INTEGER)||typeof x==='string'&&x.length>0&&x.length<=128;
const label=(s,max=128)=>{
 check(typeof s==='string'&&s.length<=max&&s.trim()&&!/[\u0000-\u001f\u007f]/.test(s));
 return s;
};
const kind=k=>['door','up','down'].includes(k);
const bound=(o,s)=>check(o.actor===s.actor&&o.scope===s.scope);
const unavailable=()=>new Error('Room observations unavailable.');

function choices(rows){
 list(rows,0,1024);
 const out=new Map(),ids=new Set();
 for(const row of rows){
   fields(row,['index','kind'],['actionId','q','r']);
   check(integer(row.index,0,65535)&&!out.has(row.index));
   if(row.kind==='named')check(!Object.hasOwn(row,'q')&&!Object.hasOwn(row,'r'));
   else check(kind(row.kind)&&coord(row));
   if(Object.hasOwn(row,'actionId')){
     check(validId(row.actionId)&&!ids.has(row.actionId));ids.add(row.actionId);
   }
   out.set(row.index,row);
 }
 return out;
}
function project(s,actions,token,revision){
 const o=s.observation;
 if(o===null)return null;
 fields(o,['scope','actor','name','floor','at','facing','floors']);
 bound(o,s);
 if(o.at===null)return null;
 fields(o.at,['q','r']);
 check(coord(o.at)&&validId(o.floor)&&(o.facing===null||Number.isFinite(o.facing)));
 list(o.floors,1,64);
 const floors=[],names=new Map(),sources=[];
 let count=0;
 for(const row of o.floors){
   fields(row,['id','name','cells','exits']);
   check(validId(row.id)&&!names.has(row.id));
   list(row.cells,0,4096);list(row.exits,0,64);
   const cells=new Map(),here=o.floor===row.id;
   // The actor's explicitly observed point alone gives neither surrounding
   // ground nor an approach, even when a named reader action exists.
   for(const p of row.cells){
     fields(p,['q','r'],['wall','height','scenic']);
     const {q,r,wall=false,height=0,scenic=false}=p;
     check(coord(p)&&!cells.has(key(p))&&typeof wall==='boolean'&&typeof scenic==='boolean');
     check(Number.isFinite(height)&&Math.abs(height)<=64);
     cells.set(key(p),{q,r,wall,height,scenic});
   }
   const solitary=here&&!cells.size;
   if(solitary)cells.set(key(o.at),{q:o.at.q,r:o.at.r,wall:false,height:0,scenic:false});
   if(!cells.size){names.set(row.id,null);continue}
   check((count+=cells.size)<=16384);
   if(here){
     const occupied=cells.get(key(o.at));
     check(occupied&&!occupied.wall&&!occupied.scenic);
   }
   // Translate each disclosed shape around a witnessed point. Never send
   // raw floor keys, absolute survey offsets, dimensions or missing floors.
   const origin=here?o.at:cells.values().next().value;
   const local=p=>{
     const v={q:p.q-origin.q,r:p.r-origin.r};
     check(coord(v));return v;
   };
   const floor={id:floors.length,name:label(row.name),
     cells:[...cells.values()].map(p=>({...local(p),wall:p.wall,height:p.height})),links:[]};
   names.set(row.id,floor.id);floors.push(floor);
   sources.push({floor,cells,row,here,solitary,local});
 }
 check(Number.isInteger(names.get(o.floor)));
 for(const {floor,cells,row,here,solitary,local} of sources){
   if(!here||solitary)continue;
   const used=new Set();
   for(const exit of row.exits){
     fields(exit,['q','r','kind','index'],['to']);
     check(kind(exit.kind)&&integer(exit.index,0,65535)&&coord(exit)&&!used.has(exit.index));
     used.add(exit.index);
     const c=cells.get(key(exit)),choice=actions.get(exit.index);
     if(!c||c.wall||c.scenic||!choice||choice.kind!==exit.kind||
        choice.q!==exit.q||choice.r!==exit.r)continue;
     const id=token(choice.index);
     if(id===null)continue;
     const link={...local(exit),kind:exit.kind,id};
     if(Object.hasOwn(exit,'to')&&Number.isInteger(names.get(exit.to)))link.to=names.get(exit.to);
     floor.links.push(link);
   }
 }
 return {revision,floor:names.get(o.floor),active:{name:label(o.name),q:0,r:0,facing:o.facing},floors};
}
function walk(s,actions){
 const t=s.trail;
 if(t===undefined||t===null)return null;
 fields(t,['scope','actor','visits','exits']);bound(t,s);
 list(t.visits,1,4096);list(t.exits,0,64);
 const visits=t.visits.slice(-5).map(v=>label(v,256)),exits=[],used=new Set();
 for(const x of t.exits){
   fields(x,['index','label']);check(integer(x.index,0,65535)&&!used.has(x.index));
   used.add(x.index);
   if(actions.has(x.index))exits.push(label(x.label,256));
 }
 return {visits,exits};
}
function open(role,latest){
 if(role!=='editor'||typeof latest!=='function')throw unavailable();
 let active=null,epoch=0;
 function discard(){active=null;epoch++}
 function read(wire){
   const s=structuredClone(latest());
   fields(s,['scope','actor','viewRevision','observation','choices'],['trail']);
   check(typeof s.scope==='string'&&/^[a-f0-9]{64}$/.test(s.scope));
   check(validId(s.actor)&&integer(s.viewRevision,0,Number.MAX_SAFE_INTEGER));
   const actions=choices(s.choices);
   const indices=new Map();
   const token=index=>{
     const id=actions.get(index).actionId??(wire?null:index);
     if(id!==null){check(!indices.has(id));indices.set(id,index)}
     return id;
   };
   const revision=s.viewRevision;
   const chart=project(s,actions,token,revision);
   const trail=walk(s,actions);
   return {wire:{revision,chart,trail},seal:digest(JSON.stringify(s)),indices,actions};
 }
 function build(wire){
   discard();const seq=epoch;
   try{
     const p=read(wire);
     check(seq===epoch);
     if(!p.wire.chart&&!p.wire.trail)return null;
     active={wire,revision:p.wire.revision,seal:p.seal,indices:p.indices};
     return p.wire;
   }catch{return null}
 }
 function packet(){return build(true)}
 function capture(){return build(false)?.chart??null}
 function action(id,revision){
   const p=active;
   if(!p||p.revision!==revision||!p.indices.has(id))return null;
   discard();const seq=epoch;
   try{
     const fresh=read(p.wire),index=p.indices.get(id),choice=fresh.actions.get(index);
     check(seq===epoch&&fresh.seal===p.seal&&choice);
     return Object.hasOwn(choice,'actionId')?{index,actionId:choice.actionId}:{index};
   }catch{return null}
 }
 function select(id,revision){return action(id,revision)?.index??null}
 return Object.freeze({capture,packet,action,select,discard});
}

// Portable browser function. Supply the existing ContextMap, pass only
// packet() data to update(), and return the two opaque parameters to the
// original desktop closure. A cleared or replaced panel cannot dispatch.
function connect(host,ContextMap,onChoice){
 const doc=host.ownerDocument,mini=doc.createElement('div'),trail=doc.createElement('details');
 host.replaceChildren(mini,trail);
 let current=null,high=-1,disposed=false;
 const map=ContextMap.mount(mini,typeof onChoice==='function'?{onPassage:choose}:{});
 function clear(){
   current=null;map.update(null);mini.hidden=true;
   trail.open=false;trail.hidden=true;trail.replaceChildren();
 }
 function choose(id,rev){
   if(!current||current.revision!==rev||!host.isConnected||!host.contains(mini)||!host.contains(trail))return;
   clear();onChoice(id,rev);
 }
 function update(packet){
   if(disposed)return false;
   if(!packet){clear();return false}
   if(!Number.isSafeInteger(packet.revision)||packet.revision<high)return false;
   if(packet.revision===high&&current&&JSON.stringify(current)===JSON.stringify(packet))return false;
   clear();high=packet.revision;
   try{
     if(packet.chart){
       if(packet.chart.revision!==high)return false;
       mini.hidden=false;map.update(packet.chart);
     }
     if(packet.trail){
       const {visits,exits}=packet.trail;
       if(!visits.length)throw Error();
       const title=doc.createElement('summary'),items=doc.createElement('ol');
       title.textContent='Here · '+visits[visits.length-1];
       title.style.cssText='min-height:44px;line-height:1.4;padding:12px 6px;overflow-wrap:anywhere';
       items.setAttribute('aria-label','Recent visits');
       for(const name of visits){
         const li=doc.createElement('li');li.textContent=name;items.append(li);
       }
       trail.append(title,items);
       if(exits.length){
         const available=doc.createElement('ul');
         available.setAttribute('aria-label','Known exits');
         for(const text of exits){
           const li=doc.createElement('li');li.textContent=text;available.append(li);
         }
         trail.append(available);
       }
       trail.hidden=false;
     }
     current=packet;
     return true;
   }catch{clear();return false}
 }
 function back(){
   if(disposed)return false;
   if(map.back())return true;
   if(!trail.open)return false;
   trail.open=false;trail.querySelector('summary')?.focus({preventScroll:true});return true;
 }
 function destroy(){
   if(disposed)return;
   clear();disposed=true;map.destroy();mini.remove();trail.remove();
 }
 clear();
 return Object.freeze({update,back,clear,destroy});
}

// The opening grants visits and current labels only. A named room or a
// displayed model never supplies even one survey square to the minimap.
function opening(dm,saved,head,viewRevision,allowedIds){
 try{
   check(allowedIds===undefined||allowedIds instanceof Set);
   const state=dm.restore(saved,head),v=dm.view(state),scene=dm.scene(state),area=dm.catalog();
   const k=scene.actor,play=state.play;
   check(v.head===head&&scene.head===head&&dm.head(state)===head&&state.revision===dm.revision);
   check((k==='hero'||k==='ally')&&v.actor===k&&play.actor===k&&v.pending===scene.pending&&!area.journey);
   check(!scene.paused&&!v.paused);
   const names=new Map(area.places.map(p=>[p.id,p.name]));
   const routes=new Map(area.routes.map(r=>[r.id,r]));
   const observed=[area.entry],used=new Set();
   // Require a committed go receipt including this traveler. A report,
   // another member's solo inspection or a displayed proposal is insufficient.
   for(const receipt of play.history){
     if(receipt.action.verb!=='go'||!receipt.audience.includes(k))continue;
     const route=routes.get(receipt.action.id),at=observed.at(-1);
     check(route&&(route.from===at||route.to===at));
     observed.push(route.from===at?route.to:route.from);used.add(route.id);
   }
   const actual=scene.visited[k];
   check(observed.length===actual.length&&observed.every((p,i)=>p===actual[i]&&names.has(p)));
   const here=scene.at[k];
   check(here===play.at[k]&&observed.at(-1)===here&&names.get(here)===v.place);
   const visits=observed.slice(-5).map(id=>names.get(id)),moves=[],exits=[];
   const byId=new Map(scene.actions.map(a=>[a.id,a]));
   check(byId.size===scene.actions.length&&byId.size===v.actions.length);
   if(!v.pending&&!v.outcome){
     for(const [index,a] of v.actions.entries()){
       if(a.verb!=='go'||(allowedIds&&!allowedIds.has(a.id)))continue;
       const offered=byId.get(a.id);
       check(offered?.verb==='go'&&offered.label===a.label);
       const r=routes.get(offered.target);
       check(r&&(r.from===here||r.to===here)&&offered.destination===(r.from===here?r.to:r.from));
       if(r.needs?.length&&!r.needs.every(f=>play.known[k].includes(f))&&
          !(used.has(r.id)&&play.sharedRoutes.includes(r.id)))continue;
       moves.push({index,kind:'named',actionId:a.id});exits.push({index,label:a.label});
     }
   }
   return {scope:head,actor:k,viewRevision,observation:null,choices:moves,
     trail:{scope:head,actor:k,visits,exits}};
 }catch{throw unavailable()}
}
module.exports={open,opening,connect};
