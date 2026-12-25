'use strict';
const {check,fields,key,integer}=require('../rules-expansion/record.cjs');
const {X,record,saving}=require('./n184-avatar.cjs');
const R=require('../spell-engine/rolls.cjs'),G=require('../spell-world/geometry.cjs');
const K=require('../spell-rulings/knowledge.cjs'),{display}=require('./n149-perception.cjs');
const {same,point}=require('./n147-footprint.cjs');
const reactive=['psychic-backlash','all-around-sight'];
function incoming(ctx,s,k,g,m){
  fields(g,['id','revision','approved','pending','source','target','profile'],['prior']);
  const v=s.units[g.source],u=s.units[k];
  check(key(g.id)&&key(g.source)&&g.pending===true&&g.approved===true&&g.revision===s.revision&&g.target===k&&
    !s.school.parries.includes(g.id)&&X.active(s,g.source)&&!s.seats[g.source]&&!v.native&&!v.controller&&
    X.active(s,k)&&s.active===g.source&&X.seeing(s,ctx.P,k,g.source)&&integer(u.ac,1,100));
  const attack=v.measuredAttack;
  check(attack?.approved===true&&key(g.profile)&&attack.id===g.profile&&attack.single===true&&
    ['piercing','slashing','bludgeoning'].includes(attack.type)&&integer(attack.mod,-10,30)&&integer(attack.flat,-10,30)&&
    integer(attack.die,2,20)&&integer(attack.feet,5,120)&&typeof attack.ranged==='boolean'&&
    X.near(s,k,g.source,attack.feet)&&!v.blinded&&!v.incapacitated);
  const body=s.school.physical?require('./n188-body.cjs').body(s,k):null;
  const ac=body?.ac??u.ac;
  const disadvantage=body?.dodge||attack.ranged&&X.focus(s,k)==='exp-phantasmal-mind';
  if(m==='all-around-sight'){
    check(!disadvantage&&integer(g.prior,1,20));
    const hit=R.resolve({kind:'attack',mod:attack.mod,dc:ac},()=>g.prior);
    check(hit.passes);
  }else check(g.prior===undefined);
  return draw=>{
    s.school.parries.push(g.id);
    let initial=g.prior;
    const hit=R.resolve({kind:'attack',mod:attack.mod,dc:ac,disadvantage:Number(disadvantage||!!m)},sides=>{
      if(initial===undefined)return draw(sides);
      const n=initial;initial=undefined;return n;
    });
    if(s.school.elemental&&hit.crit&&X.focus(s,k)==='exp-mastery-of-metal')hit.crit=false;
    const result={hit};
    if(hit.passes){
      const weapon=R.dice(draw,attack.die,1,attack.flat,hit.crit);
      result.weapon=weapon;result.received=X.harm(s,g.source,k,attack.type,Math.max(0,weapon.sum),false,draw,ctx.checkFocus);
      if(m==='psychic-backlash'){
        const backlash=R.dice(draw,10,2);
        result.backlash={roll:backlash,...X.harm(s,k,g.source,'psychic',backlash.sum,false,draw,ctx.checkFocus)};
      }
    }
    return result;
  };
}
function prepare(ctx,s,o,p){
  const k=o.actor,m=p.mode;
  const base=['actor','verified','allowed','kind','revision','id','mode','cost'],optional=['event','dice','replacing','recovery','recoveryAllowed'];
  if(reactive.includes(m)){
    if(m==='psychic-backlash'){
      base.push('target','visible','clear','targetApproved');
      check(o.clear===true&&o.visible===true&&o.targetApproved===true&&o.target===o.trigger?.source);
    }
    fields(o,[...base,'trigger'],optional);
    check(X.available(s,k));
    return {choice:{incoming:true},run:incoming(ctx,s,k,o.trigger,m)};
  }
  const group=o.targets,storm=m==='mind-storm';
  fields(o,[...base,'targets','clear','visible','targetApproved',...(storm?['point','complete']:['peaceful'])],optional);
  check(o.clear===true&&o.visible===true&&o.targetApproved===true&&Array.isArray(group)&&
    integer(group.length,1,64)&&new Set(group).size===group.length&&group.every(t=>key(t)&&X.seeing(s,ctx.P,k,t,storm?80:30)&&
      s.units[t].hp&&!s.units[t].dead&&!s.units[t].controller&&!s.units[t].native));
  if(storm){
    const room=ctx.layout.rooms.find(r=>r.id===s.units[k].place),center=o.point;
    fields(center,['q','r'],['z']);
    check(o.complete===true&&point(center)&&ctx.P.footprint(s,k,60).cells.some(p=>same(p,center)));
    const area=G.graph({cells:room.cells.map(c=>c.position),links:room.links}).burst(center,20);
    const actual=Object.entries(s.units).filter(([,u])=>u.place===room.id&&u.kind!=='object'&&!u.dead&&u.hp&&
      area.some(p=>same(p,u.position))).map(([id])=>id);
    check(actual.length===group.length&&actual.every(t=>group.includes(t)&&Number.isSafeInteger(s.units[t].saves.wis)));
    return {choice:{center,count:group.length},run(draw){
      const roll=R.dice(draw,8,6);
      const outcomes=group.map(t=>{
        const save=saving(ctx,s,k,t,'wis',draw);
        const damage=X.harm(s,k,t,'psychic',roll.sum,save.passes,draw,ctx.checkFocus);
        if(!save.passes&&s.units[t].hp)record(s,k,p,[t]);
        return {save,...damage};
      });
      return {roll,outcomes};
    }};
  }
  check(o.peaceful===true&&!group.includes(k)&&s.units[k].inCombat===false);
  const list=group.filter(t=>X.active(s,t)&&!X.immune(s,t,'charmed')&&s.units[t].inCombat===false)
    .sort((a,b)=>s.units[a].maxHp-s.units[b].maxHp);
  check(list.length&&list.every((t,i)=>integer(s.units[t].maxHp,1,100000)&&
    (!i||s.units[t].maxHp!==s.units[list[i-1]].maxHp)));
  return {choice:{count:group.length},run(draw){
    const roll=R.dice(draw,8,2*p.cost);let budget=roll.sum,count=0;
    for(const t of list){
      if(s.units[t].maxHp>budget)break;
      budget-=s.units[t].maxHp;count++;
      record(s,k,p,[t],{attitude:'friendly-acquaintance'});
    }
    return {roll,count};
  }};
}
function contact(ctx,s,o){
  const k=o.actor;
  check(o.allowed===true&&o.reviewed===true&&X.focus(s,k)==='telepathic-contact'&&X.active(s,k)&&
    o.linkApproved===true&&display(s,{},o.publicWords)&&Array.isArray(o.targets)&&
    new Set(o.targets).size===o.targets.length);
  const known=ctx.learned(s,k).profile.features.includes('telepathy');
  check(integer(o.targets.length,1,known?6:1));
  for(const t of o.targets){
    check(t!==k&&X.active(s,t)&&s.seats[t]&&X.seeing(s,ctx.P,k,t)&&o.recipientsApproved===true);
    K.remember(s,t,o.publicWords);
  }
  return {delivered:o.targets.length};
}
module.exports={incoming,contact,prepare,modes:[...reactive,'charming-presence','mind-storm']};
