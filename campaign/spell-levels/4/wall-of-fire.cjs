'use strict';
// PHB 2014 p. 285. The approved grid projects a one-foot wall onto the
// occupied cells. Only those cells block sight or trigger an entry.
const {isDeepStrictEqual:equal}=require('node:util');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='wall-of-fire',level=4;
const config={id,level,range:120,seconds:60,save:true,material:'phosphorus'};
const effect=(rank,dc)=>({dc,save:{ability:'dex',half:true},damage:{type:'fire',count:rank+1,sides:8}});
function spec(row,grant){
  check(equal(row.duration,[['timed','minute',1]])&&equal(row.saves,['dexterity'])&&
    equal(row.damageTypes,['fire']));
  return S.rule(config).spec(row,grant);
}
function inspect(s,a,f,scene){
  check(a.solid===true&&a.clearance===true&&a.gridApproved===true&&
    Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&Number.isSafeInteger(s.clock+60));
  const base=[],height=a.height??20;
  check([5,10,15,20].includes(height));
  let chosen;
  if(a.shape==='line'){
    check(['q','r'].includes(a.axis)&&Number.isInteger(a.feet)&&a.feet>=5&&a.feet<=60&&a.feet%5===0&&
      ['positive','negative'].includes(a.hotSide));
    const origin=f.aim(a.start),across=a.axis==='q'?'r':'q';
    for(let i=0;i<a.feet/5;i++){
      const at=f.aim({...origin,[a.axis]:origin[a.axis]+i});
      if(i)check(f.map.edge(base.at(-1),at)||f.map.edge(at,base.at(-1)));
      base.push(at);
    }
    chosen=p=>a.hotSide==='positive'?p[across]>origin[across]:p[across]<origin[across];
  }else{
    check(a.shape==='ring'&&[10,20].includes(a.diameter)&&['inside','outside'].includes(a.hotSide));
    // As for Wall of Water, the center is the intersection of four cells.
    const center=f.aim(a.center),outer=a.diameter/10;
    const radial=p=>Math.hypot(p.q-center.q+.5,p.r-center.r+.5);
    for(let q=-outer;q<outer;q++)for(let r=-outer;r<outer;r++){
      const p=S.offset(center,q,r),d=radial(p);
      if(d>=outer-1&&d<=outer)base.push(f.aim(p));
    }
    chosen=p=>a.hotSide==='inside'?radial(p)<outer-1:radial(p)>outer&&radial(p)<=outer+2;
  }
  const cells=[],hot=[];
  for(const sample of f.site.cells){
    const p=S.point(sample),z=p.z-base[0].z;
    if(z<0||z*5>=height)continue;
    if(base.some(b=>b.q===p.q&&b.r===p.r))cells.push(p);
    else if(chosen(p)&&base.some(b=>{
      const from={...b,z:p.z};
      if(distance(from,p)>10||!S.has(f.site.cells,from))return false;
      const ray=scene.ray(from,p);
      check(typeof ray?.clear==='boolean');return ray.clear;
    }))hot.push(p);
  }
  // Multiple copies on the same squares need a precedence ruling.
  const footprint=cells.concat(hot);
  check(!S.active(s,f.place).some(x=>x.spell===id&&x.caster!==a.actor&&
    x.surface.cells.concat(x.surface.hot).some(p=>S.has(footprint,p))));
  const ids=f.creatures(cells),selection={ids,cover:ids.map(()=>0)};
  const fire=effect(a.rank);
  Saves.validate(s,{id,actor:a.actor,rank:a.rank},fire,selection);
  return {area:{shape:a.shape,hotSide:a.hotSide,height,thickness:1,cells,hot},selection,
    auras:Saves.hasAuras(s)?Saves.measure(s,fire,selection,scene):null};
}
function handler(lookup){
  function read(scene){
    return S.rule({...config,inspect:(s,a,f)=>inspect(s,a,f,scene),
      create(s,link,{area,selection},die){
        Object.assign(link.surface,area,{entered:{},end:{}});
        if(!selection.ids.length)return;
        // One damage roll for the initial occupants, with independent saves
        // against the same measured pre-payment scene.
        const staged={...s,revision:scene.revision};
        const events=Saves.apply(staged,s.last.choice,effect(link.rank,link.dc),selection,die,scene);
        Object.assign(s,staged,{revision:link.instance});
        s.last.events=events;
      }
    }).handler(lookup);
  }
  return Object.freeze({id,level,spec,kind:'local-effect',
    bind:(s,q,scene,...args)=>read(scene).bind(s,q,scene,...args),
    finish:(s,n,scene,...args)=>read(scene).finish(s,n,scene,...args)});
}
function sight(s,place,path,base){
  const ray=Z.sight(s,place,path,base);
  if(S.active(s,place).some(x=>x.spell===id&&path.some(p=>S.has(x.surface.cells,p))))ray.visible=false;
  return ray;
}
function burn(s,link,k,die,scene){
  const u=subject(s,k),event={id:k,caster:link.caster,instance:link.instance};
  check(!u.dead&&u.kind!=='object'&&u.occupies!==false&&(u.width??1)===1&&
    (!scene||scene.id===u.place&&scene.revision===s.revision));
  damage(s,event,{type:'fire',...dice(die,8,link.rank+1)},{magical:true,auraScene:scene},die);
  return event;
}
function onEnter(s,link,k,die,scene){
  const u=subject(s,k);
  check(link.spell===id&&S.active(s,u.place).includes(link)&&S.has(link.surface.cells,u.position)&&
    link.surface.entered[k]===s.turnNo);
  return burn(s,link,k,die,scene);
}
function end(s,e,draw,sceneFor){
  const src=S.source(s,e,id),t=src.surface,p=subject(s,e.actor).position;
  check(!s.focusSave&&e.kind==='end'&&e.actor===s.turn.active&&e.turn>(t.end[e.actor]??-1)&&
    (S.has(t.cells,p)||S.has(t.hot,p)));
  const world=structuredClone(s),link=S.source(world,e,id),{die,rolls}=ledger(draw);
  link.surface.end[e.actor]=e.turn;
  const event=burn(world,link,e.actor,die,sceneFor?.(world,e.actor));
  world.revision++;
  return {world:Links.reconcile(s,world),events:[{...event,rolls}]};
}
const step=(...args)=>require('../../spell-engine/fields.cjs').step(...args);
module.exports={id,level,spec,handler,step,onEnter,end,sight};
