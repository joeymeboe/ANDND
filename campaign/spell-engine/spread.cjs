'use strict';
// Cloudkill and Insect Plague both spread around corners. Only edges
// approved for spread contribute to the measured twenty-foot radius.
const S=require('../spell-world/surfaces.cjs');
const Z=require('../spell-world/zones.cjs');
const {hit}=require('../spell-world/recurring.cjs');
const {check,subject}=require('../spell-rulings/host.cjs');
const {graph}=require('../spell-world/geometry.cjs');
const {ledger}=require('../spell-levels/shared/bonus.cjs');
const Saves=require('./saves.cjs');
const C=require('./conditions.cjs');
const Links=require('./links.cjs');
const {step}=require('./fields.cjs');
function spread({id,range,type,material,sides,base,kind,appear,geometry}){
  function footprint(s,place,center,caster){
    const cells=graph(geometry(s,place)).burst(center,20).map(S.point);
    check(!s.effects.some(r=>r.spell===id&&r.surface?.place===place&&r.caster!==caster&&
      C.inTime(s,r)&&r.surface.cells.some(p=>S.has(cells,p))));
    return cells;
  }
  function formula(rank){
    check(Number.isSafeInteger(rank)&&rank>=5&&rank<=7);
    return {ability:'con',type,sides,count:base+rank-5};
  }
  function resolve(s,link,ids,die,scene){
    if(Saves.hasAuras(s))check(scene?.id===link.surface.place&&scene.revision===s.revision);
    return hit(s,link,{ids,cover:ids.map(()=>0)},formula(link.rank),die,scene);
  }
  function read(scene){
    return S.rule({id,level:5,range,seconds:600,material,save:true,
      inspect(s,a,f){
        check(Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&Number.isSafeInteger(s.clock+600));
        const center=f.aim(a.center),cells=footprint(s,f.place,center,a.actor);
        const ids=appear?f.creatures(cells):[];
        for(const k of ids)check(Number.isSafeInteger(s.units[k].saves?.con));
        const auras=Saves.hasAuras(s)?Saves.measure(s,{save:{half:true},damage:{type}},{ids},scene):null;
        return {center,cells,turn:s.turnNo,ids,auras};
      },
      create(s,link,{center,cells,turn,ids},die){
        Object.assign(link.surface,{center,cells,created:turn,entered:{},[kind]:{}});
        if(appear)s.last.events=resolve(s,link,ids,die,{...scene,revision:s.revision});
      }});
  }
  function spec(row,grant){
    check(row.duration[0][1]==='minute'&&row.duration[0][2]===10&&
      row.saves[0]==='constitution'&&row.damageTypes[0]===type);
    return read().spec(row,grant);
  }
  function handler(lookup){
    const bind=(s,q,scene,...args)=>read(scene).handler(lookup).bind(s,q,scene,...args);
    const finish=(s,n,scene,...args)=>read(scene).handler(lookup).finish(s,n,scene,...args);
    return Object.freeze({id,level:5,kind:'local-effect',spec,bind,finish});
  }
  function onEnter(s,link,k,die,scene){
    const u=subject(s,k);
    check(link.spell===id&&!link.suppressed&&C.inTime(s,link)&&u.place===link.surface.place&&
      u.kind!=='object'&&!u.dead&&(u.width??1)===1&&S.has(link.surface.cells,u.position));
    return resolve(s,link,[k],die,scene)[0];
  }
  function boundary(s,e,draw,sceneFor){
    const {actor:k,turn}=e;
    const src=S.source(s,e,id),t=src.surface;
    check(!s.focusSave&&turn>(t[kind][k]??-1)&&turn>=t.created);
    if(kind==='start')check(turn>t.created&&turn>(t.entered[k]??-1));
    const {world,link}=Z.boundary(s,e,id,kind);
    const {rolls,die}=ledger(draw);
    const event=onEnter(world,link,k,die,sceneFor?.(world,k));
    return {world:Links.reconcile(s,world),events:[{...event,rolls}]};
  }
  function obscured(s,place,p){
    return S.active(s,place).some(r=>r.spell===id&&S.has(r.surface.cells,p));
  }
  function sight(s,place,path,base){
    const ray=Z.sight(s,place,path,base);
    if(!path.some(p=>obscured(s,place,p)))return ray;
    return id==='cloudkill'?{...ray,visible:false}:{...ray,lightlyObscured:true};
  }
  return {id,level:5,handler,spec,formula,step,onEnter,footprint,[kind]:boundary,obscured,sight};
}
module.exports={spread};
