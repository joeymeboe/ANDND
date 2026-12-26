'use strict';

// Evaluate inert, independently witnessed observations. Only the gate owner
// supplies requirements. A matching report does not activate any candidate.
module.exports = function(records,input,host) {
  const {fields,index,ordered}=host.inputs;
  const {policy,inspected}=fields(input,['policy','inspected'],'evidence');
  const hash=x=>host.digestText(JSON.stringify(ordered(x)));
  const hold=(reason,id)=>({status:'hold',reason,id});
  if (!policy || policy.authenticated!==true || !inspected || inspected.authenticated!==true ||
      policy.author===inspected.reviewer || policy.reviewer!==inspected.reviewer ||
      inspected.policy!==hash(policy)) return hold('authority',null);
  const checks=index(policy.stages,'evidence.stages');
  const seen=index(inspected.stages,'evidence.observed');
  if (!checks.size || checks.size!==seen.size || !policy.inputs.length ||
      hash(policy.inputs)!==hash(inspected.inputs)) return hold('inputs',null);
  let parent=hash(policy.inputs);
  let count=0;
  for (const [id,expectation] of checks) {
    const row=seen.get(id);
    if (!row || row.before!==parent || row.owner!==expectation.owner ||
        row.artifact!==expectation.artifact || row.control!=='matched') return hold('chain',id);
    const actual=index(row.probes,'evidence.probes');
    const wanted=index(expectation.probes,'evidence.negative');
    if (!wanted.size || wanted.size!==actual.size) return hold('missing',id);
    for (const [key,required] of wanted) {
      const observed=actual.get(key);
      if (!observed || observed.status!=='refused' || observed.stage!==id ||
          observed.reason!==required.reason || observed.input!==required.input ||
          observed.changed!==false) return hold('probe',key);
      count++;
    }
    parent=hash(row);
  }
  if (inspected.last!==parent) return hold('detached',null);
  return {status:'matched',stages:checks.size,checks:count,last:parent};
};
