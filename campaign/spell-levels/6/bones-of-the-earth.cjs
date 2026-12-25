// XGE 2017 p. 150. Instantaneous stone, measured landing and escape.
// A damaged support queues a fall for the existing reaction owner.
'use strict';
const {check,subject}=require('../../spell-rulings/host.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {immunities,remove}=require('../../spell-engine/conditions.cjs');
const {airborne}=require('../3/fly.cjs');
const {area}=require('../../spell-world/movement.cjs');
const {land}=require('../../spell-world/space.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const W=require('../../spell-world/wards.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='bones-of-the-earth';
const label=(instance,index)=>'stone-'+instance+'-'+index;
function inspect(s,a,f){
  check(Array.isArray(a.pillars)&&a.pillars.length&&a.pillars.length<=6+2*(a.rank-6));
  const used=new Set(),occupants=new Set(),possible=[];
  const pillars=a.pillars.map((x,i)=>{
    const base=f.aim(x.point,120,true);
    check(x.ground===true&&x.widthFeet>=5&&Number.isSafeInteger(x.widthFeet)&&
      [x.height,x.clearance].every(n=>Number.isInteger(n)&&n>=5&&n%5===0)&&x.height<=30&&
      !used.has(key(base))&&!Object.values(s.areas??{}).some(t=>S.here(t,f.place)&&t.barrier&&S.has(t.cells,base)));
    used.add(key(base));
    const rise=Math.min(x.height,x.clearance),top=f.cell({...base,z:base.z+rise/5});
    const ids=f.creatures([base]),row={base,top,blocked:rise<x.height,hp:30,name:label(s.revision+1,i)};
    check(ids.length<=1&&!Object.values(s.units).some(u=>u.place===f.place&&u.occupies!==false&&
      u.position.q===base.q&&u.position.r===base.r&&(u.position.z??0)>base.z&&(u.position.z??0)<=top.z));
    if(ids.length){
      const k=ids[0],u=subject(s,k);
      check(['tiny','small','medium'].includes(u.size)&&typeof x.acceptLift==='boolean'&&!occupants.has(k));
      occupants.add(k);
      row.rider=k;row.voluntary=x.acceptLift;
      if(!x.acceptLift){
        const to=f.cell(x.evade);
        check(x.evadeApproved===true&&f.map.edge(base,to)?.walk&&Number.isInteger(u.saves?.dex));
        row.evade=to;possible.push({id:k,position:to});
      }
    }
    return row;
  });
  if(possible.length)check(possible.every(x=>!used.has(key(x.position)))&&land(s,s.revision,f.place,possible).arrived);
  return {pillars};
}
function apply(s,row,{pillars},draw){
  row.until=null;
  const events=[],hurt=[];
  for(const p of pillars)if(p.rider){
    const k=p.rider,u=subject(s,k);
    const result=p.voluntary?{passes:false,voluntary:true}:save(s,k,'dex',row.dc,0,draw);
    u.position={...(result.passes?p.evade:p.top)};
    const event={id:k,save:result,lifted:!result.passes};events.push(event);
    if(!result.passes&&p.blocked){
      hurt.push(event);
      if(!immunities(s,k).has('restrained')){
        (u.conditions??=[]).push({id:p.name,kind:'restrained',magical:false});p.pinned=k;
      }
    }
    delete p.rider;delete p.evade;delete p.voluntary;
  }
  if(hurt.length){
    const packet={type:'bludgeoning',...dice(draw,6,6)};
    for(const event of hurt)damage(s,event,packet,{},draw);
  }
  for(const p of pillars){
    const cells=s.places[row.place].cells.filter(x=>x.q===p.base.q&&x.r===p.base.r&&
      (x.z??0)>=p.base.z&&(x.z??0)<p.top.z);
    check(!Object.hasOwn(s.areas??={},p.name));
    s.areas[p.name]={...area(cells,{barrier:true}),place:row.place,spell:id};
  }
  s.last.events=events;W.install(s,row,{pillars});
}
function selected(s,e){
  const row=W.get(s,e,id),p=row.pillars[e.index];
  check(Number.isInteger(e.index)&&p&&subject(s,e.actor).place===row.place);
  return {row,p};
}
function fall(n,k,landing){
  const u=n.units[k];
  if(airborne(n,k))return;
  const from=S.point(u.position);
  check(landing.q===from.q&&landing.r===from.r&&landing.z<from.z&&
    land(n,n.revision,u.place,[{id:k,position:landing}]).arrived);
  (n.pendingFall??=[]).push({id:'stone-fall-'+(n.revision+1)+'-'+k,actor:k,from,
    landing:S.point(landing),feet:5*(from.z-landing.z)});
}
function escape(s,e,draw){
  const world=structuredClone(s),{row,p}=selected(world,e),u=world.units[e.actor];
  check(p.pinned===e.actor&&S.same(p.top,u.position)&&['str','dex'].includes(e.ability)&&
    e.exitApproved===true);
  const map=graph(S.geometry(s,row.place)),to=S.point(e.to);
  check(map.edge(p.top,to)?.walk&&!Object.values(world.areas).some(t=>t.barrier&&
    S.here(t,row.place)&&S.has(t.cells,to))&&land(s,s.revision,row.place,[{id:e.actor,position:to}]).arrived);
  const result=W.action(world,e.actor,row.dc,e.ability,e,draw);
  if(result.passes){
    remove(world,e.actor,p.name);delete p.pinned;u.position=to;
    if(e.landing)fall(world,e.actor,S.point(map.position(e.landing)));
  }
  world.revision++;return {world,result};
}
function strike(s,e){
  const n=structuredClone(s),{row,p}=selected(n,e);
  check(p.hp>0&&e.paid===true&&Number.isInteger(e.natural)&&e.natural>=1&&e.natural<=20&&
    Number.isSafeInteger(e.total)&&Number.isSafeInteger(e.resolvedDamage)&&e.resolvedDamage>=0);
  if(e.natural===20||e.natural!==1&&e.total>=5)p.hp=Math.max(0,p.hp-e.resolvedDamage);
  if(!p.hp){
    const cells=n.places[row.place].cells.filter(x=>(x.z??0)===p.base.z&&distance(x,p.base)<=10);
    n.areas[p.name]={...area(cells,{difficult:true}),place:row.place,spell:id};
    if(p.pinned){remove(n,p.pinned,p.name);delete p.pinned}
    for(const [k,u] of Object.entries(n.units))if(u.place===row.place&&S.same(p.top,u.position)&&u.occupies!==false)
      fall(n,k,p.base);
  }
  n.revision++;return n;
}
function clear(s,e){
  const n=structuredClone(s),{row,p}=selected(n,e),area=n.areas[p.name];
  check(!p.hp&&area?.difficult&&e.uninterrupted===true&&e.manual===true&&
    Number.isSafeInteger(e.started)&&e.started>=Math.max(row.start,n.clearedStone?.[e.actor]??0)&&
    n.clock-e.started>=60&&distance(n.units[e.actor].position,e.point)<=5&&S.has(area.cells,e.point));
  area.cells=area.cells.filter(c=>!S.same(c,e.point));if(!area.cells.length)delete n.areas[p.name];
  (n.clearedStone??={})[e.actor]=n.clock;n.revision++;return n;
}
module.exports={...W.rule({id,level:6,source:'xge',range:120,seconds:0,inspect,apply}),escape,strike,clear};
