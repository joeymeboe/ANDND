// Offline authoring check. Never emit a region, a key, a quote or a scene.
// The handoff must describe the same story in both packets. Staging can
// change area identity, revision and geometry only. No approval is inferred.
'use strict';
const {Area:A,AreaPlay:P,AreaStore:S,DMLink:L}=require('./game-runtime.cjs');
const {anchors,compile}=require('./room-layout.cjs');
const {register}=require('./room-register.cjs');
const {createHash}=require('node:crypto');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const eq=(a,b)=>A.valid(A.canonical(a)===A.canonical(b),'Inconsistent record');
const count=(a,attr='id')=>a.map(r=>r[attr]).sort();
const pos=([q,r])=>({q,r});
function align({source,staged,manifest,review}){
  const base=A.read(A.pack(JSON.parse(source))),a=A.read(staged);
  const {revision,...payload}=review;
  // Conversion fingerprints use Python's compact, ASCII, sorted JSON + LF.
  const wire=A.canonical(payload).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+'\n';
  A.valid(hash(wire)===revision&&hash(source)===review.areaHash&&review.format===1&&
    review.authority==='offline-review-only'&&base.area!==a.area);
  const story=({area,revision,digest,rooms,...data})=>data;
  eq(story(a),story(base));
  eq(anchors(a),manifest);
  eq(review.entry,a.entry);
  eq(count(review.places),count(a.places));eq(count(review.routes),count(a.routes));
  eq([...review.events].sort((l,r)=>l.id<r.id?-1:1),[...a.events].sort((l,r)=>l.id<r.id?-1:1));
  const byFloor=new Map();
  for(const p of review.places){
    const room=manifest.places.find(r=>r.id===p.id);
    eq(p.anchor,p.id);
    if(byFloor.has(p.floor))eq(room.floor,byFloor.get(p.floor));
    byFloor.set(p.floor,room.floor);
    const here=xs=>count(xs.filter(t=>t.at===p.id));
    eq(p.people.slice().sort(),here(a.people));
    eq(p.items.slice().sort(),here(a.items));
    eq(p.cases.slice().sort(),count(review.cases.filter(r=>r.place===p.id)));
    eq(p.events.slice().sort(),count(a.events.filter(e=>(e.at??a.people.find(n=>n.id===e.person)?.at)===p.id)));
    eq(p.encounters,a.encounter?.at===p.id?[a.encounter.map.encounter.template]:[]);
  }
  eq(review.places.flatMap(p=>p.cases).sort(),count(review.cases));
  for(const r of review.routes){
    const edge=a.routes.find(e=>e.id===r.id);
    eq([r.from,r.to,r.needs],[edge.from,edge.to,edge.needs??[]]);
    A.valid(edge.back&&r.binding);
  }
  return a;
}
function inspect(input){
  const a=align(input),{manifest}=input;
  const totals={locations:a.places.length,directions:0,denied:0,sharedReturns:0,repeatChecks:0,bindings:input.review.cases.length};
  // These are synthetic room-local entry conditions, not a legal playthrough.
  for(const r of manifest.routes)for(const [from,to] of [[r.source,r.destination],[r.destination,r.source]]){
    const s=P.create(a,{play:'isolated',seed:1,rng:2});
    const room=manifest.places.find(m=>m.id===from.place);
    s.at.hero=s.at.ally=from.place;
    s.positions={hero:pos(room.party[0]),ally:pos(room.party[1])};
    const needs=a.routes.find(e=>e.id===r.id).needs??[];
    const action={verb:'go',id:r.id};
    const link=state=>P.scene(a,state).links.find(o=>P.options(a,state)[o.id]?.id===r.id);
    for(const skip of needs){
      s.known.hero=needs.filter(k=>k!==skip);
      A.valid(!link(s)&&!P.view(a,s).actions.some(o=>o.id===r.id));
      let refused=false;
      try{P.step(a,s,P.request(a,s,action))}catch{refused=true}
      A.valid(refused);totals.denied++;
    }
    s.known.hero=needs.slice();
    const open=link(s);
    eq([open.from,open.via],[from.from,from.via]);
    A.keys(open,'id from via kind label');
    const party=P.step(a,s,P.request(a,s,{verb:'group'}));
    const cmd=P.request(a,party,action),cross=P.step(a,party,cmd);
    eq(P.step(a,cross,cmd),cross);totals.repeatChecks++;
    eq(cross.at,{hero:to.place,ally:to.place});
    eq(cross.positions.hero,pos(to.from));
    const scene=P.scene(a,cross);
    A.valid(scene.grid.neighbors(cross.positions.hero).some(p=>p.q===cross.positions.ally.q&&p.r===cross.positions.ally.r));
    eq(cross.known.ally,[]);
    const switched=P.step(a,cross,P.request(a,cross,{verb:'switch'}));
    A.valid(link(switched));
    const back=P.step(a,switched,P.request(a,switched,action));
    eq(back.at,s.at);eq(back.positions.ally,pos(from.from));
    eq(back.known.ally,[]);eq(back.known.hero,s.known.hero);
    if(needs.length)totals.sharedReturns++;
    totals.directions++;
  }
  return totals;
}
function regions(source,catalog){
  // Exact round trip of the pending, review-only register. A later promotion
  // needs its own approved package and its own audit.
  A.valid(source.regions.every(r=>r.authority==='review-only'));
  eq(register(source),catalog);
  A.valid(!catalog.summary.packages&&catalog.summary.pending===catalog.summary.figures);
  return {...catalog.summary,linksEnabled:0};
}
// Join independent registration, source review and staged data. A label is
// a provenance anchor only. No registration can authorize a rule or a scale.
function locations(input,marks){
  const area=align(input),{review,manifest}=input;
  eq(count(review.places),count(marks.bindings));
  A.valid(marks.verifiedEndpointIDs===2*area.routes.length);
  for(const p of marks.bindings){
    const rev=review.places.find(x=>x.id===p.id),room=manifest.places.find(x=>x.id===p.id);
    const geometry=area.rooms.find(x=>x.place===p.id);
    eq([p.sourceKey,p.floor,p.stagingLevel,p.stagingSeats,p.roomMetric],
       [rev.mapKey,rev.floor,room.level,room.party,false]);
    eq(p.stagingCells,geometry.rows.join('').split('.').length-1);
  }
  const keyed=marks.bindings.filter(x=>x.sourceKey!==null);
  eq(keyed.length,new Set(keyed.map(x=>x.sourceKey)).size);
  return {keyed:keyed.length,byName:review.places.length-keyed.length,measuredRooms:0};
}
// Replay isolated authoring fixtures over the actual model, independently
// comparing every choice, journal audience and result to its unstaged control.
// The on-disk authoring files are immutable inputs. No real play is resumed.
function rehearsal(input,slots,publicHashes){
  const model=align(input);
  const stats={stories:0,legacy:0,boards:0,receipts:0,reopens:0,views:0,privateExclusions:0};
  const rooms=new Set(),directions=new Set();
  const comparable=({area,digest,positions,history,...s})=>({...s,history:history.map(({body,...r})=>r)});
  for(const slot of slots){
    const original=S.inspect(slot,true),b=original.area,play=original.play;
    let a=model;
    if(A.read(A.pack(JSON.parse(input.source))).digest!==b.digest){
      // The old walkthrough predates the extra consequence rules. Retain
      // its own content identity. Reuse geometry only when location, route,
      // people and object records agree exactly. Never infer a save migration.
      for(const key of ['campaign','rules','entry','places','routes','people','items'])eq(b[key],model[key]);
      for(const key of ['events','facts'])for(const old of b[key])eq(old,model[key].find(o=>o.id===old.id));
      a=compile(b,structuredClone(model.rooms));
      eq(anchors(a).routes,input.manifest.routes);
      stats.legacy++;
    }
    const start={seed:play.seed,rng:play.rng,play:play.play};
    let scene=P.create(a,start),control=P.create(b,start);
    const result={...original,area:a};
    for(const h of play.history){
      const here=scene.at[scene.actor];
      rooms.add(here);
      eq(P.options(a,scene),P.options(b,control));
      eq(P.view(a,scene),P.view(b,control));
      const exposed=P.scene(a,scene).links;
      const legal=P.options(a,scene);
      eq(exposed.map(o=>o.id).sort(),legal.flatMap((x,n)=>x.verb==='go'?[n]:[]).sort());
      stats.views++;
      const req=P.request(a,scene,h.action,h.id);
      control=P.step(b,control,P.request(b,control,h.action,h.id),slot.board);
      scene=P.step(a,scene,req,slot.board);
      eq(comparable(scene),comparable(control));
      A.valid(P.step(a,scene,req,slot.board)===scene);
      if(h.action.verb==='go')directions.add(here+'>'+scene.at[h.actor]);
      if(scene.pending){
        S.inspect({...result,play:structuredClone(scene)},true);
        stats.reopens++;
      }
      stats.receipts++;
    }
    eq(control,play);
    const updated={...result,play:scene};
    S.inspect(structuredClone(updated),true);stats.reopens++;
    for(const mode of ['story','tactical']){
      let excluded=false;
      try{L.task(updated,'Head across the pier',publicHashes,mode)}catch{excluded=true}
      A.valid(excluded);stats.privateExclusions++;
    }
    stats.stories++;stats.boards+=slot.board.history.length;
  }
  eq([rooms.size,directions.size],[model.places.length,2*model.routes.length]);
  return {...stats,rooms:rooms.size,directions:directions.size};
}
module.exports={inspect,regions,locations,rehearsal};
