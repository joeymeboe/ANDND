'use strict';
// PHB 2014 p. 240. The route stays on a single authorized measured graph.
// No travel, destination discovery, hidden branch ID or safety assessment.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,valid}=require('../../spell-rulings/host.cjs');
const {handler,bindWorld,effect,follow}=require('../../spell-rulings/routes.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const id='find-the-path',seconds=86400;
const material={alternatives:[[
  {id:'divinatory-tools',minCopper:10000,quantity:1,consume:false},
  {id:'route-object',minCopper:0,quantity:1,consume:false}
]]};
function items({o},plan){
  check(plan.method==='bundle'&&!plan.consume&&plan.items.some(x=>
    x.type==='route-object'&&x.itemId===o.keyItem&&x.reserved===1));
}
function inspect(input){
  const {o,s,site}=input;
  bindWorld(input,{kind:'self',range:0});
  const goal=choice(s.destinations,o.destination);
  const token=choice(s.routeObjects,o.keyItem);
  check(goal.authorized===true&&goal.familiar?.includes(o.actor)&&
    typeof goal.fixed==='boolean'&&typeof goal.specific==='boolean'&&valid(goal.plane)&&valid(site.plane)&&
    token.verified===true&&token.owner===o.actor&&token.from===o.destination);
  if(!goal.fixed||!goal.specific||goal.plane!==site.plane)return {failed:true};
  check(goal.place===o.place&&site.routeComplete===true);
  graph(site).position(goal.position);
  return {goal:{position:goal.position,plane:goal.plane,place:goal.place}};
}
function apply(next,{o},facts,c){
  if(facts.failed){next.last.failed=true;return}
  effect(next,c,c.actor,seconds,{concentration:true,goal:facts.goal,destination:o.destination});
}
// All graph edges span one measured square. The physical shortest route
// ignores terrain costs. Return only a first choice the host can offer.
function guidance(s,e){
  const link=follow(s,e,id),site=s.places[e.place],goal=link.goal;
  if(site.plane!==goal.plane)return null;
  const live=choice(s.destinations,link.destination);
  check(goal.place===e.place&&site.routeComplete===true&&live.authorized===true&&
    live.plane===goal.plane&&live.fixed===true&&live.specific===true&&live.place===goal.place&&
    equal(live.position,goal.position));
  const ground=restricted({...s,walls:s.walls??{}},e.place),g=graph(ground);
  const from=g.position(s.units[e.actor].position),to=g.position(goal.position);
  const previous=new Map();
  for(const edge of ground.links)if(edge.walk){
    const k=key(edge.to);
    if(!previous.has(k))previous.set(k,[]);
    previous.get(k).push(key(edge.from));
  }
  const queue=[key(to)],lengths=new Map([[key(to),0]]);
  for(let i=0;i<queue.length;i++){
    const k=queue[i];
    for(const prior of previous.get(k)??[])if(!lengths.has(prior)){
      lengths.set(prior,lengths.get(k)+1);queue.push(prior);
    }
  }
  const feet=distance(from,to);
  const direction=[to.q-from.q,to.r-from.r,(to.z??0)-(from.z??0)];
  const steps=lengths.get(key(from));
  let next=null;
  if(e.branches){
    check(Array.isArray(e.branches)&&new Set(e.branches.map(x=>x.id)).size===e.branches.length);
    for(const branch of e.branches){
      check(valid(branch.id)&&branch.permitted===true&&g.edge(from,branch.to)?.walk===true);
      if(steps&&lengths.get(key(branch.to))===steps-1)next??=branch.id;
    }
  }
  return {feet,direction,next};
}
const def={id,level:6,seconds,material,copper:10000,focus:true,casting:[[1,'minute']],
  range:['point','self',null],duration:['timed','day',1],inspect,items,apply};
module.exports=Object.freeze({id,level:6,handler:lookup=>handler(def,lookup),guidance});
