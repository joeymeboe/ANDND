'use strict';
const {Area,Square}=require('./game-runtime.cjs');
const {valid,integer,id,plain,keys,freeze,copy,canonical,hash,parse}=Area;
const MAX_COMMANDS=1500;
const pos=([q,r])=>({q,r});
const digest=x=>hash(canonical(x));

function compile(input){
  const spec=freeze(parse(canonical(input)));
  keys(spec,'format entry maps routes notices','events');
  if(spec.events!==undefined)require('./expedition-clock.cjs').clock(spec.events);
  const {entry,maps,routes,notices}=spec;
  valid(spec.format==='andnd.expedition.1'&&Array.isArray(maps)&&integer(maps.length,2,32),'Expected 2–32 sites');
  const sites=new Map(),edges=new Map();
  for(const map of maps){
    valid(id(map.id)&&!sites.has(map.id),'Invalid or duplicate site');
    valid((map.startLevel??5)===(maps[0].startLevel??5),'Party level mismatch');
    const m=Square.map(map);
    valid(map.floors.length===1&&!map.item&&!map.floors[0].links.length,'Use a single encounter floor');
    const grid=m.get(map.entry),foe=pos(map.encounter.at),hero=pos(map.start.hero);
    valid(grid.sight({units:{}},hero,foe).clear,'The hero must see the encounter');
    // A retreat or a teleport can put the whole party behind cover. Every
    // landable square needs a walking route back into the encounter.
    const key=p=>p.q+','+p.r;
    const connected=new Map([[key(foe),foe]]);
    for(const p of connected.values())for(const q of grid.neighbors(p))connected.set(key(q),q);
    valid(grid.cells.every(p=>p.block||connected.has(key(p))),'Isolated encounter squares');
    sites.set(map.id,m);
    edges.set(map.id,new Map());
  }
  valid(sites.has(entry),'Unknown entry');
  valid(Array.isArray(routes)&&routes.length<=128,'Invalid routes');
  for(const link of routes){
    keys(link,'from to minutes','requires');
    const {from,to,minutes,requires}=link;
    valid(sites.has(from)&&sites.has(to)&&from!==to&&!edges.get(from).has(to),'Broken or duplicate route');
    valid(integer(minutes,0,1440)&&(requires===undefined||sites.has(requires)),'Invalid route duration or gate');
    edges.get(from).set(to,link);
    edges.get(to).set(from,link);
  }
  // Each reachable site can supply one permanent victory fact. Locked
  // destinations may unlock other edges, so revisit earlier edges as needed.
  const reached=new Set([entry]);
  let previous;
  do{
    previous=reached.size;
    for(const here of reached)for(const [to,r] of edges.get(here))
      if(!r.requires||reached.has(r.requires))reached.add(to);
  }while(reached.size>previous);
  valid(reached.size===sites.size,'Disconnected or circular route gates');
  valid(Array.isArray(notices)&&notices.length<=128,'Invalid consequences');
  for(const n of notices){
    keys(n,'at after text');
    valid(sites.has(n.at)&&sites.has(n.after)&&plain(n.text,240),'Invalid notice');
  }

  const world=digest(spec);
  function load(raw,expectedHead){
    const packet=parse(raw,4*1024*1024,24);
    keys(packet,'format run startSeed heroClass world head history');
    const {format,run,startSeed,heroClass,head,history}=packet;
    valid(format==='andnd.expedition-save.1'&&packet.world===world,'Save version or content mismatch');
    valid(expectedHead===undefined||head===expectedHead,'Stale expedition save');
    valid(Array.isArray(history)&&history.length<=MAX_COMMANDS,'Bad expedition history');
    throw Error('Historical save requires a verified reader');
  }
  return Object.freeze({world,load});
}
module.exports={compile};
