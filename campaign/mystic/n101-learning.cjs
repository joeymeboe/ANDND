'use strict';
// Authoring and desktop only. Context is the builder's verified history,
// never a caller's proposed award, ability rolls, or level.
const L=require('../character-build/mystic/learning.cjs');
const M=require('../character-build/mystic/index.cjs');
const {check,fingerprint,fields,plain}=require('../rules-expansion/record.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const sources=[L.sourceFor('avatar').digest,L.sourceFor('ascetic').digest];
const copy=structuredClone;
function verify(ctx){
  check(ctx.pin===M.revision&&ctx.actor===ctx.seat&&['hero','ally'].includes(ctx.actor)&&
    ctx.approved.includes(sources[0])&&new Set(ctx.approved).size===ctx.approved.length&&
    ctx.approved.every(id=>sources.includes(id)));
}
function audit(ctx){
  verify(ctx);
  const sheet=M.rebuild(ctx);
  check(sheet);
  const order=M.powers.orderById.get(sheet.order),steps=[],origins=new Map();
  let prior=null;
  for(const entry of sheet.history){
    const level=steps.length+1,p=entry.picks;
    const menu=L.menu(level,order,prior,ctx.approved);
    const added=[],removed=[];
    function take(id,via,parent){
      const path=parent?[...parent.path,id]:[id];
      const origin={id,level,via,slot:parent?.slot??via,path};
      check(!origins.has(id));origins.set(id,origin);added.push(origin);
    }
    for(const id of menu.fixed)take(id,'fixed');
    for(const {id} of menu.groups)for(const choice of p[id])take(choice,id);
    if(p.replace){
      const old=origins.get(p.replace.from);
      check(old&&!['fixed','talents'].includes(old.slot));
      origins.delete(old.id);removed.push(old.id);take(p.replace.to,'replacement',old);
    }
    prior=M.rebuild({...ctx,history:sheet.history.slice(0,level)});
    const {talents,disciplines}=prior.learning,counts=L.table(level);
    check(origins.size===talents.length+disciplines.length&&
      [...talents,...disciplines].every(id=>origins.has(id))&&
      [...origins.values()].filter(o=>['bonus','fixed'].includes(o.slot)).length===order.bonus&&
      talents.length===counts.talents&&disciplines.length===counts.disciplines+order.bonus);
    steps.push({level,acquisition:entry.acquisition,menu,added,removed});
  }
  return copy({actor:ctx.actor,order:sheet.order,steps,origins:[...origins.values()]});
}
function propose(authority,order){
  const ctx=copy(authority);verify(ctx);
  const prior=M.rebuild(ctx),def=M.powers.orderById.get(order);
  check(def&&ctx.approved.includes(L.sourceFor(order).digest)&&(!prior||prior.order===order)&&
    ctx.level===(prior?.level??0)+1&&equal(ctx.spent,ctx.history.map(e=>e.acquisition))&&
    !ctx.spent.includes(ctx.acquisition));
  const menu=L.menu(ctx.level,def,prior,ctx.approved);
  const stamp=fingerprint([M.revision,ctx,order,menu]);
  return Object.freeze({menu:copy(menu),stamp,accept(request){
    plain(request);fields(request,['actor','stamp','picks']);
    check(request.actor===ctx.actor&&request.stamp===stamp&&request.picks.order===order);
    const sheet=L.next(ctx,request.picks,[]);
    const context={actor:ctx.actor,seat:ctx.actor,pin:ctx.pin,approved:copy(ctx.approved),history:sheet.history};
    const record=audit(context);
    return {context,delta:record.steps.at(-1)};
  }});
}
module.exports={audit,propose};
