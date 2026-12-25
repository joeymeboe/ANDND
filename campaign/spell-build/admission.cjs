'use strict';
// Trusted reader setup only. Intersect the reader's explicitly supported
// effects, the current scene and earned, affordable grants before making
// private choices. Only SpellDecision can approve or execute the result.
const {createHash}=require('node:crypto');
const {funding}=require('../spell-access.cjs');
const {describe,bind}=require('./bind.cjs');
const check=ok=>{if(!ok)throw Error('Unverified spell scene.')};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// Generate individual creature choices only. Labels, potential recipients,
// higher rank funding and after-effects remain the responsibility of the host.
// Deliberately omit areas, linked rays, condition selectors and object modes.
const single=new Set(['fire-bolt','blight','guidance','resistance','cure-wounds',
  'healing-word','shield-of-faith','death-ward','heal','regenerate']);
function measured(library,ids,targetsFor){
  check(Array.isArray(ids)&&ids.every(id=>single.has(id))&&typeof targetsFor==='function');
  const handlers=new Map(bind(library,ids).map(h=>[h.id,h]));
  return ids.map(id=>({id,offers(s,actor,rank,g){
    const row=library.lookup(id),characterLevel=s.casters[actor].characterLevel;
    const {target:spec}=handlers.has(id)?handlers.get(id).spec({rank,characterLevel}):
      require('../spell-support.cjs').spec(row,{id,rank});
    check(['creature','either'].includes(spec.kind)&&(spec.max??1)===1&&!spec.area&&!spec.link);
    const needs=['measured-range'];
    if(spec.sight)needs.push('sight');
    if(row.range[1]==='touch')needs.push('touch');
    if(['guidance','resistance'].includes(id))needs.push('willing');
    const seen=g.observers[actor].ids;
    return targetsFor(s,actor,id,rank,g).filter(({id:k})=>seen.includes(k)&&s.units[k]&&
      !s.units[k].hidden&&s.units[k].kind!=='object'&&!s.units[k].dead&&s.units[k].place===g.id)
      .map(({id:k,label})=>({targets:[k],target:label,measurement:{needs,spec}}));
  }}));
}
function admit(library,geometryFor,policies){
  const table=new Map();
  for(const {id,offers} of policies){
    const row=library.lookup(id);
    check(row?.id===id&&!table.has(id)&&typeof offers==='function');
    const info=describe(row);
    check(info.route!=='held'&&(!info.decision||info.adapter==='pilot'));
    table.set(id,{offers,privateChoice:!!info.decision});
  }
  function current(s,actor,only){
    const g=geometryFor(s,actor),p=s.casters[actor],seen=g.observers?.[actor];
    const plans=[],decisions=Object.create(null);
    check(p?.actor===actor&&g.stamp===s.sceneStamp&&g.mode===s.context&&
      g.id===s.units[actor].place&&Array.isArray(seen?.ids)&&seen.ids.includes(actor));
    const permitted=new Set(g.permitted?.[actor]??[]);
    for(const [id,policy] of table){
      if(only&&id!==only||!permitted.has(id))continue;
      // Some local handlers read the approved terms again after the debit.
      // A zero balance still has its grant, but must never create a menu row.
      const grants=only?p.grants.filter(grant=>grant.id===id):funding(p,id);
      const ranks=new Set(grants.map(x=>x.rank));
      for(const rank of ranks){
        for(const candidate of policy.offers(s,actor,rank,g)){
          const {targets,target,proof={},measurement,...selectors}=candidate;
          check(Array.isArray(targets)&&targets.every(k=>seen.ids.includes(k)&&!s.units[k]?.hidden)&&
            typeof target==='string'&&target.trim()&&
            Object.keys(selectors).every(k=>['point','variant','condition','boost'].includes(k)));
          if(measurement){
            const {sceneCapabilities}=require('./integration/world-scene.cjs');
            if(!sceneCapabilities(s,g,{...measurement,actor,id,revision:s.revision,stamp:g.stamp,
              targets,point:selectors.point}).ready)continue;
          }
          const plan={...selectors,id,targets,target,rank};
          if(policy.privateChoice){
            const a={...proof,spell:id,actor,rank,subjects:[...targets],place:g.id,stamp:g.stamp,
              reviewed:true,revision:s.revision};
            // Keep the handle stable across a counter or an elapsed interval.
            // The private record and the actual quote still pin the revision.
            const key='a-'+hash([plan,{...a,revision:0}]).slice(0,40);
            check(!Object.hasOwn(decisions,key));
            decisions[key]=a;
            plan.decision=key;
          }
          plans.push(plan);
        }
      }
    }
    return {plans,decisions};
  }
  const config=new Map([...table].filter(([,v])=>v.privateChoice)
    .map(([id])=>[id,{lookup:(s,k)=>current(s,k,id).decisions}]));
  return {handlers:bind(library,[...table.keys()],config),plans:s=>current(s,s.turn.active).plans};
}
module.exports={admit,measured};
