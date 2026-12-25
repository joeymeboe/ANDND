'use strict';
// A single reviewed pairing. The reader owns condition identities, while
// spell-decision owns both costs, the casting clock and the staged state.
const {createHash}=require('node:crypto');
const {check,valid,choice,stamp}=require('../spell-rulings/host.cjs');
const Support=require('../spell-support.cjs');
// Only self effects with no second selector, consumed material or focus.
// These durations are checked against the ordinary handler at reservation.
const links=new Map([
  ['cure-wounds',{level:1,seconds:0}],
  ['mirror-image',{level:2,seconds:60,self:true}],
  ['see-invisibility',{level:2,seconds:3600,self:true}],
  ['darkvision',{level:2,seconds:28800}],
  ['death-ward',{level:4,seconds:28800}],
  ['freedom-of-movement',{level:4,seconds:3600}]
]);
function eligible(id,rank){
  return links.has(id)&&Number.isSafeInteger(rank)&&rank>=links.get(id).level&&rank<=5;
}
function supported(link){
  return link&&Object.keys(link).length===4&&link.mode==='slot'&&link.provider==='class'&&eligible(link.id,link.rank);
}
function contingency(rule,lookup){
  const {id,level}=rule;
  check(id==='contingency'&&level===6&&typeof rule.arm==='function'&&typeof rule.processEvent==='function'&&
    typeof lookup==='function');
  function spec(row){
    check(row.id===id&&row.level===6&&row.costCp===150000&&!row.consumes&&row.components.join('')==='VSM'&&
      row.range[1]==='self'&&row.casting[0][0]===10&&row.casting[0][1]==='minute');
    return {target:{kind:'creature',range:0,sight:false},focus:false,seconds:864000,
      component:{verbal:true,somatic:true,material:{id:'figurine',minCopper:row.costCp}}};
  }
  function reserve(s,q,components,debit,review){
    const {actor,decision,targets,revision}=q;
    check(q.mode==='slot'&&q.provider==='class'&&q.rank>=6&&q.rank<=7&&valid(decision)&&
      targets.length===1&&targets[0]===actor&&q.condition===undefined);
    const offer=choice(lookup(s,actor),decision);
    check(offer.actor===actor&&stamp(offer.stamp)&&offer.stamp===s.sceneStamp&&valid(offer.condition));
    const {mode,provider,rank,id:spell}=offer.linked;
    check(supported(offer.linked));
    const profile=links.get(spell);
    const figurine=s.casters[actor].components.items.find(i=>i.id===components.itemId);
    check(figurine?.owner===actor&&figurine.represents===actor&&figurine.carried===true&&
      figurine.type==='figurine'&&figurine.copper>=150000&&components.method==='item'&&!components.consume);
    // Review the normal self cast without committing a second action.
    const request={schema:1,actor,revision,id:spell,mode,provider,rank,targets:profile.self?[]:[actor],trigger:null};
    const linked=review(request);
    check(linked.preview.kind==='action'&&!linked.preview.seconds&&!linked.effect.focus&&
      linked.effect.seconds===profile.seconds&&!!linked.effect.heal===(spell==='cure-wounds')&&
      linked.effect.target.kind===(profile.self?'self':'creature')&&linked.debit.pool!==debit.pool&&
      linked.debit.units===1&&linked.debit.pool==='slot-'+rank&&!linked.components.consume);
    const seal=createHash('sha256').update(JSON.stringify([offer,figurine,debit,components,
      linked.effect,linked.components,linked.debit])).digest('hex');
    const occurrence=require('./witnessed-trigger.cjs').rule(offer);
    return {seal,condition:offer.condition,item:figurine.id,request,linked,...(occurrence?{occurrence}:{})};
  }
  function arm(s,q,pair,startedAt,library){
    const {actor,rank}=q,{condition,item,request,linked}=pair;
    const instance='cast-'+(s.revision+1);
    const event={kind:'resolved',actor,revision:s.revision,stamp:s.sceneStamp,spell:id,rank,instance,targets:[actor]};
    const paid={actor,paid:true,components:true};
    const receipt={instance,condition,item,startedAt,completedAt:s.clock,authorized:true,uninterrupted:true,
      outer:{...paid,spell:id,rank,figurine:item},
      linked:{...paid,spell:request.id,rank:request.rank,target:actor,canCast:true,canTargetSelf:true}};
    const next=rule.arm(s,event,receipt,library);
    const stored=next.contingencies[actor];
    if(pair.occurrence)stored.occurrence=structuredClone(pair.occurrence);
    if(linked.effect.heal)stored.heal=structuredClone(linked.effect.heal);
    else stored.protection={actor,spell:request.id,rank:request.rank,seconds:linked.effect.seconds};
    next.last={choice:structuredClone(q),rolls:[]};
    return next;
  }
  function invoke(s,event,draw,matched=true){
    check(!s.interrupt&&!s.pending&&!s.review&&!s.pendingFall);
    const stored=s.contingencies?.[event.actor];
    return rule.processEvent(s,event,(next,key)=>{
      const {actor,spell,rank,instance}=key;
      const heal=stored.heal;
      check(eligible(spell,rank));
      const rolls=[],alive=!next.units[actor].dead;
      if(spell!=='cure-wounds'){
        const p=stored.protection;
        check(!heal&&p?.actor===actor&&p.spell===spell&&p.rank===rank&&
          p.seconds===links.get(spell).seconds&&Number.isSafeInteger(next.clock+p.seconds));
        // The event already advanced revision. Start the ordinary status now,
        // without a new casting action, resource debit or concentration change.
        if(alive&&next.units[actor].kind!=='object'&&!next.units[actor].destroyed)
          next.effects.push({spell,caster:actor,target:actor,instance:next.revision,rank,
            concentration:false,start:next.clock,until:next.clock+p.seconds,...(spell==='mirror-image'?{images:3}:{})});
      }else{
        check(!stored.protection&&heal?.count===rank&&heal.sides===8&&Number.isSafeInteger(heal.flat));
        if(alive)Support.apply(next,{actor,id:spell,rank,targets:[actor]},{heal},sides=>{
          const value=draw(sides,rolls.length);
          check(Number.isSafeInteger(value)&&value>=1&&value<=sides);
          rolls.push({sides,value});
          return value;
        });
      }
      next.lastContingency={actor,instance,rolls};
      return {...key,resolved:true};
    },matched);
  }
  function activate(s,event,draw){
    check(!s.contingencies?.[event.actor]?.occurrence);
    return invoke(s,event,draw);
  }
  function witnessed(s,next,event,draw){
    return require('./witnessed-trigger.cjs').resolve(s,next,event,draw,invoke);
  }
  return {kind:'contingency',id,level,spec,reserve,arm,activate,witnessed};
}
module.exports={contingency,eligible,supported};
