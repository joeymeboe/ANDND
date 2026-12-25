'use strict';
// Read-only intake of the three review manifests. There is deliberately no
// path to the game, source text, private setup, narrative or a save writer.
const {createHash}=require('node:crypto');
const check=ok=>{if(!ok)throw Error('Review evidence rejected.');};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const tag=value=>hash(JSON.stringify(value));
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const key=s=>typeof s==='string'&&s.length>0&&s.length<=256;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const list=v=>{check(Array.isArray(v)&&v.length<=100000);return v;};
const distinct=v=>new Set(v).size===v.length;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const count=(m,k)=>m.set(k,(m.get(k)||0)+1);
const modes=Object.freeze({
  condition:['satisfy','refuse'],delayed:['before','due','after'],outcome:['succeed','fail'],
  dependency:['available','missing'],revelation:['witness','excluded'],table:['first','last','outside']
});
const catalogs=['regions','layout','coverage'];
const statuses=['candidate','reserved','external','unresolved'];
function fields(x,names){
  const allowed=names.split(' ');
  check(x&&Object.keys(x).length===allowed.length&&allowed.every(k=>Object.hasOwn(x,k)));
}
// A digest retained independently of all three documents catches valid
// substitutions, including changes that preserve every aggregate count.
function fingerprint(files){
  const h=createHash('sha256').update('andnd.review.contract.1');
  for(const name of catalogs){
    const b=files[name];
    check(Buffer.isBuffer(b)&&b.length>0&&b.length<=4194304);
    h.update(createHash('sha256').update(b).digest());
  }
  return h.digest('hex');
}
function freeze(x){
  if(x&&typeof x==='object'&&!Object.isFrozen(x)){
    for(const v of Object.values(x))freeze(v);
    Object.freeze(x);
  }
  return x;
}
function build(files,pin){
  fields(files,'regions layout coverage');
  check(hex(pin)&&fingerprint(files)===pin);
  const [r,l,c]=catalogs.map(k=>JSON.parse(files[k]));
  fields(r,'format regions revision');
  fields(l,'authority engine format groups links method revision samples source units');
  check(r.format===1&&l.format===1&&l.authority==='review-only'&&hex(l.source));
  check(hex(r.revision)&&r.revision===l.revision&&list(r.regions).length===c.sections&&c.sections>0);
  const byGroup=new Map(),owner=new Map(),blocked=new Set(),eligible=new Set(),inspected=new Set();
  const token=(...parts)=>tag([pin,...parts]);
  const metrics={regions:r.regions.length,units:c.pages,reviewUnits:0,withheldUnits:0,
    emptyGroups:0,unitsWithoutMarkers:0,inspectionUnits:0,disputedUnits:0,
    markers:0,markerChecks:0,duplicateMarkers:0,disputedMarkerStarts:0,
    disputedConditions:0,multiKindUnits:0,repeatedKindUnits:0,markerOffsetConflicts:0,
    references:0,duplicateReferences:0,referenceConflicts:0,layerCoincidences:0,
    selfReferences:0,withinGroup:0,crossGroup:0,unitPairs:0,groupPairs:0,
    duplicateEndpoints:0,reciprocalGroupPairs:0,outgoing:0,incoming:0,
    reviewRows:0,heldRows:0,approved:0,runtimeLinks:0};
  for(const k of [...Object.keys(modes),...statuses])metrics[k]=0;
  for(const g of r.regions){
    fields(g,'authority bindings blocked figures id keys references requirements units');
    check(g.authority==='review-only'&&key(g.id)&&!byGroup.has(g.id));
    const bucket={group:token('group',g.id),blocked:g.blocked.length,rows:[],outgoing:[],incoming:[]};
    byGroup.set(g.id,bucket);
    for(const u of list(g.units)){
      check(key(u)&&!owner.has(u));
      owner.set(u,g.id);
    }
    for(const u of list(g.blocked)){
      check(owner.get(u)===g.id&&!blocked.has(u));
      blocked.add(u);
    }
  }
  check(owner.size===c.pages&&blocked.size===c.pages-c.reopened);
  metrics.withheldUnits=blocked.size;
  const gseen=new Set();
  for(const g of list(l.groups)){
    const b=byGroup.get(g.group);
    check(b&&!gseen.has(g.group)&&b.blocked===g.blocked);
    gseen.add(g.group);
    if(!list(g.review).length)metrics.emptyGroups++;
    for(const u of g.review){
      check(owner.get(u)===g.group&&!eligible.has(u)&&!blocked.has(u));
      eligible.add(u);
    }
  }
  check(gseen.size===byGroup.size&&eligible.size===c.reopened);
  const anchors=new Map(),markers=new Map(),refs=new Map(),mirror=new Map(),layers=new Map();
  // Required cases are review questions only. Even a fully reconciled row
  // remains withheld. Source locations never enter the public totals.
  function row(unit,identity,kind,checks,reasons=[]){
    const bucket=byGroup.get(owner.get(unit));
    const value={id:token(...identity),unit:token('unit',unit),kind,checks,
      authority:'withheld',blockers:['author-review',...reasons]};
    bucket.rows.push(value);
    return value;
  }
  for(const u of list(l.units)){
    const id=u.unit;
    check(eligible.has(id)&&!inspected.has(id)&&owner.get(id)===u.group&&u.status==='pending');
    check(hex(u.source)&&hex(u.comparison)&&list(u.thresholds).every(x=>x.approval==='withheld'));
    inspected.add(id);
    const disputed=list(u.disagreements).map(x=>{
      check(list(x.source).length===2&&x.source.every(int)&&x.source[0]<=x.source[1]);
      return x.source;
    });
    const reasons=[];
    if(list(u.inspection).length){metrics.inspectionUnits++;reasons.push('inspection');}
    if(disputed.length){metrics.disputedUnits++;reasons.push('source-disagreement');}
    const groups=list(u.review);
    if(!groups.length){metrics.unitsWithoutMarkers++;reasons.push('marker-coverage-unknown');}
    if(groups.length>1)metrics.multiKindUnits++;
    if(groups.some(m=>m.offsets.length>1))metrics.repeatedKindUnits++;
    row(id,['unit',id],'unit',['manual-coverage'],reasons);
    for(const mark of groups){
      fields(mark,'kind offsets required');
      const kind=mark.kind;
      check(Object.hasOwn(modes,kind)&&same(modes[kind],mark.required)&&list(mark.offsets).length);
      for(const at of mark.offsets){
        check(int(at));
        metrics[kind]++;
        const index=tag([id,at]),known=anchors.get(index);
        if(known?.has(kind)){metrics.duplicateMarkers++;continue;}
        // An insertion has a single zero-width anchor, not an open-ended span.
        const overlap=disputed.some(([a,b])=>a===b?at===a:at>=a&&at<b);
        const gaps=overlap?['disputed-start']:[];
        if(overlap){
          metrics.disputedMarkerStarts++;
          if(kind==='condition')metrics.disputedConditions++;
        }
        const o=row(id,['normalized',id,kind,at],kind,[...mark.required],gaps);
        if(!known)anchors.set(index,new Map());
        anchors.get(index).set(kind,o);
        markers.set(o.id,o);
        metrics.markerChecks+=mark.required.length;
      }
    }
  }
  check(inspected.size===eligible.size);
  metrics.reviewUnits=inspected.size;
  metrics.markers=markers.size;
  metrics.markerOffsetConflicts=[...anchors.values()].filter(s=>s.size>1).length;
  for(const kinds of anchors.values())if(kinds.size>1)
    for(const o of kinds.values())o.blockers.push('ambiguous-marker');
  for(const k of Object.keys(modes))check(metrics[k]===c[k]);
  // Locator offsets use separate coordinate systems. A matching number is
  // never sufficient to attach a normalized marker to a reference.
  function locator(v){
    check(inspected.has(v.unit)&&['layer','reading','review'].includes(v.basis)&&int(v.offset));
    return tag([v.unit,v.basis,v.offset]);
  }
  for(const a of list(l.links)){
    fields(a,'basis destination digest offset owner review targetGroup unit');
    const site=locator(a),layer=tag([a.unit,a.basis]);
    check(hex(a.digest)&&(!layers.has(layer)||layers.get(layer)===a.digest));
    layers.set(layer,a.digest);
    check(a.owner===owner.get(a.unit)&&a.targetGroup===(owner.get(a.destination)??null));
    count(mirror,tag([site,a.destination,a.review]));
  }
  const pairs=new Set(),across=new Set(),sites=new Map();
  for(const g of r.regions)for(const v of list(g.references)){
    fields(v,'unit key type offset basis destination status');
    const site=locator(v),proof=tag([site,v.destination,v.status]);
    check(mirror.get(proof)>0&&owner.get(v.unit)===g.id&&key(v.key)&&statuses.includes(v.status));
    check(['appendix','chapter','printed-page','external','area','area-tag','crypt','heading'].includes(v.type));
    check((v.type==='external')===(v.status==='external'));
    check(v.status==='candidate'?eligible.has(v.destination):v.destination===null);
    mirror.set(proof,mirror.get(proof)-1);
    metrics[v.status]++;
    const identity=[site,v.type,v.key,v.destination,v.status],keyId=tag(identity);
    if(refs.has(keyId)){metrics.duplicateReferences++;continue;}
    const gaps=v.status==='candidate'?['connection-unverified']:[v.status];
    const item=row(v.unit,['reference',...identity],'reference',['classify'],gaps);
    refs.set(keyId,item);
    if(!sites.has(site))sites.set(site,[]);
    sites.get(site).push(item);
    if(v.basis==='layer'&&anchors.has(tag([v.unit,v.offset]))){
      metrics.layerCoincidences++;item.blockers.push('different-coordinate-systems');
    }
    if(v.status!=='candidate')continue;
    const to=owner.get(v.destination);
    pairs.add(tag([v.unit,v.destination]));
    if(v.unit===v.destination)metrics.selfReferences++;
    else if(g.id===to)metrics.withinGroup++;
    else{
      metrics.crossGroup++;
      const source=byGroup.get(g.id),target=byGroup.get(to);
      const pair=source.group+target.group;
      if(!across.has(pair)&&across.has(target.group+source.group))metrics.reciprocalGroupPairs++;
      across.add(pair);
      // Dual accounting of one reference never implies a reverse edge.
      source.outgoing.push(item.id);target.incoming.push(item.id);
      item.blockers.push('cross-group-review');
    }
  }
  check([...mirror.values()].every(n=>n===0));
  for(const k of statuses)check(metrics[k]===c.links[k]);
  for(const matches of sites.values())if(matches.length>1){
    metrics.referenceConflicts++;
    for(const m of matches)m.blockers.push('ambiguous-locator');
  }
  metrics.references=refs.size;
  metrics.groupPairs=across.size;
  metrics.unitPairs=pairs.size;
  metrics.duplicateEndpoints=metrics.selfReferences+metrics.withinGroup+metrics.crossGroup-pairs.size;
  const groups=[...byGroup.values()];
  for(const g of groups){
    g.outgoing.sort();g.incoming.sort();g.rows.sort((a,b)=>a.id.localeCompare(b.id));
    metrics.outgoing+=g.outgoing.length;metrics.incoming+=g.incoming.length;
    metrics.reviewRows+=g.rows.length;
    metrics.heldRows+=g.rows.filter(r=>r.authority==='withheld'&&r.blockers.length).length;
  }
  check(metrics.reviewRows===metrics.heldRows&&metrics.reviewRows===refs.size+markers.size+inspected.size);
  const checksums=new Map(groups.map(g=>[g.group,tag(g)]));
  function reconcile(batches){
    const seen=new Set(),outgoing=[],incoming=[];
    let repeated=0;
    for(const b of list(batches)){
      check(checksums.get(b.group)===tag(b));
      if(seen.has(b.group)){repeated++;continue;}
      seen.add(b.group);
      outgoing.push(...b.outgoing);incoming.push(...b.incoming);
    }
    check(seen.size===checksums.size&&outgoing.length===metrics.crossGroup&&distinct(outgoing));
    check(same(outgoing.sort(),incoming.sort()));
    return Object.freeze({groups:seen.size,repeated,crossChecks:outgoing.length});
  }
  reconcile(groups);
  return freeze({counts:metrics,groups,reconcile});
}
function register(files,expected){
  try{return build(files,expected);}
  catch{throw Error('Review evidence rejected.');}
}
module.exports={register,fingerprint};
