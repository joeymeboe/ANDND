'use strict';
// PHB p. 287. Keep the restraint separate from the web, so freeing one
// creature never releases every target or spends another spell slot.
const {field,separate,source}=require('./moonbeam.cjs');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Links=require('../../spell-engine/links.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='web';
const rule=field({id,range:60,material:'spiderweb',seconds:3600,saves:['dexterity'],damageTypes:['fire'],
  inspect(s,a,f,scene){
    // A layer on an attested floor / ceiling / wall is one cell deep.
    // An anchored or unsupported volume uses the entire measured cube.
    const {support}=a,corner=f.aim(a.corner),cells=[];
    check(a.supportReviewed===true&&['anchored','unsupported','layer-q','layer-r','layer-z'].includes(support));
    const count=axis=>support==='layer-'+axis?1:4;
    for(let z=0;z<count('z');z++)for(let r=0;r<count('r');r++)for(let q=0;q<count('q');q++){
      const p=f.cell({q:corner.q+q,r:corner.r+r,z:corner.z+z});
      check(scene.ray(corner,p)?.clear===true);
      cells.push(p);
    }
    separate(s,id,f.place,a.actor,cells);
    return {cells,support};
  },
  create(s,r,data){Object.assign(r.surface,data,{entered:{},start:{},difficult:true,burning:[]})}});
function sight(s,place,path,base){
  const result=Z.sight(s,place,path,base);
  if(S.active(s,place).some(r=>r.spell===id&&path.some(p=>S.has(r.surface.cells,p))))
    return {...result,lightlyObscured:true};
  return result;
}
const same=(r,t)=>r.spell===id&&r.caster===t.caster&&r.instance===t.instance;
const token=(r,k)=>'web-'+r.instance+'-'+k;
function onEnter(s,r,k,die,scene){
  const u=subject(s,k);
  check(r.spell===id&&S.active(s,u.place).includes(r)&&S.has(r.surface.cells,u.position)&&
    u.kind!=='object'&&!u.dead&&(u.width??1)===1);
  const event={id:k,instance:r.instance,save:save(s,scene,k,'dex',r.dc,0,die,['restrained'])};
  if(event.save.passes||Conditions.immunities(s,k).has('restrained')||
    Conditions.prevents(s,k,'restrained',true)||s.effects.some(x=>same(x,r)&&x.target===k&&x.condition))return event;
  const {caster,instance,rank,start,until}=r;
  event.conditionId=token(r,k);
  s.effects.push({spell:id,caster,instance,rank,start,until,target:k,concentration:true,
    condition:'restrained',conditionId:event.conditionId});
  check(Conditions.unique(s,k,event.conditionId));
  return event;
}
// The room attests actual fire contact, never a damage-type guess.
function fire(s,e){
  const r=S.source(s,e,id),p=S.point(e.cell),t=r.surface;
  check(!s.focusSave&&e.kind==='fire'&&e.fireContact===true&&S.has(t.cells,p)&&
    !t.burning.some(b=>S.same(b.cell,p))&&Number.isSafeInteger(s.clock+6));
  const n=structuredClone(s);
  S.source(n,e,id).surface.burning.push({cell:p,until:s.clock+6});
  n.revision++;return Links.reconcile(s,n);
}
function start(s,e,draw,sceneFor){
  const r=source(s,e,id,'start'),k=e.actor,t=r.surface;
  check(e.turn>t.created&&e.turn>(t.start[k]??-1)&&e.turn>(t.entered[k]??-1));
  const burning=t.burning.some(b=>s.clock<b.until&&S.same(b.cell,s.units[k].position));
  if(burning)check(typeof e.fireFirst==='boolean');
  const {world,link}=Z.boundary(s,e,id,'start'),{rolls,die}=ledger(draw),scene=sceneFor?.(world,k);
  if(scene)check(scene.revision===world.revision&&scene.id===t.place);
  const event={id:k,instance:r.instance};
  const burn=()=>damage(world,event,{type:'fire',...dice(die,4,2)},{magical:true,auraScene:scene},die);
  if(burning&&e.fireFirst)burn();
  const live=S.active(world,t.place).find(x=>same(x,link));
  if(live&&!world.units[k].dead)Object.assign(event,onEnter(world,live,k,die,scene));
  if(burning&&!e.fireFirst)burn();
  return {world:Links.reconcile(s,world),events:[{...event,rolls}]};
}
function escape(s,e,draw){
  const r=source(s,e,id,'escape'),k=e.actor,u=subject(s,k),condition=token(r,k);
  check(Conditions.traits(s,k).canAct&&S.has(r.surface.cells,u.position)&&Number.isSafeInteger(u.mods?.str)&&
    Conditions.list(s,k).some(c=>c.id===condition&&c.kind==='restrained'&&c.caster===r.caster&&c.instance===r.instance));
  const n=structuredClone(s),{rolls,die}=ledger(draw);
  n.turn=Timing.use(n.turn,k,'action',0);
  const {advantage,disadvantage}=u.checkModifiers?.str??{};
  const result=abilityCheck(n,k,{dc:r.dc,mod:u.mods.str,ability:'str',advantage,disadvantage,
    fearInSight:e.fearInSight,guidance:e.guidance},die);
  if(result.passes)Conditions.remove(n,k,condition);
  n.revision++;
  const world=Links.reconcile(s,n);
  return {world:world.stride?.subject===k?require('../../spell-world/stride.cjs').refresh(world):world,result,rolls};
}
function reconcile(before,after){
  const n=structuredClone(after),roots=n.effects.filter(r=>r.spell===id&&r.surface);
  for(const r of roots){
    const t=r.surface;
    if(t.support==='unsupported'&&n.turn.active===r.caster&&n.turnNo>t.created)t.cells=[];
    for(const b of t.burning)if(b.until<=n.clock)t.cells=t.cells.filter(p=>!S.same(p,b.cell));
    t.burning=t.burning.filter(b=>b.until>n.clock);
  }
  n.effects=n.effects.filter(r=>{
    if(r.spell!==id)return true;
    if(r.surface)return !!r.surface.cells.length;
    const u=n.units[r.target];
    return roots.some(a=>same(a,r)&&u?.place===a.surface.place&&S.has(a.surface.cells,u.position));
  });
  return n;
}
const step=(...args)=>require('../../spell-engine/fields.cjs').step(...args);
module.exports=Object.freeze({...rule,step,sight,onEnter,fire,start,escape,reconcile});
