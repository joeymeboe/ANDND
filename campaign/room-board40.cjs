'use strict';
// A private encounter owns its own Square board. Its exploration chart grants
// nothing to the campaign room or to another traveler's history.
const {Area:A,Square:S,DMTactics:T}=require('./game-runtime.cjs');
const {check,digest}=require('./rules-expansion/record.cjs');
const observations=require('./room-observation40.cjs');
const admission='5575a2229f0d4b448dd92c864449ef24e0656041c712e108696439238e62fcb4';

// Consume the authenticated tape once. In this edition each 'passage' is a
// direct exploration decision by the selected traveler, with a chart at the
// *origin*. A destination, walk, tactical turn or presence as a follower
// proves no such decision. No replay of increasingly long history prefixes.
function personalFloors(state,observed,actor){
 const {board}=state.battle;
 if(state.revision!==admission||observed.floors.length<2||board.waiting||
    board.members.length!==2||board.actors.ally.dead||board.actors.hero.dead)return [];
 const sources=new Map(),seen=new Set();
 for(const f of observed.floors)for(const l of f.links){
   if(sources.has(l.id))return [];
   sources.set(l.id,l.locked?null:f);
 }
 let selected='hero';
 for(const step of board.history){
   if(step.kind==='select'){
     if(!board.members.includes(step.actorId))return [];
     selected=step.actorId;
   }else if(step.kind==='passage'){
     const from=sources.get(step.id);
     if(!from)return [];
     if(selected===actor&&from.id!==observed.floor)seen.add(from);
   }else if(!['finish','stop','engage','tactic'].includes(step.kind))return [];
 }
 if(selected!==actor)return [];
 // The observation adapter independently recenters each passive floor on
 // its first cell. Only this traveler's order of decisions affects tab order.
 return Array.from(seen,({name,cells},i)=>({id:i+1,name,cells,exits:[]}));
}

function passages(visible,floor,available,v){
 const titles=new Map();
 for(const l of visible){
   const label=l.kind==='up'?'Go upstairs':l.kind==='down'?'Go downstairs':'Go to '+l.label;
   // Even a second visible door with the same title makes this ambiguous.
   titles.set(label,titles.has(label)?null:l);
 }
 const choices=[],exits=[];
 for(const option of available){
   const route=titles.get(option.label);
   if(!route||route.locked||option.confirm||available.filter(x=>x.label===option.label).length!==1)continue;
   const marker=floor.links.find(l=>l.id===route.id);
   if(!marker||marker.locked||marker.kind!==route.kind||
      marker.q!==route.from[0]||marker.r!==route.from[1])continue;
   // With destination labels withheld, two identical control captions or
   // overlapping pins would be indistinguishable to the player.
   if(floor.links.some(l=>l!==marker&&(l.kind===marker.kind||l.q===marker.q&&l.r===marker.r)))continue;
   const label=[option.label,option.cost].filter(Boolean).join(' · ');
   const ids=v.actions.filter(x=>x.verb==='tactic'&&x.label===label);
   if(ids.length!==1)continue;
   // Compare the writer's exact head-bound select choice. Never emit a
   // locally constructed ID or activate from a matching title alone.
   const expected=digest(A.canonical([v.head,{op:'select',choice:option.choice}]));
   if(ids[0].id!==expected)continue;
   const point={kind:marker.kind,q:marker.q,r:marker.r,index:option.choice};
   exits.push(point);choices.push({...point,actionId:ids[0].id});
 }
 return {choices,exits};
}

function chart(dm,saved,head){
 try{
   const state=dm.restore(saved,head),s=state.play,b=state.battle;
   if(!b?.active||s.pending||s.ending||s.trip||s.writer!=='app')return null;
   check(state.revision===dm.revision&&dm.head(state)===head);
   const {board}=b,{map,at}=dm.catalog().encounter;
   const observed=S.chart(map,board);
   // Square intentionally withholds terrain during initiative and defeat.
   // The tactical menu grants no geometry, including the active position.
   if(!observed)return null;
   const actor=T.owner(board),v=dm.view(state);
   check(actor===s.actor&&actor===board.selected&&actor===v.actor&&s.at[actor]===at);
   check(v.head===head&&v.pending&&new Set(v.actions.map(a=>a.id)).size===v.actions.length);
   const {revision,active}=observed,here=observed.floors.find(f=>f.id===board.floor);
   check(here&&observed.floor===board.floor&&revision===board.revision);
   const own=board.positions[actor];
   check(active.name===board.actors[actor].name&&active.q===own.q&&active.r===own.r);
   const view=T.view(map,board,{play:s.play,actor,revision});
   check(view.actor===actor&&view.revision===revision);
   const {links,grid,units}=S.view(S.map(map),board);
   const {choices,exits}=passages(links,here,b.review||board.walk?[]:view.choices,v);
   // Square.chart faces a guardian seen by any party member. Only retain
   // that bearing on direct sight. Use the same neutral Square pose if the
   // guardian is absent, unseen by everyone or seen solely by a companion.
   const sees=units.guardian&&grid.sight({units},units[actor],units.guardian).visible;
   const facing=sees?active.facing:.28*180/Math.PI;
   const observation={scope:head,actor,name:active.name,floor:0,
     at:{q:active.q,r:active.r},facing,
     floors:[{id:0,name:here.name,cells:here.cells,exits},...personalFloors(state,observed,actor)]};
   const panel=observations.open('editor',()=>({scope:head,actor,viewRevision:revision,choices,observation}));
   try{return panel.packet()?.chart??null}finally{panel.discard()}
 }catch{return null}
}
module.exports={chart};
