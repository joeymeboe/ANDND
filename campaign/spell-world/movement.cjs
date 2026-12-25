'use strict';
// Host event reducer. Turn is the active turn serial, independent of which
// creature moves or who forced it. A moved area does not move the occupants.
const {graph,key}=require('./geometry.cjs');
function check(v){if(!v)throw Error('Invalid spell movement.')}
function step(input,geometry,command){
  check(require('./pending.cjs').settled(input));
  require('./roster.cjs').ready(input);
  const map=graph(geometry);
  const {kind,subject,revision}=command;
  check(Number.isSafeInteger(revision)&&revision===input.revision&&Number.isSafeInteger(input.turnNo));
  const world=structuredClone(input),events=[];
  const {areas,units}=world;
  const byId=id=>{check(Object.hasOwn(units,id));return units[id]};
  const interior=(area,p)=>area.cells.some(c=>key(c)===key(p));
  const footprint=cells=>{
    check(Array.isArray(cells)&&cells.length&&new Set(cells.map(key)).size===cells.length);
    return cells.map(p=>({...map.position(p)}));
  };
  const slot=id=>{check(Object.hasOwn(areas,id));return areas[id]};
  const place=units[subject]?.place;
  const registered=Object.entries(areas).filter(([,a])=>!a.place||a.place===place);
  for(const [,a] of registered)footprint(a.cells);
  function contact(id,a,reason){
    if(a.exempt.includes(subject)||!(reason==='enter'?a.onEntry:a.onStart))return;
    const ledger=reason==='enter'?a.entered:a.started;
    if(ledger[subject]===world.turnNo)return;
    ledger[subject]=world.turnNo;
    events.push({area:id,subject,reason,turn:world.turnNo});
  }
  if(kind==='area'){
    const a=slot(command.area);check(a.movable);
    a.cells=footprint(command.cells);
  }else if(kind==='end'){
    slot(command.area);delete areas[command.area];
  }else if(kind==='start'){
    check(command.turnNo===world.turnNo+1);
    world.turnNo=command.turnNo;
    const {position}=byId(subject);map.position(position);
    for(const [id,a] of registered)if(interior(a,position))contact(id,a,'start');
  }else{
    check(['walk','forced'].includes(kind)&&Array.isArray(command.path)&&command.path.length>0);
    check(require('./altitude.cjs').settled(world,subject));
    const u=byId(subject);
    // Wider bodies and mounts require reviewed whole-footprint paths.
    check((u.width??1)===1&&!u.rider&&!u.mount);
    // Build temporary cage walls once per path. They cannot outlive the
    // source, replace a permanent wall or get serialized into the result.
    const barriers=world.effects?.some(e=>e.spell==='forcecage')?
      require('../spell-levels/7/forcecage.cjs').project(world,u.place):world;
    let left=kind==='walk'?u.remaining:command.feet;
    check(Number.isSafeInteger(left)&&left>=0);
    for(const cell of command.path){
      const prev=u.position,to=map.position(cell),edge=map.edge(prev,to);
      if(world.wards)require('./sites.cjs').allowed(world,geometry,subject,kind,prev,to);
      const hut=world.shelters&&require('../spell-levels/3/leomunds-tiny-hut.cjs');
      const wall=registered.some(([,a])=>a.barrier&&interior(a,to))||
        (barriers.walls&&require('./space.cjs').blocked(barriers,u.place,prev,to))||
        (hut&&!hut.permits(world,u.place,prev,to,u.kind==='object'?'object':'creature',subject));
      const occupied=Object.values(units).some(v=>v!==u&&!v.dead&&v.occupies!==false&&
        v.place===u.place&&require('./space.cjs').covers(v,to));
      const difficult=kind==='walk'&&registered.some(([,a])=>a.difficult&&interior(a,to))&&
        !require('../spell-levels/4/freedom-of-movement.cjs').active(world,subject);
      const cost=(edge?.feet??5)*(difficult?2:1);
      // An occupied square is usually impassable. A reviewed Kinetic
      // Jaunt walk retains the ordinary terrain cost and a last clear cell.
      const pass=kind==='walk'&&(occupied||world.jauntPassage)&&
        world.effects?.some(e=>e.spell==='kinetic-jaunt'&&e.target===subject);
      if(world.jauntPassage)check(pass);
      if(!edge?.walk||wall||(occupied&&!pass)||cost>left){
        check(kind==='forced');
        events.push({subject,reason:'stopped',at:{...prev}});break;
      }
      if(pass)require('../spell-levels/2/kinetic-jaunt.cjs').record(world,subject,prev,to,occupied);
      left-=cost;u.position={...to};
      // Leaving and returning in one path still ends a stationary shelter.
      if(hut)world.shelters=hut.reconcile(world).shelters;
      for(const [id,a] of registered)if(interior(a,to)&&!interior(a,prev))contact(id,a,'enter');
    }
    if(kind==='walk')u.remaining=left;
  }
  world.revision++;
  return {world,events};
}
function area(cells,policy={}){
  const {onEntry=false,onStart=false,movable=false,exempt=[],difficult=false,barrier=false}=policy;
  return {cells:structuredClone(cells),onEntry,onStart,movable,exempt:exempt.slice(),
          difficult,barrier,entered:{},started:{}};
}
module.exports={step,area};
