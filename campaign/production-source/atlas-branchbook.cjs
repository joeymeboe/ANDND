'use strict';
// Internal authoring receipt. Never send this to a narrator or the game.
// Historical checks remain readable only under their actual revision.
const {check,fields,plain,digest,wire}=require('../rules-expansion/record.cjs');
const {load}=require('./regions-v2.cjs');
const PIN='b2df77ae0cfc81786ca345250f6fd4629fa4e0ef6b35fe195eb09b7eb0570bd5';
const hash=v=>digest(wire(v).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+'\n');

function open(files,raw){
  const world=load(files);
  check(typeof raw==='string'&&raw.length<1000000&&digest(raw)===PIN);
  const book=JSON.parse(raw),region=JSON.parse(files.regional);
  check(book.inputs[0]===digest(files.regional)&&!book.permissions.length&&book.authority==='rehearsal-only');
  const rows=new Map(region.tests.map(r=>[r.id,r])),children=new Map();
  for(const [id,q] of rows){
    const row=book.rows[id];
    check(row.record===q.record&&row.region===q.region&&row.unit===q.unit);
    check(row.requirements===hash(q.requires)&&row.guards===hash(q.options));
    if(q.options.linked){
      check(!children.has(q.options.linked)&&q.scope==='group-member');
      children.set(q.options.linked,id);
    }
  }
  function review(input,cp,visit){
    plain(input);fields(cp,['text','head']);
    const state=world.tour(input).restore(cp.text,cp.head);
    check(!state.closed&&!state.pending&&state.current===visit&&state.entries.at(-1)?.command.verb==='confirm');
    const frame=input.visits[state.position-1],result=state.results.at(-1);
    check(frame.id===visit&&result.source===visit&&!result.terminal&&!result.effectsApplied);
    const actor=frame.participants[0].actor;
    const id=frame.decision,q=rows.get(id);
    check(q.record===result.record);
    const linked=[id];
    if(children.has(id))linked.push(children.get(id));
    const branches=linked.map(k=>book.rows[k].branches[Number(result.success)]);
    const flags=branches.filter(r=>r.type==='flag');
    check(wire(flags.map(r=>r.claim))===wire(result.flags.map(hash)));
    const direct=state.memories.filter(m=>m.source===visit);
    const branch=branches[0];
    if(branch.type==='memory'){
      const who=branch.audience==='actor'?[actor]:frame.witnesses;
      check(wire(direct.map(m=>m.owner))===wire(who)&&direct.every(m=>m.via==='direct'&&hash(m.fact)===branch.claim));
    }else check(!direct.length);
    if(branch.type==='review')check(result.classification.target===actor&&hash(result.classification.fact)===branch.claim);
    else check(result.classification===null);
    if(branch.type==='discovery')check(hash(result.discovery)===branch.claim);
    else check(result.discovery===null);
    const primary=book.rows[id];
    if(primary.saving)check(state.boundary===visit);
    return {review:digest(wire([PIN,cp.head,visit])),directions:branches.map(r=>r.type),
      observers:direct.length,contexts:primary.conditions.map(c=>c.role),
      health:primary.formula?'requires-confirmation':primary.saving?'withheld':'outside',
      permissions:[]};
  }
  return Object.freeze({review});
}
module.exports={open};
