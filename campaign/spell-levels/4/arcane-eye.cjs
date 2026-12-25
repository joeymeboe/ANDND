'use strict';
// PHB 2014 p. 214. Position and observations are private. A sensor has no
// body, inventory, action allowance, crossing permission or casting origin.
const {isDeepStrictEqual:equal}=require('node:util');
const {named,Conditions}=require('../../dm-spell-instant.cjs');
const {sync,check,valid,subject}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Senses=require('../../spell-rulings/senses.cjs');
const World=require('../../spell-world/targets.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const Sanctum=require('./mordenkainens-private-sanctum.cjs');
const Temple=require('../7/temple-of-the-gods.cjs');
const {permits}=require('../3/nondetection.cjs');
const id='arcane-eye',level=4,seconds=3600,target={kind:'point',range:30,sight:false};
function spec(row){
  check(row.id===id&&row.level===level&&row.components.join('')==='VSM'&&!row.costCp&&!row.consumes&&
    equal(row.casting,[[1,'action']])&&equal(row.range,['point','feet',30])&&
    equal(row.duration,[['timed','hour',1]])&&row.tags.includes('concentration'));
  return {local:true,focus:true,seconds,target,component:{verbal:true,somatic:true,material:{id:'bat-fur'}}};
}
function inspect(s,q,scene){
  const a=named(s,q),u=subject(s,q.actor),place=u.place;
  check(q.id===id&&!Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'ready')&&q.targets.length===0&&
    Number.isInteger(q.rank)&&q.rank>=level&&q.rank<=7&&Number.isSafeInteger(s.clock+seconds)&&
    scene.revision===s.revision&&scene.id===place&&a.place===place&&valid(a.region)&&valid(a.plane)&&
    a.plane===s.places[place].plane&&a.placementApproved===true&&key(q.point)===key(a.at));
  const frame=World.bind(scene,q.actor,target,q.targets,q.point);
  check(key(frame.positions[0])===key(u.position));
  const position=measured(s,place,frame.point);
  return {ids:[],at:{place,plane:a.plane,region:a.region,position:structuredClone(position)},
    stamp:s.sceneStamp,start:s.clock,from:frame.positions[0]};
}
function bind(s,q,scene,parts,g,debit){
  check(q.revision===s.revision&&g.id===id&&g.rank===q.rank&&g.pool===debit.pool);
  return {result:inspect(s,q,scene)};
}
function blocked(s,place,to,from=null){
  return Sanctum.blocks(s,place,'sensors',to,from)||Temple.blocks(s,place,'sensor',to);
}
function finish(before,after,scene,result){
  const c=completed(before,after);
  check(c?.id===id&&!after.last.local&&after.clock===before.clock&&before.sceneStamp===after.sceneStamp&&
    equal(result,inspect(before,after.last.choice,scene))&&
    !after.effects.some(t=>t.caster===c.actor&&t.concentration&&Conditions.inTime(after,t)));
  const out=structuredClone(after),at=result.at;
  // Never vary the approval to signal an undiscovered protective field.
  if(!blocked(out,at.place,at.position))
    out.effects.push({spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,
      concentration:true,start:out.clock,until:out.clock+seconds,...structuredClone(at)});
  out.last.local={id,instance:c.instance};
  return out;
}
function live(s,e){
  sync(s,e);
  const r=s.effects.find(t=>t.spell===id&&t.caster===e.actor&&t.instance===e.instance&&
    t.concentration&&!t.suppressed&&Conditions.inTime(s,t));
  check(r&&e.reviewed===true&&!s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&
    e.place===r.place&&e.region===r.region&&r.plane===e.plane&&
    r.plane===s.places[r.place].plane&&s.places[subject(s,e.actor).place]?.plane===r.plane);
  measured(s,r.place,r.position);
  return r;
}
// Same authorized place only. The scene owner attests each traversable edge
// (including a measured opening) and the region at its far end. Steps never
// relocate a unit. This action isn't another casting or a slot payment.
function move(s,e){
  const r=live(s,e),k=e.actor;
  check(e.kind==='move'&&e.turn===s.turnSerial&&Number.isSafeInteger(e.turn)&&
    Array.isArray(e.edges)&&e.edges.length>=1&&e.edges.length<=6&&
    s.turn.active===k&&!s.turn.prompt&&s.turn.actions>0&&Conditions.traits(s,k).canAct&&
    !blocked(s,r.place,r.position));
  for(const edge of e.edges){
    check(edge.place===r.place&&valid(edge.region)&&!blocked(s,r.place,edge.to,edge.from));
    measured(s,r.place,edge.from);measured(s,r.place,edge.to);
  }
  const out=Senses.change(s,{...e,option:'move'},{actor:k,revision:s.revision,spent:'action',
    edges:e.edges,plane:r.plane});
  const row=out.effects[s.effects.indexOf(r)];
  row.region=e.edges.at(-1).region;
  out.turn.actions--;
  return out;
}
function observe(s,e){
  const r=live(s,e),k=e.actor;
  check(e.kind==='observe'&&key(e.position)===key(r.position)&&Array.isArray(e.facts));
  const visible=(kind,subject)=>permits(s,{revision:s.revision,stamp:s.sceneStamp,reviewed:true,
    permitted:true,kind,subject,method:'scrying-sensor',place:r.place,region:r.region});
  const observations=[];
  if(!blocked(s,r.place,r.position)&&visible('place')){
    for(const f of e.facts){
      if(f.actor!==k||f.stamp!==s.sceneStamp||f.revision!==s.revision||f.region!==r.region||
        f.origin!==r.instance||f.kind!=='sight'||f.pathReviewed!==true||!f.permitted||!f.live)continue;
      const p=measured(s,r.place,f.at);
      if(distance(r.position,p)!==f.feet||Sanctum.blocks(s,r.place,'sight',p,r.position)||
        Temple.blocks(s,r.place,'divination',p))continue;
      if(f.subject!==undefined){
        const u=s.units[f.subject];
        if(!u||u.place!==r.place||key(u.position)!==key(p)||!visible(u.kind??'creature',f.subject))continue;
      }
      observations.push(f);
    }
  }
  return Senses.observe(s,k,r.instance,{actor:k,revision:s.revision,stamp:s.sceneStamp,plane:r.plane,
    origin:r.instance,position:r.position,observations});
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,move,observe});
