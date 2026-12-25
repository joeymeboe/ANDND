'use strict';
const fs = require('node:fs');
const {interpret} = require('../../interpretation68/index.cjs');
const {reconcile} = require('../../reconciliation69/index.cjs');
const {review,digest} = require('./index.cjs');

const rules = digest([__filename,require.resolve('./index.cjs'),
  require.resolve('../../reconciliation69/index.cjs'),require.resolve('../../reconciliation69/measure.cjs')]
  .map(file=>fs.readFileSync(file,'utf8')));

// Trusted local snapshots are independent of author answers. Validate the full
// snapshots first, then retain only local evidence for reuse across revisions.
function inspect({source,plan}, trusted) {
  if (typeof source!=='string' || digest(source)!==trusted.source) throw Error('stale text');
  if (digest(plan)!==trusted.plan) throw Error('stale map');
  const text = interpret(source);
  return {text,geometry:reconcile(plan)};
}

function claim(text, candidateId, floor, dependencies={}) {
  const candidate = text.candidates.find(c=>c.id===candidateId);
  if (!candidate) throw Error('unknown claim');
  const citations = candidate.refs.map(id=>{
    const {doc,page,line,region,box,text:excerpt} = text.spans.find(s=>s.id===id);
    return {id,doc,page,line,region,box,excerpt};
  });
  return {id:candidate.id,floor,cause:candidate.id,candidates:[candidate],citations,
    dependencies:{...dependencies,rules:digest([rules,text.rules]),claim:digest(candidate)},
    checks:['source-binding'],protected:text.questions.some(q=>q.refs.some(ref=>candidate.refs.includes(ref)))};
}

// Narrow adapter for singleton inventory ties on a plain unified plan.
// Recompute candidates before replay. Never use a saved answer as geometry.
function inventory({source,plan},trusted,{answers=[],ledger=[]}={}) {
  const {geometry:before} = inspect({source,plan},trusted);
  const questions = [], narrowed = structuredClone(plan);
  const bindings = [];
  for (const h of before.holds.filter(h=>h.reason==='tied repairs')) {
    const items = narrowed.inventory?.filter(i=>i.id===h.id) || [];
    if (items.length!==1 || items[0].floor!==h.floor || h.cells.length!==1) continue;
    const item = items[0], floor = plan.floors.find(f=>f.id===h.floor);
    const candidates = h.alternatives.map(([cell])=>({id:digest([h.floor,h.id,cell]),cell}));
    const cause = digest(['inventory',h.floor,h.id]);
    const citations = [{floor:h.floor,id:h.id,cells:h.cells,crop:h.crop}];
    const local = [...h.cells,...candidates.map(c=>c.cell)].map(([x,y])=>
      [x,y,[-1,0,1].map(dy=>[-1,0,1].map(dx=>floor.rows[y+dy]?.[x+dx]??null))]);
    const dependencies = {rules,placement:digest(item),region:digest([plan.feet,floor.height,
      floor.rotation??0,floor.layer,floor.marks??{},local])};
    for (const hold of before.holds.filter(x=>x.id===h.id &&
      (x===h || x.reason==='collision or route conflict'))) {
      questions.push({id:digest([cause,hold.reason]),floor:h.floor,cause,candidates,
        citations,dependencies,checks:[hold.reason]});
    }
    bindings.push({cause,item,candidates});
  }
  const result = review({questions,answers,ledger});
  for (const {cause,item,candidates} of bindings) {
    const packet = result.packets.find(p=>p.cause===cause);
    const decision = result.accepted.find(a=>a.key===packet.key);
    if (decision) item.alternatives = [candidates.find(c=>c.id===decision.choice).cell];
  }
  // The #69 holds after rerunning are authoritative, including unsupported cases.
  return {before,result,after:reconcile(narrowed),narrowed};
}
module.exports = {inspect,claim,inventory};
