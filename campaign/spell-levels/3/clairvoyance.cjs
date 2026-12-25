// 2014 PHB p. 222. Use a fixed approved local observation point. No unit
// or map marker is created and the observer does not gain a movement route.
'use strict';
const {handler,bindWorld,effect,follow}=require('../../spell-rulings/routes.cjs');
const {check,choice,valid}=require('../../spell-rulings/host.cjs');
const {remember,comprehends}=require('../../spell-rulings/knowledge.cjs');
const {graph,distance,key}=require('../../spell-world/geometry.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const {plan}=require('../../../game/spell-components.js');
const {permits}=require('./nondetection.cjs');
const id='clairvoyance',seconds=600,copper=10000;
const device={seeing:'glass-eye',hearing:'jeweled-horn'};
const recipe=id=>[{id,quantity:1,minCopper:copper,consume:false}];
const material={alternatives:Object.values(device).map(recipe)};
function inspect(input){
  const {unit,site,o,s,q}=input;
  bindWorld(input,{kind:'self',range:0});
  const spot=choice(site.sensors,o.location);
  check(Object.hasOwn(device,o.sense)&&spot.approved===true&&spot.available===true&&valid(spot.region)&&
    (spot.familiar?.includes(q.actor)||spot.obvious?.includes(q.actor))&&key(spot.at)===key(o.at));
  const map=graph(site);
  check(distance(map.position(unit.position),map.position(spot.at))<=5280);
  // When both devices are carried, validate the selected nonconsumed device
  // as well as the shared component reader's first viable alternative.
  const selected=plan(s.casters[q.actor],{verbal:true,somatic:true,
    material:{alternatives:[recipe(device[o.sense])]}});
  check(selected.items[0].itemId===o.focus);
  return {at:spot.at,sense:o.sense,region:spot.region,location:o.location,place:unit.place,
    focusItem:selected.items[0]};
}
// These checks depend on private wards. Run after payment and at each
// observation, never in a quote. A later seal masks the existing sensor
// without extending its duration or deciding whether the ward dispels it.
function blocked(s,{place,at}){
  return require('../4/mordenkainens-private-sanctum.cjs').blocks(s,place,'sensors',at)||
    require('../7/temple-of-the-gods.cjs').blocks(s,place,'sensor',at);
}
const rule={id,level:3,casting:[[10,'minute']],range:['point','miles',1],duration:['timed','minute',10],
  seconds,focus:true,material,copper,inspect,
  items(input,components){check(components.method==='bundle'&&!components.consume)},
  apply(s,{q},facts,c){
    const {focusItem,...sensor}=facts;
    if(!blocked(s,sensor))effect(s,c,q.actor,seconds,{...sensor,concentration:true});
  }};
function switchSense(s,e){
  const link=follow(s,e,id);
  check(s.turn.active===e.actor&&s.turn.actions>0&&Number.isSafeInteger(s.turn.actions)&&
    !s.turn.prompt&&!s.focusSave&&traits(s,e.actor).canAct&&Object.hasOwn(device,e.sense)&&link.sense!==e.sense);
  const next=structuredClone(s);
  next.effects[s.effects.indexOf(link)].sense=e.sense;
  next.turn.actions--;next.revision++;
  return next;
}
// An empty view is indistinguishable from a warded one. The private host
// creates one fresh observation list for this receiver, instant and sense.
function lines(s,e){
  const row=follow(s,e,id),spot=choice(s.places[row.place].sensors,row.location);
  check(e.place===row.place&&e.location===row.location&&e.sense===row.sense&&spot.approved===true&&
    spot.available===true&&spot.region===row.region&&key(spot.at)===key(row.at)&&Array.isArray(e.facts));
  const allow=extra=>permits(s,{...e,...extra,method:'scrying-sensor',permitted:true});
  if(blocked(s,row)||!allow({kind:'place',region:row.region}))return [];
  const out=[];
  for(const f of e.facts){
    if(f.permitted!==true||f.actor!==e.actor||f.location!==row.location||f.sense!==row.sense||
      f.stamp!==e.stamp||f.revision!==s.revision||f.observed!==true)continue;
    if(f.kind==='place'){
      if(f.region!==row.region)continue;
    }else if(!['creature','object'].includes(f.kind)||s.units[f.subject]?.place!==e.place||
      !allow({kind:f.kind,subject:f.subject}))continue;
    // Do not admit a warded speaker by relabelling speech as a place cue.
    if(f.medium==='speech'&&(f.kind!=='creature'||f.subject!==f.speaker))continue;
    if(!comprehends(s,e.actor,f,row.sense==='hearing'?'sound':'sight'))continue;
    if(!out.includes(f.words))out.push(f.words);
  }
  return out;
}
function observe(s,e){
  const next=structuredClone(s);
  for(const line of lines(s,e))remember(next,e.actor,line);
  next.revision++;
  return next;
}
function appearance(s,e){
  const row=follow(s,e,id);
  check(e.place===row.place&&e.location===row.location&&s.units[e.viewer]?.place===e.place);
  if(blocked(s,row))return null;
  return e.visible===true&&(e.seesInvisible===true||e.truesight===true)?{orb:true,luminous:true,intangible:true}:null;
}
module.exports=Object.freeze({id,level:3,handler:lookup=>handler(rule,lookup),switchSense,observe,appearance});
