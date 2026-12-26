'use strict';

// The world owner supplies the allocation, placement checks and fully measured
// segments. Only its committed movements can advance the companion's cursor.
module.exports = function(records,input,host) {
  const {fields,typed,requireValue,integer,index,identity,ordered}=host.inputs;
  const {template,initial,commands}=fields(input,['template','initial','commands'],'helper',['through']);
  const {entity,issuer,eligible,limit,unit,extent,areas}=template;
  const confirm=id=>typed(records,'Value',{kind:'ref',id});
  confirm(entity);
  confirm(issuer);
  const choices=index(eligible,'helper.eligible',k=>k);
  for (const key of choices.keys()) confirm(key);
  requireValue(choices.has(issuer) && !choices.has(entity),'helper.template');
  integer(limit,'helper.limit',0);
  const commandsSeen=index(initial.used,'helper.seen');
  const cargo=index(initial.cargo,'helper.cargo');
  let helper=initial.helper,closed=initial.closed,tick=integer(initial.tick,'helper.tick',0);
  const results=[];
  function validate() {
    requireValue(typeof closed==='boolean','helper.closed');
    if (helper) {
      requireValue(!closed && helper.id===entity && choices.has(helper.owner) &&
        helper.cursor.at<=tick && helper.until>tick,'helper.identity');
      integer(helper.until,'helper.until',1);
      host.crossing(records,{actor:entity,extent,areas,unit,start:helper.cursor,segments:[]});
    }
    let weight=0;
    for (const item of cargo.values()) {
      requireValue(choices.has(item.holder) || (helper && item.holder===entity),'helper.custody');
      integer(item.weight,'helper.weight',1);
      if (item.holder===entity) weight=integer(weight+item.weight,'helper.weight',0);
    }
    requireValue(weight<=limit,'helper.capacity');
    return weight;
  }
  validate();
  function release(kind) {
    const returned=[];
    for (const c of cargo.values()) if (c.holder===entity) {
      returned.push(c.id);
      cargo.set(c.id,{...c,holder:helper.owner});
    }
    results.push({kind,entity,owner:helper.owner,returned:returned.sort()});
    helper=null;
    closed=true;
  }
  for (const step of commands) {
    const id=identity(step.id,'helper.command');
    const digest=host.digestText(JSON.stringify(ordered(step)));
    const seen=commandsSeen.get(id);
    if (seen) {
      requireValue(seen.digest===digest,'helper.reuse');
      results.push({id,status:'replay'});
      continue;
    }
    const earliest=tick;
    const time=integer(step.at,'helper.at',tick);
    if (helper && time>=helper.until) release('expired');
    tick=time;
    let ok=false;
    const actor=step.actor;
    if (step.authorized===true && !closed) {
      if (step.kind==='place' && !helper && actor===issuer && step.free===true &&
          step.point.length===3 && integer(step.until,'helper.until',1)>tick) {
        helper={id:entity,owner:issuer,until:step.until,
          cursor:{point:step.point,at:tick,inside:step.inside,receipts:[]}};
        ok=true;
      } else if (helper && actor===helper.owner) {
        if (step.kind==='take') {
          const item=cargo.get(step.item);
          if (item && item.holder===actor && validate()+item.weight<=limit) {
            cargo.set(item.id,{...item,holder:entity});
            ok=true;
          }
        } else if (step.kind==='transfer' && actor!==step.recipient && choices.has(step.recipient)) {
          helper={...helper,owner:step.recipient};
          ok=true;
        } else if (step.kind==='follow' && step.free===true && step.linked===true) {
          const segment=step.segment;
          if (segment.committed===true && segment.allowed===true && segment.origin==='motion'
              && segment.actor===entity && segment.end===tick && segment.begin>=earliest
              && !helper.cursor.receipts.some(r=>r.id===segment.id)) {
            const start={...helper.cursor,at:segment.begin};
            const route=host.crossing(records,{actor:entity,unit,extent,areas,start,segments:[segment]});
            helper={...helper,cursor:route.cursor};
            for (const event of route.events) results.push(event);
            ok=true;
          }
        } else if (step.kind==='dismiss') {
          release('dismissed');
          ok=true;
        }
      }
    }
    commandsSeen.set(id,{id,digest});
    results.push({id,status:ok?'applied':'denied'});
    validate();
  }
  // This watermark is supplied by the same world clock as the order timestamps.
  // No synthetic player order or command receipt is needed for an idle deadline.
  if (Object.hasOwn(input,'through')) {
    tick=integer(input.through,'helper.through',tick);
    if (helper && tick>=helper.until) release('expired');
    validate();
  }
  return {results,state:{helper,tick,closed,cargo:Array.from(cargo.values()),used:Array.from(commandsSeen.values())}};
};
