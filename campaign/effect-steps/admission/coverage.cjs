'use strict';

// An independent inspection owner supplies the complete observed byte ranges
// and loaded identities. The producer cannot choose its expected manifest.
module.exports = function(records,input,host) {
  const {fields,index,integer,ordered}=host.inputs;
  const {approved,observed}=fields(input,['approved','observed'],'coverage');
  const stamp=x=>host.digestText(JSON.stringify(ordered(x)));
  const hold=(reason,id)=>({status:'hold',reason,id});
  if (!approved || approved.authenticated!==true || !observed ||
      observed.inspected!==true || observed.policy!==stamp(approved.policy)) return hold('evidence',null);
  const {sources,outputs,loads}=approved.policy;
  const origins=index(sources,'coverage.sources');
  const artifacts=index(outputs,'coverage.artifacts');
  const expected=index(loads,'coverage.loads');
  if (!origins.size || !artifacts.size || !expected.size) return hold('missing',null);
  const owners=new Map();
  for (const item of origins.values()) {
    if (!item.implementation || (owners.has(item.owner) && owners.get(item.owner)!==item.implementation))
      return hold('duplicate',item.owner);
    owners.set(item.owner,item.implementation);
  }
  const touched=new Set();
  for (const [id,item] of artifacts) {
    let pos=0;
    for (const range of item.ranges) {
      const source=origins.get(range.source);
      if (!source || source.digest!==range.input || range.owner!==source.owner ||
          !source.transforms.includes(range.transform)) return hold('source',id);
      if (range.start!==pos || integer(range.end,'coverage.end',1)<=pos) return hold('range',id);
      pos=range.end;
      touched.add(source.id);
    }
    if (!pos || pos!==integer(item.bytes,'coverage.bytes',1)) return hold('range',id);
  }
  if (touched.size!==origins.size) return hold('source',null);
  for (const load of loads) {
    const product=artifacts.get(load.artifact);
    if (!product || product.digest!==load.digest ||
        !product.ranges.some(r=>r.owner===load.owner)) return hold('load',load.id);
  }
  const modes=index(observed.runs,'coverage.runs');
  if (modes.size!==2 || !modes.has('build.clean') || !modes.has('build.warm')) return hold('runs',null);
  for (const run of modes.values()) {
    const built=index(run.outputs,'coverage.outputs');
    const bound=index(run.loads,'coverage.loaded');
    if (built.size!==artifacts.size || bound.size!==expected.size) return hold('membership',run.id);
    for (const [id,item] of artifacts)
      if (!built.has(id) || stamp(item)!==stamp(built.get(id))) return hold('changed',id);
    for (const [id,item] of expected)
      if (!bound.has(id) || stamp(item)!==stamp(bound.get(id))) return hold('load',id);
  }
  return {status:'matched',policy:observed.policy,owners:owners.size,outputs:artifacts.size,loads:expected.size};
};
