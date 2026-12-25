'use strict';
const {check,fields,key,integer}=require('../rules-expansion/record.cjs');
const A=require('./n188-nomad.cjs'),B=require('./n188-body.cjs'),{X}=A,area=require('./n194-area.cjs');
const R=require('../spell-engine/rolls.cjs'),G=require('../spell-world/geometry.cjs');
const {same,point,pos}=require('./n147-footprint.cjs'),space=require('./n181-space.cjs');
const {display}=require('./n149-perception.cjs'),K=require('../spell-rulings/knowledge.cjs');
const focuses=['mastery-of-air','mastery-of-force','mastery-of-water','mastery-of-wood-and-earth',
 'mastery-of-light-and-darkness','exp-mastery-of-gravity','exp-mastery-of-metal',
 'exp-mastery-of-stars','exp-mastery-of-sound'];
const self=['wind-form','fire-form','frozen-sanctuary','inertial-armor'];
const direct=['combustion','push','ice-spike','radiant-beam','desiccate','hungry-lightning','exp-gravitational-slam',
 'exp-density-shift','exp-shrapnel-blast','exp-astral-mote','grasp','grasp-crush','grasp-move','warp-weapon','warp-armor','animate-weapon','light'];
const cloud=require('./n218-cloud.cjs');
const modes=[...cloud.modes,...area.modes,...direct,...self,'move','water-breathing'];
const wu=(s,k,id)=>X.focus(s,k)==='mastery-of-'+id;
const requireBase=['actor','kind','revision','verified','allowed','mode','id','cost'];
const extra=['event','replacing','dice','recovery','recoveryAllowed'];

function single(ctx,s,o,p){
 const {P,layout}=ctx,k=o.actor,t=o.target,v=s.units[t],m=p.mode,e=p.info.effect,spec=p.info.target;
 const range=Number.isInteger(spec.range)?spec.range:5;
 const options=[];
 if(m==='push')options.push('path','pathApproved');
 if(m==='grasp-move')options.push('path','pathApproved','grounded');
 if(m==='exp-density-shift')options.push('density');
 if(m==='animate-weapon')options.push('item','oneHanded');
 if(m==='move')options.push('path','pathApproved','grounded');
 if(spec.range===undefined)options.push('rangeApproved');
 fields(o,[...requireBase,'target','targetApproved','visible','clear'],[...extra,...options]);
 check(key(t)&&t!==k&&o.targetApproved===true&&o.visible===true&&o.clear===true&&
   (spec.range!==undefined||o.rangeApproved===true)&&!s.units[k].blinded&&s.units[k].canSee!==false);
 if(m==='move'){
  check(v?.kind==='object'&&o.grounded===true&&v.simple===true&&v.loose===true&&v.secured===false&&!v.heldBy&&
    !v.wornBy&&!v.carriedBy&&!v.hidden&&!v.concealed&&!v.suspended&&!v.locked&&!v.trapped&&!v.passage&&
    integer(v.maxSideFeet,1,spec.maxSide)&&integer(v.weightHundredths,0,spec.maxLb*100)&&P.footprint(s,k,60)?.objects.includes(t));
  const path=space.move(s,o,layout,P.footprint(s,k,120),e.move,false);
  return {choice:{path},run(){v.position=path.at(-1);return {moved:path}}};
 }
 check(v?.hp&&!v.dead&&!v.native&&!v.controller&&!v.concentration&&v.kind!=='object'&&X.seeing(s,P,k,t,range));
 const choice={};
 let path,stat=m==='light'?e.creature.save:e.save,weapon;
 if(m==='grasp-move'||m==='grasp-crush'){
  const grasp=B.rows(s,t).find(r=>r.mode==='grasp'&&r.owner===k);
  check(grasp&&s.seats[k].concentration?.school===grasp.link&&X.near(s,k,t,60));
 }
 if(m==='grasp-move'||m==='push'&&o.path){
   check(!v.anchored&&!v.immovable&&!B.get(s,t,'ogre-form')&&(m==='push'||o.grounded===true));
   path=space.move(s,o,layout,P.footprint(s,k,120),e.pushMax??e.move,m==='push');
   if(m==='push'){
    const start=s.units[k].position;
    let prev=v.position;
    for(const c of path){check(G.distance(c,start)>G.distance(prev,start));prev=c}
   }
   choice.path=path;
 }else check(o.pathApproved===undefined);
 if(m==='exp-density-shift'){
   check(['light','heavy'].includes(o.density)&&!B.get(s,t,m));
   choice.density=o.density;stat=e.choose[o.density].save;
 }
 if(m==='exp-shrapnel-blast')check(['construct','undead'].includes(v.type)||v.cannotBleed===true);
 if(m==='warp-armor'||m==='warp-weapon'){
   const item=m==='warp-armor'?v.wornArmor:v.heldWeapon;
   check(item?.verified===true&&item.magical===false&&item.owner===t&&key(item.id));
   if(m==='warp-armor')check(integer(v.dexMod,-5,10));
 }
 if(m==='animate-weapon'){
   check(o.oneHanded===true&&key(o.item)&&!s.units[k].handsOccupied&&!s.talentEffects?.some(r=>r.owner===k&&r.id==='blade-meld')&&
    !v.nonmagicalResist&&integer(v.ac,1,100)&&!X.ally(s,k,t)&&require('./effects.cjs').allowedAttack(s,k,t));
   weapon=B.held(ctx,s,k,o.item);choice.item=weapon.type;
 }
 if(stat)check(Number.isSafeInteger(v.saves?.[stat]));
 if(m==='exp-astral-mote')check(integer(v.ac,1,100)&&!X.ally(s,k,t)&&require('./effects.cjs').allowedAttack(s,k,t));
 return {choice,run(draw){
  const a=s.seats[k],result={};
  const mark=details=>A.record(s,k,p,[t],{dc:a.dc,...details});
  if(weapon||m==='exp-astral-mote'){
   const ranged=!weapon,hit=X.roll(s,k,{kind:'attack',ranged,spell:ranged,dc:B.body(s,t).ac,mod:a.attack,
      disadvantage:Number(ranged&&X.near(s,k,t,5))},t,P,draw);
   result.hit=hit;if(weapon)result.returned=true;
   if(!hit.passes)return result;
   if(weapon){
     const first=result.base=R.dice(draw,6,1,ctx.learned(s,k).profile.mods.int,hit.crit);
     const bonus=result.roll=R.dice(draw,10,p.cost,0,hit.crit);
     check(!s.seats[t]?.spiritWard&&!Object.values(s.seats).some(b=>b.concentration?.target===k));
     result.damage=B.hurt(s,t,[{type:weapon.type==='spear'?'piercing':'bludgeoning',sum:Math.max(0,first.sum)},
       {type:'force',sum:bonus.sum}]);
     const con=ctx.checkFocus(s,t,result.damage,draw);if(con)result.concentration=con;
   }else{
     const roll=result.roll=R.dice(draw,8,p.cost,0,hit.crit);
     Object.assign(result,X.harm(s,k,t,'radiant',roll.sum,false,draw,ctx.checkFocus));
     if(v.hp)mark({nextAttack:true});
   }
   return result;
  }
  const save=stat?X.roll(s,t,{kind:'save',mod:v.saves[stat],dc:a.dc,
    disadvantage:Number(e.saveDisadvantage==='heavy-armor'&&!!v.heavyArmor)},stat,P,draw):null;
  if(save)result.save=save;
  if(e.damage){
    const d=e.damage,roll=result.roll=R.dice(draw,d.sides,d.count,d.type==='fire'&&wu(s,k,'fire')?2:0);
    Object.assign(result,X.harm(s,k,t,d.type,roll.sum,!!save?.passes,draw,ctx.checkFocus));
  }
  if(save?.passes||!v.hp){if(p.concentration)ctx.end(s,k);return result}
  if(path){v.position=path.at(-1);ctx.nomad?.visit(s,t);result.moved=path}
  if(e.condition==='prone'&&!X.immune(s,t,'prone')){v.prone=true;result.prone=true}
  if(['combustion','ice-spike','radiant-beam','exp-density-shift','grasp','warp-weapon','warp-armor','light'].includes(m)){
   if(e.condition&&X.immune(s,t,e.condition)){if(p.concentration)ctx.end(s,k);return result}
   mark(choice);result.rider=m;
  }
  return result;
 }};
}
function prepare(ctx,s,o,p){
 const k=o.actor,a=s.seats[k],m=p.mode,focus=p.kind==='focus';
 if(!(focus?focuses.includes(p.id):modes.includes(m)))return A.prepare(ctx,s,o,p);
 if(cloud.modes.includes(m))return cloud.prepare(ctx,s,o,p);
 if(area.modes.includes(m))return area.prepare(ctx,s,o,p);
 if(direct.includes(m)||m==='move')return single(ctx,s,o,p);
 if(m==='water-breathing'){
  fields(o,[...requireBase,'targets','targetApproved','visible','clear','willing'],extra);
  const ids=o.targets;
  check(o.targetApproved===true&&o.visible===true&&o.clear===true&&o.willing===true&&Array.isArray(ids)&&
   integer(ids.length,1,10)&&new Set(ids).size===ids.length&&ids.every(t=>t!==k&&X.active(s,t)&&X.seeing(s,ctx.P,k,t,60)));
  return {choice:{others:ids.length},run(){A.record(s,k,p,[k,...ids]);return {affected:ids.length+1}}};
 }
 fields(o,requireBase,extra);
 if(focus)check(a.focus!==p.id);
 if(m==='inertial-armor')check(!ctx.learned(s,k).profile.equipment.inventory.some(x=>x.equipped&&
  ['studded','leather','hide','chain-shirt','scale-mail','breastplate','half-plate'].includes(x.type))&&s.units[k].unarmored===true);
 return {choice:{},run(){
   if(focus){a.focus=p.id;return {focus:p.id}}
   if(m==='frozen-sanctuary')return {temporary:s.units[k].temp=Math.max(s.units[k].temp??0,20)};
   const details=m==='inertial-armor'?{ac:14+ctx.learned(s,k).profile.mods.dex}:{};
   A.record(s,k,p,[k],details);return {affected:1};
 }};
}
function finish(ctx,s,o,result,draw){
 const k=o.actor;
 A.finish(ctx,s,o,result,draw);
 if(o.kind==='end')area.tick(ctx,s,k,result,draw);
 s.school.rows=s.school.rows.filter(r=>{
   if(r.link!==undefined&&s.seats[r.owner].concentration?.school!==r.link)return false;
   if(r.mode==='grasp'&&(!X.near(s,r.owner,r.targets[0],60)||!s.units[r.targets[0]].hp)){
    ctx.end(s,r.owner);return false;
   }
   if(r.nextAttack&&r.spent)return false;
   return true;
 });
}
function guard(s,o){
 A.guard(s,o);
 if(B.get(s,o.actor,'light'))check(!(o.kind==='power'&&o.mode==='chameleon')&&o.canStayHidden!==true);
 if(o.kind==='power'&&o.mode==='step-from-sight')check(![o.actor,...(o.targets??[])].some(t=>B.get(s,t,'light')));
 if(o.kind==='power'&&o.mode==='animate-weapon')check(!B.get(s,o.actor,'warp-weapon'));
 if(['school-shot','school-attack','school-throw','blade-attack'].includes(o.kind))check(!B.get(s,o.actor,'warp-weapon'));
 if(['nomad-step','school-step','school-traverse'].includes(o.kind))
  check(!B.get(s,o.actor,'frozen-rain')&&!B.get(s,o.actor,'grasp'));
 if(['nomad-step','school-traverse'].includes(o.kind))check(!s.school.rows.some(r=>r.mode==='ice-sheet'&&r.place===s.units[o.actor].place));
}
function witness(ctx,s,o,draw){
 if(o.kind==='school-step'&&Object.hasOwn(o,'stairs'))return cloud.move(ctx,s,o);
 const k=o.actor,a=s.seats[k],u=s.units[k],p=a&&ctx.learned(s,k).profile;
 if(o.kind==='school-dark'){check(!B.get(s,k,'radiant-beam')&&!u.incapacitated&&!u.dead&&u.hp&&u.canSee!==false);
   const t=o.subject,f=o.fact;check(wu(s,k,'light-and-darkness')&&X.active(s,k)&&o.allowed===true&&X.near(s,k,t,30)&&
    f?.revision===s.revision&&f.at===s.clock&&f.subject===t&&f.actor===k&&f.permitted===true&&f.reviewed===true&&
    f.place===u.place&&f.until>s.clock&&f.darknessOnly===true&&!s.units[t].concealed&&!u.blinded&&!s.units[t].hidden&&!s.units[t].invisible&&display(s,f,f.publicWords));
   K.remember(s,k,f.publicWords);return {observed:true};
 }
 if(o.kind==='school-fall'){
  check(o.allowed===true&&o.fallApproved===true&&a&&integer(o.amount,1,1000));
  const d=B.get(s,k,'exp-density-shift')?.density;
  const sum=wu(s,k,'air')||d==='light'?0:d==='heavy'?3*o.amount:o.amount;
  return X.harm(s,k,k,'bludgeoning',sum,false,draw,ctx.checkFocus);
 }
 if(o.kind==='school-escape'){
   check(a&&X.active(s,k)&&s.active===k&&!a.used.includes('action')&&o.allowed===true);
   const t=o.subject??k,r=B.get(s,t,o.mode);
   check(r&&['grasp','frozen-rain','combustion'].includes(o.mode));
   if(t!==k)check(o.mode==='combustion'&&o.assistApproved===true&&X.near(s,k,t,5)&&X.seeing(s,ctx.P,k,t,5));
   a.used.push('action');
   if(o.mode==='combustion'){ctx.end(s,r.owner);return {extinguished:true}}
   check(o.skill==='Athletics'||o.mode==='grasp'&&o.skill==='Acrobatics');
   const roll=X.roll(s,k,{kind:'check',mod:p.skillBonuses[o.skill],dc:r.dc},o.skill,ctx.P,draw);
   let escaped=roll.passes;
   if(o.mode==='grasp'){
    const contest=X.roll(s,r.owner,{kind:'check',mod:s.seats[r.owner].attack,dc:roll.total},'grasp',ctx.P,draw);
    escaped=roll.total>contest.total;if(escaped)ctx.end(s,r.owner);
    return {escaped,roll,contest};
   }
   if(escaped)s.school.rows=s.school.rows.filter(x=>x!==r);
   return {escaped,roll};
 }
 return A.witness(ctx,s,o,draw);
}
function light(ctx,s,k){
 const P=ctx.P,foot=P.footprint(s,k,10000);if(!foot||s.units[k].blinded)return [];
 const room=ctx.layout.rooms.find(r=>r.id===s.units[k].place);
 const graph=G.graph({cells:room.cells.map(c=>c.position),links:room.links});
 return s.school.rows.filter(r=>r.mode==='light'&&X.seeing(s,P,k,r.targets[0])).map(r=>{
  const origin=s.units[r.targets[0]].position;
  const bright=graph.burst(origin,20);
  return graph.burst(origin,40).filter(c=>foot.cells.some(p=>same(p,c))).map(c=>({position:pos(c),bright:bright.some(p=>same(c,p))}));
 });
}
module.exports={...A,focuses:[...A.focuses,...focuses],modes:[...A.modes,...modes],prepare,finish,guard,witness,light};
