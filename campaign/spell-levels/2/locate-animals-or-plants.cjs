'use strict';
// PHB 256. Preserve only range and direction, never a private candidate ID.
const {ceremony,check}=require('../../dm-spell-ceremony.cjs');
const {stamp}=require('../../spell-rulings/host.cjs');
const {remember}=require('../../spell-rulings/knowledge.cjs');
const {nearest}=require('./locate-object.cjs');
const id='locate-animals-or-plants';
function inspect(s,q,o){
  check(o.observer===q.actor&&o.complete===true&&stamp(o.ref)&&o.familiar===true&&
    ['beast','plant'].includes(o.kind)&&Array.isArray(o.candidates)&&
    o.candidates.every(r=>r.ref===o.ref&&r.kind===o.kind));
  const row=nearest(s,o.candidates,5*5280);
  return row?{feet:row.feet,bearing:row.bearing}:null;
}
function apply(s,c,d){
  remember(s,c.actor,d?'The nearest match is '+d.feet+' feet away ('+d.bearing+').':'You sense no match within five miles.');
}
module.exports=Object.freeze(ceremony({id,level:2,casting:[1,'action'],range:['point','self',null],
  target:{kind:'self',range:0},material:'bloodhound-fur',inspect,apply}));
