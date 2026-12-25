// Private arithmetic comparison only. Never roll or apply a result.
'use strict';
const {check,wire,fields,integer,digest,fingerprint,plain}=require('../rules-expansion/record.cjs');
const {bind:direction}=require('./atlas_verdict_views.cjs');
const pin='f1143e1f69f1587c82f6a5a1639ceccd2d812bda3d66aa6681cc7a50398020b7';
function bind(text,index,scope,ticket,owner){
  check(typeof text==='string'&&digest(text)===pin);
  const d=JSON.parse(text),reader=direction(index,scope,ticket,owner);
  check(d.entry===owner.access.entry&&d.group===scope.group&&scope.revision===d.revision);
  check(wire(ticket)===wire(d.views[scope.role])&&!d.permissions.length&&d.authority==='comparison-only');
  check(d.success===null&&d.eligibility===null&&d.activation===null);
  const {number,sides,mean}=d.quantity;
  check(integer(number,1,20)&&[4,6,8,10,12,20].includes(sides)&&Math.floor(number*(sides+1)/2)===mean);
  function compare(checkpoint,anchors,record){
    // A recorded fail is required even for a fixed-value comparison.
    const verdict=reader.inspect(checkpoint,anchors);
    check(verdict.status==='compare'&&verdict.reference&&!verdict.terminal&&!verdict.permissions.length);
    plain(record);
    fields(record,record.mode==='fixed'?['mode']:['mode','faces']);
    check(record.mode==='fixed'||record.mode==='faces'&&Array.isArray(record.faces)&&
      record.faces.length===number&&record.faces.every(v=>integer(v,1,sides)));
    const value=record.mode==='fixed'?mean:record.faces.reduce((a,b)=>a+b,0);
    return Object.freeze({value,receipt:fingerprint([pin,verdict.reference,record,value]),permissions:Object.freeze([]),
      eligibility:null,recipient:null,effect:null,activation:null,terminal:false});
  }
  return Object.freeze({compare});
}
module.exports={bind};
