'use strict';
// PHB 215. Retain the divination tokens. Share the approved long-rest
// counter with the oracles, keeping the chance roll out of visible events.
const {ceremony,check}=require('../../dm-spell-ceremony.cjs');
const {review,status,remember,recover}=require('../../dm-spell-oracle.cjs');
const id='augury',omens=['Weal','Woe','Weal and woe','Nothing'];
function inspect(s,q,o){
  const prior=s.oracles?.[q.actor]?.count?.[id]??0;
  check(!status(s,q.actor)&&Number.isSafeInteger(prior+1)&&prior>=0&&o.courseReviewed===true&&
    Number.isSafeInteger(o.startsInSeconds)&&o.startsInSeconds>=0&&o.startsInSeconds<=1800&&
    o.answer?.witness===q.actor&&o.answer.key===o.course&&omens.includes(review(o.answer)));
  return {prior,omen:o.answer.words};
}
function apply(s,c,d,draw){
  const book=(s.oracles??={})[c.actor]??={count:{},audiences:[],readings:[]};
  book.count[id]=d.prior+1;
  const start=s.last.rolls.length;
  const random=d.prior>0&&draw(100)<=Math.min(100,d.prior*25);
  const answer=random?omens[draw(4)-1]:d.omen;
  book.readings.push({id,instance:c.instance,clock:s.clock,rolls:s.last.rolls.splice(start)});
  remember(s,c.actor,answer);
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'minute'],range:['point','self',null],
  target:{kind:'self',range:0},material:'divination-tokens',copper:2500,inspect,apply}),recover});
