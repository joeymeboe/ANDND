'use strict';
// Read-only preparation seam. The host supplies the trusted intake fingerprint.
// Handles identify review records within this exact source and staging revision.
// No occupancy, timing, disclosure, or reader authorization is inferred here.
const {createHash}=require('node:crypto');
const {Area:A}=require('../game-runtime.cjs');
const {locations}=require('../dm-map-access.cjs');
const digest=x=>createHash('sha256').update(A.canonical(x)).digest('hex');
const check=ok=>{if(!ok)throw Error('Review mismatch');};
// The registration envelope can contain fractional image coordinates.
// Bind the entire envelope without rounding it to a game-grid integer.
const intake=x=>createHash('sha256').update(JSON.stringify(x,(_key,v)=>{
  if(typeof v==='number')check(Number.isFinite(v));
  if(v!==null&&typeof v==='object'&&!Array.isArray(v)){
    return Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]]));
  }
  return v;
})).digest('hex');
const sorted=rows=>rows.sort((a,b)=>a.handle.localeCompare(b.handle,'en'));
const unique=xs=>check(Array.isArray(xs)&&xs.length===new Set(xs).size);
function index(rows){
  unique(rows.map(r=>r.id));
  return new Map(rows.map(r=>[r.id,r]));
}
function compile(input,landmarks,expected){
  A.keys(input,'source staged manifest review');
  check(expected===intake([input,landmarks]));
  const tally=locations(input,landmarks);
  check(tally.keyed+tally.byName===16&&tally.measuredRooms===0);
  const {review,manifest}=input;
  const area=A.read(input.staged);
  const places=index(review.places),marks=index(landmarks.bindings),models=index(manifest.places);
  const cases=index(review.cases),events=index(review.events),facts=index(area.facts);
  const speakers=index(area.people),items=index(area.items);
  const scope=digest(['placements-v1',review.revision,manifest.digest,manifest.revision]);
  const token=(kind,...fields)=>digest([scope,kind,...fields]);
  const room=place=>token('room',place);
  const handle=(kind,place,name)=>token('record',kind,place,name);
  const anchors=[],rows=[],lookup=new Map(),claimed=new Set();
  const authority='review-only';
  const keyed=(kind,place,name)=>A.canonical([kind,place,name]);
  function owner(kind,place,name){
    const k=keyed(kind,place,name);
    check(lookup.has(k));
    return lookup.get(k);
  }
  for(const p of places.values()){
    const model=models.get(p.id),mark=marks.get(p.id);
    check(model&&mark&&p.anchor===p.id&&mark.floor===p.floor&&model.level===mark.stagingLevel);
    check(mark.roomMetric===false&&mark.sourceKey===p.mapKey);
    anchors.push({handle:room(p.id),mapping:p.mapKey===null?'name':'key',
      provenance:token('source-anchor',p.source,p.floor,p.mapKey),registration:intake(mark),
      staging:digest(model),authority});
    for(const kind of ['roles','objects','secrets','events','cases','people','items','encounters']){
      unique(p[kind]);
      for(const id of p[kind]){
        check(typeof id==='string'&&id.length>0&&id.trim()===id);
        // A single owning room per typed source key. A shared spelling across
        // kinds is insufficient evidence to combine records.
        const identity=keyed(kind,null,id);
        check(!claimed.has(identity));
        claimed.add(identity);
        const h=handle(kind,p.id,id);
        lookup.set(keyed(kind,p.id,id),h);
        rows.push({handle:h,kind,owner:room(p.id),proof:token('source',p.source,kind,id),
          gates:[],related:[],uncertain:[],facts:[],routes:[],speaker:null,initialHolder:null,
          threshold:null,mode:null,disposition:'unresolved',authority});
      }
    }
  }
  const byHandle=new Map(rows.map(r=>[r.handle,r]));
  check(rows.length===byHandle.size);
  const row=(kind,p,id)=>byHandle.get(owner(kind,p,id));
  const fact=f=>token('fact',f);
  const local=(p,name)=>p.events.map(id=>events.get(id)).filter(e=>e.id===name||e.fact===name);
  for(const p of places.values()){
    for(const id of p.items){
      const r=row('items',p.id,id);
      check(items.get(id)?.at===p.id);
      r.initialHolder=r.owner;
      r.disposition='reader-source';
    }
    for(const id of p.people){
      check(speakers.get(id)?.at===p.id);
      row('people',p.id,id).disposition='reader-source';
    }
    for(const id of p.encounters){
      check(area.encounter?.at===p.id&&area.encounter.map.encounter.template===id);
      row('encounters',p.id,id).disposition='staged-template';
    }
    for(const id of p.events){
      const event=events.get(id),r=row('events',p.id,id);
      check(event&&(event.at??speakers.get(event.person)?.at)===p.id);
      r.mode=token('trigger',event.on);
      r.proof=token('event',event);
      r.disposition='reader-source';
      if(event.person)r.speaker=owner('people',p.id,event.person);
      if(event.fact){
        check(facts.has(event.fact));
        r.facts=[fact(event.fact)];
      }
      unique(event.needs??[]);
      r.gates=(event.needs??[]).map(f=>{check(facts.has(f));return fact(f);});
      if(event.on==='check'){
        check(Number.isInteger(event.dc)&&typeof event.skill==='string');
        r.threshold=token('threshold',event.skill,event.dc);
      }
    }
    for(const id of p.cases){
      const condition=cases.get(id),r=row('cases',p.id,id);
      check(condition&&condition.place===p.id&&condition.all.length&&condition.fact);
      unique(condition.all);
      r.mode=token('procedure',condition.kind);
      r.proof=token('case',condition);
      r.gates=condition.all.map(g=>{
        check(typeof g==='string'&&g.length>0);
        return token('condition',r.handle,g);
      });
      r.threshold=condition.check?token('test',condition.check):null;
      r.facts=[fact(condition.fact)];
      r.disposition='external-conditions';
      if(events.has(id)){
        const ev=events.get(id),e=row('events',p.id,id);
        check(ev.at===p.id&&ev.fact===condition.fact);
        check((ev.on==='check')===Boolean(condition.check));
        if(condition.check)check(ev.dc===condition.check.dc&&ev.skill===condition.check.skill);
        e.related.push(r.handle);
        r.related.push(e.handle);
      }
    }
    // Only a unique local output fact links a secret to a candidate
    // procedure. No fact or route becomes available as a result.
    for(const id of p.secrets){
      const r=row('secrets',p.id,id);
      const producers=p.cases.filter(k=>cases.get(k).fact===id);
      const readers=p.events.filter(k=>events.get(k).fact===id);
      const refs=[...producers.map(k=>owner('cases',p.id,k)),...readers.map(k=>owner('events',p.id,k))];
      if(producers.length===1&&readers.length<=1&&(!readers.length||readers[0]===producers[0])){
        r.related=refs;
        r.disposition='conditional-candidate';
        r.facts=[fact(id)];
        r.gates=row('cases',p.id,producers[0]).gates.slice();
      }else{
        r.uncertain=refs;
      }
      for(const route of review.routes.filter(x=>x.needs.includes(id))){
        check(facts.has(id));
        r.routes.push(token('route',route.id));
      }
    }
    for(const kind of ['roles','objects']){
      for(const id of p[kind]){
        const r=row(kind,p.id,id);
        r.uncertain=local(p,id).map(e=>owner('events',p.id,e.id));
        if(r.uncertain.length)r.disposition='spelling-only';
      }
    }
  }
  for(const r of rows){
    unique(r.gates);unique(r.related);unique(r.uncertain);
    check([...r.related,...r.uncertain].every(h=>byHandle.get(h)?.owner===r.owner&&h!==r.handle));
    if(r.speaker)check(byHandle.get(r.speaker)?.owner===r.owner);
  }
  const catalog=A.freeze({scope,authority,version:1,basis:expected,anchors:sorted(anchors),rows:sorted(rows),
    restrictions:token('limits',review.unsupported,review.deferred)});
  const seal=digest(catalog);
  // Test only the presence of the recorded prerequisites. An unmodelled
  // requirement never passes by vacuous truth. This does not resolve a roll.
  function examine(frame){
    A.keys(frame,'scope handle owner supplied');
    const r=byHandle.get(frame.handle);
    check(r&&frame.scope===scope&&frame.owner===r.owner);
    unique(frame.supplied);
    check(frame.supplied.every(x=>r.gates.includes(x)));
    return Object.freeze({complete:r.gates.length>0&&frame.supplied.length===r.gates.length,
      activation:false});
  }
  function verify(candidate){
    check(digest(candidate)===seal);
    return catalog;
  }
  return Object.freeze({catalog,owner,examine,verify});
}
module.exports={compile};
