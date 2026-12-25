// Local authoring only. Require the same independently anchored result,
// participant and visit as the regional writer. No command is issued here.
'use strict';
const {open}=require('./atlas-branchbook.cjs');
const {check,fields,integer,list,digest,fingerprint,plain}=require('../rules-expansion/record.cjs');
const pin='7f287ff692dcdb5ed33652e3591af57ad01560cd2d3042915245de45744a823e';
function bind(role,files,book,raw){
  check(role==='rule'&&typeof raw==='string'&&digest(raw)===pin);
  const data=JSON.parse(raw),original=open(files,book);
  check(data.inputs[1]===digest(files.regional)&&data.inputs[2]===digest(book)&&!data.permissions.length&&data.writer===null);
  function inspect(scope,checkpoint,held){
    plain(held);fields(held,['actor','play','visit','head']);
    check(scope.id===held.play&&held.head===checkpoint.head);
    const base=original.review(scope,checkpoint,held.visit);
    check(base.health==='withheld'&&!base.permissions.length);
    const state=JSON.parse(checkpoint.text),frame=scope.visits[state.position-1],result=state.results.at(-1);
    const row=data.rows[frame.decision];
    check(row&&row.record===result.record&&!result.terminal&&!result.effectsApplied&&state.boundary===held.visit);
    check(frame.variant===0&&frame.participants.length===1&&frame.participants[0].actor===held.actor);
    const branch=row.case,pass=result.success;
    const divisor=branch.divisors?.[Number(pass)];
    const type=pass&&!divisor?'unspecified':branch.mode;
    const stamp=fingerprint([pin,held,base.review,row.run,type]);
    function compare(input){
      plain(input);
      let value=null;
      if(type==='quantity'||type==='duration'){
        const spec=branch.quantity??branch;
        if(input.mode==='mean'){
          fields(input,['mode']);
          check(type==='quantity'&&spec.mean!==null);
          value=spec.mean;
        }else{
          fields(input,['mode','faces']);
          check(input.mode==='observed');
          list(input.faces,spec.number,spec.number);
          value=0;
          for(const face of input.faces){check(integer(face,1,spec.sides));value+=face}
        }
        if(type==='quantity')value=Math.floor(value/divisor);
        else value+=spec.add;
      }else{
        check(type!=='unspecified');
        fields(input,[]);
      }
      return Object.freeze({type,value,unit:type==='duration'?branch.domain:null,
        receipt:fingerprint([stamp,input,value]),permissions:Object.freeze([]),
        effect:null,audience:Object.freeze([]),activation:null,terminal:false,clock:null});
    }
    return Object.freeze({type,compare,stamp});
  }
  return Object.freeze({inspect});
}
module.exports={bind};
