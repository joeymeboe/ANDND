// Public, synthetic observations. The game never imports these functions.
// Two travelers see different parts of a shared tower. Their chronologies
// and witnessed approaches remain separate even after a group crossing.
'use strict';

function observation(chart,state){
 const {revision,floor}=chart;
 const levels=structuredClone(chart.floors);
 levels[0].links.push(
   {q:0,r:1,kind:'door',id:'bolted',locked:true,to:'sealed'},
   {q:0,r:2,kind:'door',id:'concealed',secret:true,to:'sealed'});
 levels.push({id:'sealed',name:'Unvisited annex',cells:[{q:66,r:5}],links:[]});
 const actors={};
 for(const seat of ['hero','ally']){
   const lead=seat==='hero';
   const visits=state.arrivals===0?['deck0']:state.arrivals===1?['deck0','deck1']:['deck0','deck1','deck0'];
   const known={};
   for(const room of levels.filter(f=>visits.includes(f.id))){
     const bottom=room.id==='deck0';
     // The first character observed a single-file approach. The other
     // surveyed the central hall without seeing the outbound stair.
     const cells=room.cells.filter(c=>bottom?(lead?c.q===0:c.r<4||c.q<=1):
       lead?c.r<=5:c.r<=2&&c.q<3).map(c=>c.q+','+c.r);
     if(floor===room.id){
       const {q,r}=state.positions[seat],key=q+','+r;
       if(!cells.includes(key))cells.push(key);
     }
     const links=bottom?(lead||state.arrivals?['bolted','up0']:['bolted']):['down1'];
     known[room.id]={cells,links};
   }
   actors[seat]={revision,name:state.actors[seat].name,at:state.positions[seat],
     facing:lead&&state.selected===seat?chart.active.facing:null,visits,known};
 }
 return {actors,levels,floor,revision,selected:state.selected};
}

// Personal intersection before transport. No complete source or history is
// passed to the display. A visible stair is not a known destination.
function project(frame,actor,revision){
 const {floor,levels,actors}=frame,who=actors[actor];
 if(actor!==frame.selected||revision!==frame.revision||who?.revision!==revision||
    who.visits.at(-1)!==floor)throw Error('Stale observation');
 const visible=v=>!v.hidden&&!v.secret&&!v.disabled&&v.visible!==false&&v.discovered!==false;
 const known=new Set(who.visits);
 const floors=[];
 for(const level of levels){
   if(!known.has(level.id)||!visible(level))continue;
   const {cells:seen,links:exits}=who.known[level.id];
   const cells=level.cells.filter(c=>visible(c)&&seen.includes(c.q+','+c.r))
     .map(({q,r,height,wall})=>({q,r,wall:!!wall,height:height??0}));
   if(!cells.length)continue;
   const links=[];
   for(const e of level.links){
     if(!visible(e)||!exits.includes(e.id)||!cells.some(c=>c.q===e.q&&c.r===e.r&&!c.wall))continue;
     const {q,r,id,kind}=e;
     const traversed=who.visits.some((place,i)=>i>0&&
       ((place===level.id&&who.visits[i-1]===e.to)||(place===e.to&&who.visits[i-1]===level.id)));
     links.push({id,q,r,kind,...(traversed?{to:e.to}:{}),...(e.locked?{locked:true}:{}),
       ...(level.id!==floor?{passive:true}:{})});
   }
   floors.push({id:level.id,name:level.name,cells,links});
 }
 const title=k=>floors.find(f=>f.id===k).name;
 const visits=who.visits.map(title),here=title(floor);
 const exits=floors.find(f=>f.id===floor).links.map(e=>e.locked?'Door · Locked':
   (e.kind==='up'?'Stairs up':'Stairs down')+(e.to?' · '+title(e.to):''));
 const trail={visits,exits};
 if(known.size>1)trail.byFloor={here:[here],other:[...known].filter(k=>k!==floor).map(title)};
 const active={name:who.name,q:who.at.q,r:who.at.r,facing:who.facing};
 return {revision,chart:{revision,floor,active,floors},trail};
}
module.exports={observation,project};
