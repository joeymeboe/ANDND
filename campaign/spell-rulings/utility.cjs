// Bind two existing world reducers after a paid or ritual completion.
// The decision reader alone owns the cast revision, cost and reaction phase.
'use strict';
const {handler:local,bindWorld}=require('./routes.cjs');
const {check,choice,valid}=require('./host.cjs');
const {graph}=require('../spell-world/geometry.cjs');
const Food=require('../spell-levels/3/create-food-and-water.cjs');
const Hut=require('../spell-levels/3/leomunds-tiny-hut.cjs');
function event(s,q,key){
  const {id:spell,actor,rank}=q;
  return {actor,spell,rank,targets:[],kind:'resolved',revision:s.revision,stamp:s.sceneStamp,
    instance:'world-'+actor+'-'+key};
}
function commit(s,q,source,plan,c){
  const e=event(s,q,c.instance);
  if(source===Hut)e.option=plan.color;
  const incoming={...plan,revision:s.revision,stamp:s.sceneStamp,actor:q.actor};
  const out=source.apply(s,e,incoming);
  s.resolvedWorld=out.resolvedWorld;
  if(source===Food){
    s.stores=out.stores;s.provisions=out.provisions;
  }else if(out.shelters?.[e.instance])s.shelters=out.shelters;
  else s.last.failed=true;
  s.last.worldInstance=e.instance;
}
const food={id:Food.id,level:3,casting:[[1,'action']],range:['point','feet',30],duration:['instant',null,null],
  inspect(input){
    const {s,o,q}=input;
    check(Array.isArray(o.portions)&&o.portions.length>0&&o.portions.length<=75);
    const stores=o.portions.map(x=>{
      const row=choice(s.stores,x.site);
      bindWorld(input,{kind:'point',range:30,sight:false},row.position);
      check(!row.carriedBy||row.carriedBy===q.actor);
      return {at:row.position,holder:row.carriedBy,free:row.free,kind:row.kind};
    });
    // Dry-run only for host-known capacities, accessibility and exact sums.
    const e=event(s,q,'preview');
    Food.apply(s,e,{actor:q.actor,stamp:e.stamp,revision:s.revision,portions:o.portions});
    return {stores};
  },
  apply(s,{q,o},facts,c){commit(s,q,Food,{portions:o.portions},c)}
};
const hut={id:Hut.id,level:3,ritual:true,casting:[[1,'minute']],range:['hemisphere','feet',10],
  duration:['timed','hour',8],seconds:28800,material:{id:'crystal-bead'},
  inspect(input){
    const {site,o,unit}=input,room=site.dome;
    bindWorld(input,{kind:'self',range:0});
    check(room?.reviewed===true&&room.static===true&&room.complete===true&&room.flatFloor===true&&
      valid(o.color)&&room.colorChoices.includes(o.color));
    graph(site).position(unit.position);
    // Contents stay out of the menu and its approval. The reducer checks
    // everyone present in the measured volume at completion only.
    return {place:unit.place,static:true,complete:true,flatFloor:true,color:o.color,
      colorChoices:room.colorChoices,cells:site.cells};
  },
  apply(s,{q},facts,c){commit(s,q,Hut,facts,c)}
};
function handler(id,lookup){
  check(id===Food.id||id===Hut.id);
  return local(id===Food.id?food:hut,lookup);
}
module.exports=Object.freeze({handler});
