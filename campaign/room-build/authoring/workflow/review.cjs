'use strict';
// Offline review only. "brief" is an independent inventory prepared from
// local sources, never an assertion embedded in a proposed marker file.
const {isDeepStrictEqual:equal} = require('node:util');
const {createHash} = require('node:crypto');
const {validate} = require('../schema/indicators.cjs');
const {footprint} = require('../schema/footprint.cjs');
const {front} = require('../../placement/coordinates.cjs');

const compare = (a,b) => a.id<b.id ? -1 : a.id>b.id ? 1 : 0;
function check(ok) {
  if (!ok) throw new TypeError('Invalid independent authoring brief');
}
function unique(rows) {
  check(Array.isArray(rows) && rows.every(r=>typeof r?.id === 'string' &&
    /^[a-z][a-z0-9-]{0,95}$/.test(r.id)) && new Set(rows.map(r=>r.id)).size===rows.length);
  return [...rows].sort(compare);
}
function pin(record) {
  return createHash('sha256').update(JSON.stringify(record)).digest('hex');
}
function review(file,context,brief) {
  const candidate = validate(file,context);
  check(brief?.version===1 && brief.room===candidate.room);
  const region = footprint(context.reference,context.outline,check);
  const sources = unique(brief.sources).map(({id,role,digest})=>{
    check(context.sources.includes(id) && ['map','description','adaptation','style'].includes(role) &&
      typeof digest==='string' && /^[a-f0-9]{64}$/.test(digest));
    return {id,role,digest};
  });
  const roles = new Map(sources.map(s=>[s.id,s.role]));
  for (const role of ['map','description','adaptation']) check(sources.some(s=>s.role===role));
  const items = unique(brief.items);
  const byID = new Map(candidate.objects.map(m=>[m.id,m]));
  const queue = [], account = [];
  const keys = ['region','wall','facing','support'];
  const flags = (id,code,field,refs=[],statements=[]) => {
    const finding = {id,code,field,refs:[...refs].sort()};
    if (field==='region' && statements.length)
      finding.alternatives = statements.map(c=>({source:c.source,region:[...c.region]}));
    queue.push(finding);
  };
  for (const item of items) {
    const {id,kind,required,claims} = item;
    check(typeof required==='boolean' && context.types.some(t=>t.kind===kind) &&
      Array.isArray(claims) && claims.length>0);
    const m = byID.get(id);
    byID.delete(id);
    const refs = claims.map(c=>c.source);
    check(refs.every(s=>roles.has(s)) && new Set(refs).size===refs.length);
    for (const c of claims) {
      check(Object.keys(c).every(k=>k==='source' || keys.includes(k)));
      if (Object.hasOwn(c,'wall')) check(front.includes(c.wall));
      if (Object.hasOwn(c,'region')) region(c.region,c.wall,'claim');
    }
    account.push({id,kind,required,present:!!m,refs:refs.sort(),certainty:m?.certainty ?? null});
    if (!m && required) flags(id,'missing','id',refs);
    if (m) {
      if (m.kind!==kind) flags(id,'kind-mismatch','kind',refs);
      if (m.required!==required) flags(id,'requirement-mismatch','required',refs);
      if (!refs.includes(m.source)) flags(id,'unlinked','source',refs);
    }
    for (const key of keys) {
      const stated = claims.filter(c=>Object.hasOwn(c,key));
      const ids = stated.map(c=>c.source);
      if (stated.some(c=>!equal(c[key],stated[0][key]))) {
        flags(id,'disagreement',key,ids,stated);
      } else if (m && stated.length && !equal(m[key],stated[0][key])) {
        flags(id,'mismatch',key,ids,stated);
      } else if (m && Object.hasOwn(m,key) && !stated.length) {
        flags(id,m.certainty==='artistic' ? 'review-choice' : 'unlabeled-choice',key,refs);
      }
    }
    if (!m) continue;
    // A study can approve a visual choice. It cannot turn it into a
    // measurement. Require the chosen source itself to back the region.
    const origin = claims.find(c=>c.source===m.source);
    const role = roles.get(m.source);
    if (m.certainty==='measured' && (role!=='map' || !origin?.region))
      flags(id,'unsupported-measurement','certainty',refs);
    if (role==='style' && m.certainty!=='artistic')
      flags(id,'unlabeled-choice','certainty',refs);
    if (m.certainty==='artistic' && role!=='style')
      flags(id,'review-choice','certainty',refs);
  }
  for (const m of byID.values()) {
    account.push({id:m.id,kind:m.kind,required:m.required,present:true,refs:[],certainty:m.certainty});
    flags(m.id,'unlisted','id');
  }
  const contacts = unique(brief.contacts ?? []).map(({id,edge,source})=>{
    check(roles.get(source)==='map' && Array.isArray(edge) && edge.length===2 &&
      edge.every(p=>Array.isArray(p) && p.length===2 && p.every(Number.isSafeInteger)));
    const [a,b]=edge;
    // Only reproduce a segment on the supplied survey. No inferred aperture.
    check(context.outline.loops.some(loop=>loop.some((p,i)=>{
      const q=loop[(i+1)%loop.length];
      return (equal(a,p) && equal(b,q)) || (equal(b,p) && equal(a,q));
    })));
    return {id,source,edge:structuredClone(edge)};
  });
  const required = items.filter(i=>i.required);
  return {
    version:1,room:candidate.room,status:queue.length ? 'held' : 'candidate',
    file:candidate,sources,contacts,queue,account:account.sort(compare),
    mandatory:{total:required.length,present:required.filter(i=>account.some(a=>a.id===i.id&&a.present)).length},
    pins:{brief:pin(brief),outline:pin(context.outline),file:pin(candidate)}
  };
}
module.exports = {review,pin};
