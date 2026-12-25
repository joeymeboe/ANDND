'use strict';
// One separately authorized encounter snapshot, with no mutation of the
// host world. Only the adjudicator can see proof, labels or branch results.
const {createHash}=require('node:crypto');
const {check,fields,plain,key,list,integer,journal}=require('../rules-expansion/record.cjs');
const R=require('../../game/dm-rules.js');
const sha=raw=>createHash('sha256').update(raw).digest('hex');

function rules(raw,expected){
  check(typeof raw==='string'&&raw.length<500000&&sha(raw)===expected);
  const body=JSON.parse(raw);
  check(body.format===1&&body.authority==='rehearsal-only');
  const all=new Map(),attached=new Map();
  for(const r of body.entries){
    check(key(r.id)&&!all.has(r.id)&&r.all.length>0&&r.all.length<=8&&r.checks.length>0&&r.checks.length<=2);
    if(r.linked!==null){
      const parent=all.get(r.linked);
      check(parent?.kind==='group'&&parent.pdf===r.pdf&&!attached.has(parent.id)
        &&JSON.stringify(r.checks)===JSON.stringify(parent.checks)
        &&JSON.stringify(r.all)===JSON.stringify(parent.all));
      attached.set(parent.id,r);
    }
    all.set(r.id,r);
  }

  function prepare(input){
    plain(input);
    fields(input,['play','decision','event','members','variant','proof']);
    const scope=structuredClone(input);
    const {play,event,decision,members,variant,proof}=scope;
    check(key(play)&&key(event)&&all.has(decision));
    const r=all.get(decision),group=r.kind==='group';
    check(!r.linked&&integer(variant,0,r.checks.length-1));
    list(members,1,group?8:1);
    const ids=new Set(members.map(a=>a.sheet.id));
    check(ids.size===members.length);
    const extra=r.variantGate?[r.variantGate]:[];
    fields(proof,[...r.all.filter(p=>p.subject==='scene').map(p=>p.key),...extra]);
    if(r.variantGate)check(proof[r.variantGate]===(variant===1));
    const plans=members.map(a=>{
      fields(a,['sheet','facts']);
      const required=r.all.filter(p=>p.subject==='actor').map(p=>p.key);
      fields(a.facts,r.advantage?[...required,r.advantage]:required);
      for(const p of r.all){
        const entry=(p.subject==='scene'?proof:a.facts)[p.key];
        const required=r.variantGate&&variant===1&&p.key==='on-shore'?false:p.is;
        check(entry===required);
      }
      const test={...r.checks[variant]};
      if(r.kind==='tool')test.tool='trained-tools';
      if(r.advantage){
        check(typeof a.facts[r.advantage]==='boolean');
        test.advantage=Number(a.facts[r.advantage]);
      }
      const plan=R.preview(a.sheet,test);
      return {test,plan};
    });
    const api=journal([R.version,expected,scope],()=>({pending:false,resolved:false,outcome:null}),
      (state,c)=>{
        const base=['verb','revision','request','event'];
        fields(c,c.verb==='commit'?[...base,'faces']:base);
        check(!state.resolved&&c.event===event);
        if(c.verb==='prepare'){
          check(!state.pending&&state.revision<511);
          state.pending=true;
          return null;
        }
        check(state.pending);
        state.pending=false;
        if(c.verb==='cancel')return null;
        check(c.verb==='commit');
        list(c.faces,members.length,members.length);
        const results=plans.map(({test,plan},i)=>{
          list(c.faces[i],plan.dice,plan.dice);
          return R.resolve(members[i].sheet,test,c.faces[i]);
        });
        const success=results.some(x=>x.success);
        const mark=rule=>success?rule.passFlag:rule.failFlag;
        const flags=[mark(r)];
        const sibling=attached.get(r.id);
        if(sibling)flags.push(mark(sibling));
        state.resolved=true;
        state.outcome={success,flags:flags.filter(Boolean),totals:results.map(x=>x.total),
          severe:r.margin!==null&&results[0].total<=results[0].dc-r.margin,
          effectsApplied:false};
        return {success};
      });
    return Object.freeze({...api,plans:()=>plans.map(x=>structuredClone(x.plan))});
  }
  return Object.freeze({prepare});
}
module.exports={rules};
