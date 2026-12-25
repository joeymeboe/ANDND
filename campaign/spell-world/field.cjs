// Disposable new-reader integration. One host decision source and one
// elapsed-time delta, no legacy spell performance, award or implicit rest.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {create}=require('../spell-session.cjs');
const {elapse}=require('../spell-engine/links.cjs');
const {traits}=require('../spell-engine/conditions.cjs');
const {ordinary}=require('./pending.cjs');
const check=v=>{if(!v)throw Error('Changed field decision.')};
function authorized(s,g){
  const h=s.fieldHost,k=h.actor,m=h.members[k];
  check(ordinary(s)&&!s.spellPath&&!s.pendingContacts&&!s.pendingFall&&
    ['field','travel','dialogue','rest'].includes(s.context)&&
    s.context===g.mode&&g.stamp===s.sceneStamp&&g.actor===k&&s.turn.active===k&&
    h.clock===s.clock&&m?.status==='alive'&&h.sheets[k].hp>0&&!m.emerged&&!m.fallen&&
    !h.pending&&!h.fight&&!h.ending&&!h.withdrawn&&!h.pursuit&&!h.world.returning&&!h.world.rider&&
    !s.travelPending&&s.fieldOrigin.place===m.place&&s.fieldOrigin.actor===k&&s.fieldOrigin.revision===h.revision);
}
function attach(s,h){
  check(!s.fieldHost&&h.clock===s.clock&&h.members[h.actor]);
  return {...structuredClone(s),fieldHost:structuredClone(h),
    fieldOrigin:{actor:h.actor,place:h.members[h.actor].place,revision:h.revision}};
}
// The host calls this before advancing a pending operation, after applying
// the room clock's own limit. An intervening incapacitation breaks focus
// even if the condition would be gone at the requested time. Never commit
// the preview copy or silently advance the rest of the requested interval.
function elapsed(s,seconds){
  check(s.pending&&s.pending.choice.actor===s.turn.active&&Number.isSafeInteger(seconds)&&
    seconds>=0&&seconds<=s.pending.remaining&&Number.isSafeInteger(s.clock+seconds));
  // A zero-time interrupt can always discard the pending action. A
  // clock advance may not overtake an unresolved or expiring boundary.
  if(seconds){
    check(ordinary(s,seconds)&&!s.pendingContacts&&!s.pendingFall&&!s.spellPath);
    check(!s.effects.some(e=>['delayed-blast-fireball','reverse-gravity','whirlwind'].includes(e.spell)&&
      !e.suppressed&&e.until>s.clock&&e.until<=s.clock+seconds));
  }
  const target=s.pending.choice.actor,stop=s.clock+seconds;
  const points=new Set([s.clock,stop]);
  for(const row of [...s.effects,...Object.values(s.feastBenefits??{})]){
    for(const time of [row.start,row.until,...(row.linkMask?.sources??[]).map(x=>x.until)])
      if(Number.isSafeInteger(time)&&time>s.clock&&time<stop)points.add(time);
  }
  for(const transit of Object.values(s.banishmentTransit??{}))
    if(transit.until>s.clock&&transit.until<stop)points.add(transit.until);
  // A timed loss of actions need not break an ordinary concentration
  // spell, but a long cast requires a further action on each casting turn.
  // Check the first required turn in each stable interval, including when
  // the player resumed between turns. Duration is a multiple of six.
  const finish=s.clock+s.pending.remaining;
  for(const time of [...points]){
    const offset=(finish-time)%6;
    const due=time+(offset||6);
    if(due<=stop&&due<finish)points.add(due);
  }
  const stage=structuredClone(s);
  for(const time of [...points].sort((a,b)=>a-b)){
    if(time>stage.clock)elapse(stage,time-stage.clock);
    const status=traits(stage,target);
    if(!stage.pending||status.incapacitated||
       time>s.clock&&time<finish&&(finish-time)%6===0&&!status.canAct){
      return {kind:'elapsed',revision:s.revision,seconds:time-s.clock,interrupt:true};
    }
  }
  return {kind:'elapsed',revision:s.revision,seconds,interrupt:false};
}
function reader(options,tick){
  const host=create(options);
  function menu(record,play){
    const s=record.state;
    if(options.measuredStrike===true)require('../spell-build/integration/overnight-strike-field.cjs').verify(s,options);
    authorized(s,options.geometryFor(s,s.turn.active));
    return host.menu(record,play);
  }
  function execute(s,cmd,draw){
    const strike=options.measuredStrike===true?require('../spell-build/integration/overnight-strike-field.cjs'):null;
    check(strike?strike.permitted(s,cmd,options):['review','cancel','cast','elapsed','injury','resistance'].includes(cmd.kind));
    check(!!s.focusSave===(cmd.kind==='resistance'));
    if(cmd.kind==='injury'||cmd.kind==='resistance')check(cmd.actor===s.turn.active);
    const interrupt=cmd.kind==='elapsed'&&cmd.interrupt===true;
    if(!interrupt||cmd.seconds>0)authorized(s,options.geometryFor(s,s.turn.active));
    else check(s.pending&&s.clock===s.fieldHost.clock);
    if(cmd.kind==='elapsed'){
      const bound=elapsed(s,cmd.seconds);
      check(bound.seconds===cmd.seconds&&(!bound.interrupt||interrupt));
    }
    const next=host.execute(s,cmd,draw);
    if(strike)return strike.project(s,next,cmd,options);
    check(!next.interrupt&&!next.pendingFall&&next.sceneStamp===s.sceneStamp&&next.turn.active===s.turn.active);
    const h=structuredClone(s.fieldHost),delta=next.clock-s.clock;
    check(delta===(cmd.kind==='elapsed'?cmd.seconds:0));
    if(delta){
      // A due room event takes priority. The outer host must split the
      // interval and adjudicate its interruption at the occurrence.
      const rows=[];tick(h,delta,rows);
      check(h.clock===next.clock&&!rows.length&&equal(h.awards,s.fieldHost.awards));
    }
    return {...next,fieldHost:h};
  }
  return {execute,menu,elapsed};
}
module.exports={attach,reader,elapsed};
