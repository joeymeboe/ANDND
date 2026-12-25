'use strict';
// The host registers the reviewed level module. Neither a saved choice nor
// a catalogue entry can approve a form, a recipe or an attendance record.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {valid,check,stamp}=require('../spell-rulings/host.cjs');
const World=require('../spell-world/targets.cjs');
const {inTime}=require('./conditions.cjs');
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
function record(draw,rolls){
  return sides=>{
    const value=draw(sides,rolls.length);
    check(Number.isSafeInteger(value)&&value>=1&&value<=sides);
    rolls.push({sides,value});
    return value;
  };
}
function longEffect(rule,{reviewedForm,creationFor}={}){
  const {id,level}=rule,feast=id==='heroes-feast';
  check(level===6&&(feast||id==='create-homunculus'));
  const component=structuredClone(rule.component);
  const target=feast?{kind:'point',range:30,sight:false}:{kind:'self',range:0};
  function spec(row){
    check(row.id===id&&row.level===level&&row.components.join('')==='VSM'&&row.costCp===100000&&
      row.consumes===true&&row.duration[0][0]==='instant'&&component.verbal&&component.somatic);
    const m=component.material;
    if(feast){
      check(equal(row.casting,[[10,'minute']])&&row.range[2]===30&&m.id==='gem-bowl'&&
        m.minCopper===row.costCp&&m.consume===true&&typeof rule.apply==='function'&&typeof rule.eat==='function');
    }else{
      check(equal(row.casting,[[1,'hour']])&&row.range[1]==='touch'&&typeof rule.prepare==='function');
      const [lines]=m.alternatives;
      check(m.alternatives.length===1&&lines.length===4&&lines.every(r=>r.quantity===1)&&
        lines.filter(r=>r.consume===false&&r.minCopper===row.costCp).length===1&&
        lines.filter(r=>r.consume===true&&r.minCopper===0).length===3);
    }
    return {component,target,seconds:0,focus:false};
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.targets.length===0&&q.mode==='slot'&&q.provider==='class'&&q.rank>=6&&q.rank<=7&&
      !Object.hasOwn(q,'condition')&&stamp(s.sceneStamp)&&(s.context==='field'||
      s.encounter?.castingRounds===id&&require('../spell-world/pending.cjs').minuteAllowed(id,q.mode,q.rank,s.context)&&s.encounter.mode===s.context&&
      ['room','board'].includes(s.context)));
    const u=s.units[q.actor],stock=s.casters[q.actor].components.items;
    const b=World.bind(scene,q.actor,target,[],q.point);
    const items=(feast?[components]:components.items).map(line=>stock.find(x=>x.id===line.itemId));
    check(items.every(x=>x?.owner===q.actor&&Number.isSafeInteger(x.copper)&&x.quantity>0));
    if(feast){
      check(stamp(u.place)&&components.method==='item'&&components.consume&&items[0].copper>=100000);
    }else{
      check(reviewedForm==='mm-homunculus'&&
        components.method==='bundle'&&components.items.length===4&&
        components.items.filter(i=>i.spent===1).length===3&&
        components.items.some(i=>i.spent===0&&i.copper>=100000));
      const bond=s.homunculi?.[q.actor];
      if(bond)check(s.units[bond.unit]&&(!s.units[bond.unit].dead||!bond.loan));
    }
    // A scene revision naturally changes as time passes. Compare the
    // actual place, target, funding and inventory facts at completion.
    b.reservation=hash([s.sceneStamp,u.place,b.positions,b.result,grant,debit,items,components,
      feast?null:reviewedForm]);
    if(!feast&&creationFor!==undefined){
      check(typeof creationFor==='function');
      const placement=require('../spell-world/homunculus.cjs').inspect(s,q,scene,creationFor);
      b.result.placement=placement;
      b.reservation=hash([b.reservation,placement]);
    }
    return b;
  }
  function finish(s,q,startedAt,draw,verified){
    const {actor,rank}=q,instance='cast-'+(s.revision+1),stamp=s.sceneStamp;
    const e={kind:'resolved',spell:id,rank,actor,targets:[],instance,stamp,revision:s.revision};
    const last={choice:structuredClone(q),rolls:[]};
    let next;
    if(feast){
      const proof={place:s.units[actor].place,stamp,revision:s.revision,startedAt,position:q.point,
        clear:true,bowlConsumed:true};
      next=rule.apply(s,e,proof);
    }else{
      const proof={actor,started:startedAt,completed:s.clock,components:true,form:reviewedForm,reviewed:true};
      const result=rule.prepare(s,e,proof,record(draw,last.rolls));
      next=result.state;
      // No roster approval means the original request-only contract.
      if(creationFor&&result.request){
        next=require('../spell-world/homunculus.cjs').spawn(next,result.request,verified.placement);
        last.created={actor,instance};
      }else last.creation=result.request;
      if(result.event)last.events=[result.event];
    }
    check(next.revision===s.revision+1&&equal(next.casters,s.casters)&&next.clock===s.clock&&!next.pending);
    next.last=last;
    return next;
  }
  function eat(s,e,attendance,draw){
    check(feast&&!s.interrupt&&!s.pending&&!s.review&&!s.pendingFall&&!s.travelPending&&
      e.kind==='eat'&&valid(e.instance)&&e.stamp===s.sceneStamp&&e.revision===s.revision);
    const meal=s.feasts?.[e.instance];
    if(meal?.attendance&&attendance==null)attendance={confirmed:true,stamp:meal.stamp,place:meal.place,
      instance:e.instance,start:meal.attendance.start,fullHour:meal.attendance.eligible};
    check(meal&&stamp(meal.place)&&meal.stamp===s.sceneStamp&&meal.actor===e.actor&&attendance?.confirmed===true&&
      attendance.instance===e.instance&&attendance.stamp===s.sceneStamp&&attendance.place===meal.place&&
      Number.isSafeInteger(attendance.start)&&attendance.start>=meal.ready&&attendance.start+3600===s.clock&&
      Array.isArray(attendance.fullHour)&&attendance.fullHour.every(k=>Object.hasOwn(s.units,k)&&
        s.units[k].kind!=='object'&&s.units[k].place===meal.place));
    const rolls=[];
    const next=rule.eat(s,e,attendance,record(draw,rolls));
    check(equal(next.casters,s.casters)&&next.revision===s.revision+1&&next.clock===s.clock);
    // Cure only the selected recipients' disease and poison links. A
    // frightened source is suppressed by immunity, never cured by the meal.
    const present=new Set(attendance.fullHour);
    next.effects=next.effects.filter(row=>!present.has(row.target)||!inTime(next,row)||
      !['poison','poisoned','disease'].includes(row.condition));
    next.lastMeal={instance:e.instance,rolls};
    return next;
  }
  return {id,level,kind:'long-effect',spec,bind,finish,...(feast?{eat,attend:rule.attend}:{})};
}
module.exports={longEffect};
