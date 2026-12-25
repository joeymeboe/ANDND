'use strict';
// Reconstruct a duration-only journal from a verified event ledger. The
// timeline is disposable and independent of calendar and overworld clocks.
const {check,digest,fields,fingerprint}=require('../rules-expansion/record.cjs');
const {prepare}=require('./outcome-review.cjs');
const {review}=require('./outcome-chain.cjs');
const LINK='648798d8e84ee1a657442f5563185458ee7de4b98b2524af722cac357028d54c';

function link({program,actors,base,extension,reading}){
  check(typeof reading==='string'&&digest(reading)===LINK);
  const index=JSON.parse(reading),engine=review(program,actors),durations=prepare(base,extension);
  const record=JSON.parse(program),event=record.delayed;
  check(digest(program)===index.program&&digest(extension)===index.timing&&
    index.source===record.records[event.id].source&&index.matches[0].source===event.delayDays.source&&
    index.matches[1].source===event.durationHours.source&&!index.permissions.length);
  return function timeline(config,retained){
    fields(retained,['text','head']);
    const receipt=engine.open(config).restore(retained.text,retained.head);
    const timer=receipt.timer;
    check(timer);
    const grant=config.permits.find(p=>p.id===timer.request);
    check(grant&&grant.event===event.id);
    const delay=grant.data.delay.reduce((n,v)=>n+v,0)*86400;
    check(delay===timer.due);
    const clock=durations.schedule([{id:index.handle,region:index.region,repeats:1,faces:grant.data.duration}]);
    // Advance only the interval actually passed since the delayed start.
    // One scheduler command covers any number of otherwise empty seconds.
    let s=clock.start();
    const active=receipt.clock>=delay;
    if(active){
      s=clock.send(s,{verb:'begin',request:'record',revision:0,id:index.handle});
      const remainder=receipt.clock-delay;
      if(remainder)s=clock.send(s,{verb:'advance',clock:'second',ticks:remainder,request:'spent',revision:1});
      check(s.due.length+s.pending.length===1);
      const horizon=s.due[0]?.at??s.pending[0].next;
      check(horizon+delay===timer.end);
    }
    const interval=clock.checkpoint(s);
    const verified=clock.restore(interval.text,interval.head);
    const elapsed=verified.due.length===1;
    const effects=receipt.effects.filter(r=>r.event===event.id);
    check(elapsed===(timer.stage==='elapsed')&&active===(timer.stage!=='waiting'));
    check(effects.length===(elapsed?event.restores.length:0));
    check(effects.every((x,i)=>x.claim===event.restores[i]&&x.at===timer.end&&!event.excludes.includes(x.claim)));
    return Object.freeze({active,elapsed,work:s.revision,claims:effects.length,
      basis:fingerprint([LINK,retained.head,interval.head]),permissions:Object.freeze([])});
  };
}
module.exports={link};
