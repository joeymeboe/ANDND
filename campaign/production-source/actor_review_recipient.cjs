'use strict';
// Compare exactly one additional actor-only receipt. The host retains both
// checkpoint heads. No new disclosure, grant, source wording or writer.
const {check,digest,fields,key,wire}=require('../rules-expansion/record.cjs');
const {open}=require('./atlas-branchbook.cjs');
const {load}=require('./regions-v2.cjs');
const PIN='b760fb127028b6025b0b29f372591c38dbdc6bbedd7881f2241bf28758c3f51b';
const hash=v=>digest(wire(v).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+'\n');

function witnesses(files,branches,bundle,raw){
  check(typeof raw==='string'&&raw.length<32000&&digest(raw)===PIN);
  const data=JSON.parse(raw);
  check(data.authority==='comparison-only'&&!data.permissions.length&&data.restriction==='confirmed-witness-only');
  check(typeof bundle==='string'&&bundle.length<3000000&&digest(bundle)===data.parents[0]);
  const world=load(files),book=open(files,branches);
  check(data.parents[1]===digest(branches)&&data.parents[2]===digest(files.regional));
  const prior=JSON.parse(bundle),region=prior.groups[data.group],keys=Object.keys(data.recipients);
  check(data.revision===prior.revision&&keys.length===1&&!Object.hasOwn(prior.recipients,keys[0]));
  const cue=keys[0],claim=data.recipients[cue],record=region.records.find(r=>r.id===data.entry);
  check(record.state==='withheld'&&record.kind==='cue-revelation'&&record.unit===claim.unit);
  check(region.issues.some(i=>i.entry===data.entry&&i.identity===data.issue&&i.reason==='recipient-or-condition'));
  const decision=JSON.parse(branches).rows[claim.decision],success=decision.branches[1];
  check(decision.record===claim.record&&decision.unit===claim.unit&&success.type==='memory'
    &&claim.audience==='actor'&&success.audience===claim.audience&&success.claim===claim.claim);
  return function inspect(scope,baseline,current,request){
    fields(request,['role','cue','visit','actor']);
    fields(current,['text','head']);
    const {visit,actor}=request;
    check(request.role==='editor'&&request.cue===cue&&key(visit)&&key(actor));
    book.review(scope,baseline,visit);
    const base=JSON.parse(baseline.text),frame=scope.visits[base.position-1],result=base.results.at(-1);
    check(frame.decision===claim.decision&&result.record===claim.record);
    const api=world.tour(scope),state=api.restore(current.text,current.head);
    check(state.entries.length>=base.entries.length&&wire(state.entries.slice(0,base.entries.length))===wire(base.entries));
    const messages=api.observations(state,actor).filter(m=>m.source===visit);
    if(!messages.length)return {status:'unobserved',permissions:[]};
    // Even an authorized, committed report is not first-hand evidence.
    check(result.success&&messages.length===1&&actor===frame.participants[0].actor);
    const [m]=messages;
    check(m.via==='direct'&&m.owner===actor&&hash(m.fact)===claim.claim);
    return {status:'direct',permissions:[]};
  };
}
module.exports={witnesses};
