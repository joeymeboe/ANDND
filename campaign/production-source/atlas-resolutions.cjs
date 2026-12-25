'use strict';
const {digest,check,fields,list,integer,journal}=require('../rules-expansion/record.cjs');
const {open}=require('./atlas-branchbook.cjs');
const PIN='15e6d09f1ab56ee77bb0c5fba1a15c237cb71af1b869a3a9dea79172916a62ba';
function adjudicate(files,branches,raw){
  check(typeof raw==='string'&&raw.length<200000&&digest(raw)===PIN);
  const data=JSON.parse(raw);
  check(!data.permissions.length&&data.inputs[2]===digest(files.regional)&&data.inputs[3]===digest(branches));
  const controller=open(files,branches);
  return function compare(scope,cp,id){
    const review=controller.review(scope,cp,id);
    const state=JSON.parse(cp.text);
    check(review.health==='withheld'&&state.boundary===id);
    const visit=scope.visits[state.position-1],actor=visit.participants[0].actor;
    const result=state.results.at(-1);
    const q=data.branches[visit.decision];
    check(q&&q.record===result.record&&visit.participants.length===1);
    const current=q.branches[Number(result.success)];
    if(!current)return {status:'unspecified',permissions:[]};
    const effect=current.condition,params=current.value;
    const api=journal([PIN,review.review,actor,id],()=>({comparison:null}),(s,c)=>{
      check(s.comparison===null&&c.actor===actor&&c.verb==='inspect');
      const base=['verb','actor','revision','request'];
      const output={citation:current.part.pin,actor,effect,permissions:[]};
      if(effect==='damage'){
        fields(c,[...base,'faces']);list(c.faces,params.number,params.number);
        let score=0;
        for(const n of c.faces){check(integer(n,1,params.sides));score+=n;}
        output.amount=Math.floor(score/params.divisor);
        output.category=params.category;
      }else if(effect==='exhaustion'){
        fields(c,[...base,'prior']);check(integer(c.prior,0,5));
        output.next=c.prior+params.increment;
      }else{
        fields(c,base);
        if(effect==='fall')output.feet=params.feet;
        else if(effect==='condition')output.name=params.name;
        else check(effect==='reference');
      }
      s.comparison=output;
      return {review:review.review,applied:false};
    });
    return Object.freeze({...api,status:effect,permissions:[]});
  };
}
module.exports={adjudicate};
