'use strict';
// PHB p. 261. The beam can move without causing any creature to enter.
const {isDeepStrictEqual:equal}=require('node:util');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {check,subject,stamp}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Links=require('../../spell-engine/links.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {simultaneous}=require('../../spell-engine/attacks.cjs');
const Circle=require('../5/circle-of-power.cjs');
const Timing=require('../../../game/spell-timing.js');
// The public decision carries only a token. Rebind the trusted placement
// after an interruption while retaining its original revision and seal.
function field({id,range,material,save=true,seconds=60,saves,damageTypes,inspect,create}){
  function handler(lookup){
    function read(scene){
      return S.rule({id,level:2,range,material,save,seconds,
        inspect(s,a,f){
          check(Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&Number.isSafeInteger(s.clock+seconds));
          return {...inspect(s,a,f,scene),created:s.turnNo};
        },
        create(s,r,data,die){create(s,r,data,die,{...scene,revision:s.revision})}});
    }
    function spec(row,grant){
      check(equal(row.saves,saves)&&equal(row.damageTypes,damageTypes)&&
        equal(row.duration,[seconds===3600?['timed','hour',1]:['timed','minute',seconds/60]]));
      return read().spec(row,grant);
    }
    return Object.freeze({id,level:2,kind:'local-effect',spec,
      bind:(s,q,scene,...args)=>read(scene).handler(lookup).bind(s,q,scene,...args),
      finish:(s,n,scene,...args)=>read(scene).handler(lookup).finish(s,n,scene,...args)});
  }
  const direct=handler(s=>{
    const a=s.localChoice,prior=s.interrupt?.choice;
    check(a&&stamp(a.token));
    if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
    return {[a.token]:prior?{...a,revision:s.revision}:a};
  });
  return {...direct,handler};
}
function source(s,e,id,kind){
  const r=S.source(s,e,id);
  check(!s.focusSave&&!s.pendingBlast&&!s.pendingLevitation&&!s.pendingWhirlwindThrow&&
    !s.pendingWhirlwindFalls&&!s.spellPath&&!s.travelPending&&e.kind===kind&&e.actor===s.turn.active&&
    e.turn>=r.surface.created);
  return r;
}
function separate(s,id,place,caster,cells){
  check(!s.effects.some(r=>r.spell===id&&r.surface?.place===place&&r.caster!==caster&&
    Conditions.inTime(s,r)&&r.surface.cells.some(p=>S.has(cells,p))));
}
const id='moonbeam';
function column(s,scene,place,caster,center){
  check(scene.revision===s.revision&&scene.id===place);
  const cells=s.places[place].cells.filter(p=>{
    const z=(p.z??0)-center.z;
    if(z<0||z>=8||distance(center,{...p,z:center.z})>5)return false;
    const ray=scene.ray(center,p);check(typeof ray?.clear==='boolean');return ray.clear;
  }).map(S.point);
  check(S.has(cells,center));separate(s,id,place,caster,cells);
  return cells;
}
const rule=field({id,range:120,material:'moonseed-and-feldspar',saves:['constitution'],damageTypes:['radiant'],
  inspect(s,a,f,scene){
    const center=f.aim(a.center);
    return {center,cells:column(s,scene,f.place,a.actor,center)};
  },
  create(s,r,data){Object.assign(r.surface,data,{entered:{},start:{},locked:{}})}});
function onEnter(s,link,k,die,scene){
  const u=subject(s,k),t=link.surface;
  check(link.spell===id&&S.active(s,u.place).includes(link)&&S.has(t.cells,u.position)&&
    !u.dead&&u.kind!=='object'&&(u.width??1)===1&&Number.isSafeInteger(u.saves?.con)&&
    typeof u.shapechanger==='boolean'&&(!scene||scene.id===u.place&&scene.revision===s.revision));
  // Replacing stats or a second HP pool belongs to the form authority.
  if(u.shapechanger)check(u.appearanceOnly===true&&stamp(u.form)&&stamp(u.originalForm)&&!s.transforms?.[k]);
  const part={type:'radiant',...dice(die,10,link.rank)};
  const event={id:k,instance:link.instance,...Circle.save(s,scene,k,
    {key:'con',dc:link.dc,cover:0,half:true,magical:true,causes:[],disadvantage:u.shapechanger},die)};
  if(!event.save.passes&&u.shapechanger){
    event.reverted=u.form!==u.originalForm;u.form=u.originalForm;t.locked[k]=true;
  }
  simultaneous(s,[event],part,scene,die);
  return event;
}
function start(s,e,draw,sceneFor){
  const src=source(s,e,id,'start'),k=e.actor,t=src.surface;
  check(e.turn>t.created&&e.turn>(t.entered[k]??-1)&&e.turn>(t.start[k]??-1));
  const {world,link}=Z.boundary(s,e,id,'start'),{rolls,die}=ledger(draw);
  const event=onEnter(world,link,k,die,sceneFor?.(world,k));
  return {world:Links.reconcile(s,world),events:[{...event,rolls}]};
}
function move(s,e,scene){
  const src=source(s,e,id,'move'),t=src.surface;
  check(src.caster===e.actor&&Conditions.traits(s,e.actor).canAct&&e.turn>t.created&&
    e.pathReviewed===true&&Array.isArray(e.path)&&e.path.length&&e.path.length<=12);
  const map=graph(S.geometry(s,t.place));
  let center=t.center;
  for(const p of e.path){
    const to=S.point(map.position(p));
    check(map.edge(center,to)?.spread);center=to;
  }
  const cells=column(s,scene,t.place,e.actor,center),n=structuredClone(s);
  Object.assign(S.source(n,e,id).surface,{center,cells});
  n.turn=Timing.use(n.turn,e.actor,'action',0);
  n.revision++;return Links.reconcile(s,n);
}
function lit(s,place,p){
  return S.active(s,place).some(r=>r.spell===id&&S.has(r.surface.cells,p));
}
function preventsChange(s,k){
  const u=subject(s,k);
  return S.active(s,u.place).some(r=>r.spell===id&&r.surface.locked[k]===true&&S.has(r.surface.cells,u.position));
}
function reconcile(before,after){
  let n=after;
  for(const [i,r] of after.effects.entries())if(r.spell===id){
    for(const k of Object.keys(r.surface.locked)){
      const u=after.units[k];
      if(!r.suppressed&&u?.place===r.surface.place&&S.has(r.surface.cells,u.position))continue;
      if(n===after)n=structuredClone(after);
      delete n.effects[i].surface.locked[k];
    }
  }
  return n;
}
const step=(...args)=>require('../../spell-engine/fields.cjs').step(...args);
module.exports=Object.freeze({...rule,onEnter,start,step,move,lit,preventsChange,reconcile,field,source,separate});
