// XGE 2017 p. 170. A reviewed projection records exactly which 5-foot
// section a ray or ground movement crosses. A shattered section stays dry.
'use strict';
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const id='wall-of-water';
function inspect(s,a,f){
  const cells=[];
  if(a.shape==='line')cells.push(...Z.straight(a,f,1));
  else{
    check(a.shape==='ring'&&a.ground===true&&a.gridApproved===true&&a.clearance===true&&
      [10,20].includes(a.diameter));
    const center=f.aim(a.center,60,true),outer=a.diameter/10;
    for(let q=-outer;q<outer;q++)for(let r=-outer;r<outer;r++){
      const d=Math.hypot(q+.5,r+.5);
      if(d>=outer-1&&d<=outer)cells.push(f.cell(S.offset(center,q,r)));
    }
  }
  return {height:a.shape==='line'?10:20,thickness:1,panes:cells.map(cell=>({cell,hp:null}))};
}
function create(s,link,t){Object.assign(link.surface,t)}
function crossed(t,path){
  return t.panes.filter(x=>x.hp===null&&S.has(path.slice(1,-1),x.cell));
}
// Apply at the attack/ray owner before its other modifiers and defenses.
// A ray entering water can attack a target in it, whereas fire must pass
// through the wet section to suffer the damage reduction.
function ray(s,place,path,{rangedWeapon=false,fire=0}){
  check(typeof rangedWeapon==='boolean'&&Number.isSafeInteger(fire)&&fire>=0);
  const walls=Z.trace(s,place,path).filter(x=>x.link.spell===id).map(x=>x.link.surface);
  const enters=walls.some(t=>t.panes.some(p=>p.hp===null&&S.has(path.slice(1),p.cell)));
  return {disadvantage:rangedWeapon&&enters,fire:walls.some(t=>crossed(t,path).length)?Math.floor(fire/2):fire};
}
function freeze(s,e){
  const link=S.source(s,e,id),place=link.surface.place;
  check(e.paid===true&&e.spellDamage==='cold'&&e.clear===true&&e.safe===true&&
    Z.trace(s,place,e.path).some(x=>x.link===link));
  const n=structuredClone(s),t=S.source(n,e,id).surface,panes=crossed(t,e.path);
  check(panes.length&&panes.every(p=>!Object.values(s.units).some(u=>u.place===place&&u.occupies!==false&&
    S.same(u.position,p.cell))));
  for(const p of panes)p.hp=15;
  n.revision++;return n;
}
function strike(s,e){
  const n=structuredClone(s),t=S.source(n,e,id).surface;
  check(e.paid===true&&Number.isSafeInteger(e.section)&&e.section>=0&&
    t.panes[e.section]?.hp>0&&Number.isSafeInteger(e.natural)&&e.natural>=1&&e.natural<=20&&
    Number.isSafeInteger(e.total)&&Number.isSafeInteger(e.resolvedDamage)&&e.resolvedDamage>=0);
  const p=t.panes[e.section];
  if(e.natural===20||e.natural!==1&&e.total>=5)p.hp=Math.max(0,p.hp-e.resolvedDamage);
  n.revision++;return n;
}
module.exports={...Z.rule({id,range:60,seconds:600,material:'drop-of-water',inspect,create}),ray,freeze,strike};
