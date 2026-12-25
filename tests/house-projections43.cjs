// Reconcile location and direction coverage against the permission reader,
// then verify every link's display semantics separately from travel grants.
// A test observation contains only the current threshold and the disclosed
// outcome. No case can write a decision, modify availability or admit travel.
'use strict';
const G=require('../campaign/room-geometry43.cjs'),W=require('../campaign/room-house43.cjs');
const fs=require('node:fs'),path=require('node:path');
const {isDeepStrictEqual:eq}=require('node:util');
const ok=x=>{if(!x)throw Error('Projection comparison failed')};
function joinJourneys(g,inv){
  // Compare the accepted H.2 replay evidence. Never load a play or emit
  // room names, path identities, personal histories or native floor IDs.
  const pin='38dc142d5108c0667292cedd84a236c1008afccab70f2ebf1c84e3ce8c0c08d4';
  const file=path.resolve(__dirname,'../private/campaigns/production-source/house/travel-'+pin.slice(0,16)+'.json');
  const stat=fs.lstatSync(file);
  ok(stat.isFile()&&stat.nlink===1&&stat.uid===process.getuid()&&!(stat.mode&0o077)&&fs.realpathSync(file)===file);
  const data=fs.readFileSync(file);
  ok(G.hash(data)===pin);
  const report=JSON.parse(data),dm=require('../campaign/dm-house43.cjs').open();
  ok(dm.revision==='f1b2e063d1f0f27b68fe76d0aebfae0f8793d8b1f014d5af64c01ca4d4f71253');
  ok(dm.rules==='141d6bcd602f2065d84a705aba3cb9ae6f57bc143cbae5389d323422897bf958');
  ok(dm.revision===report.reader&&report.inventory===g.edition&&report.geometry===G.full&&!report.missing.length);
  const heads=new Set(),visited=new Set(),steps=new Set(),prior=new Set();
  for(const row of Object.values(report.cases)){
    ok(!heads.has(row.head)&&row.path.length&&row.commands>=row.count);
    heads.add(row.head);
    for(const t of row.path){
      ok(Object.hasOwn(g.endpoints,t));
      const e=g.endpoints[t];
      steps.add(t);visited.add(e.origin);visited.add(e.destination);
      if(inv.routes[e.route].control)prior.add(t);
    }
  }
  for(const [id,p] of Object.entries(inv.places))ok(visited.has(id)===p.traversable);
  for(const [t,e] of Object.entries(g.endpoints))ok(steps.has(t)&&steps.has(e.reverse));
  ok(heads.size===11&&prior.size===32);
  console.log('PASS same-reader travel evidence',dm.revision,
    {visits:heads.size,places:visited.size,directions:steps.size,staged:prior.size,missing:report.missing.length});
}
function coverage(g){
  const x=require('../campaign/dm-house-sources43.cjs').sources(),inv=x.inventory;
  const reader=require('../campaign/dm-house-crossings43.cjs').bind(x,g);
  const keys=o=>Object.keys(o).sort();
  ok(eq(keys(inv.places),keys(g.places))&&eq(keys(inv.endpoints),keys(g.endpoints)));
  ok(eq(keys(inv.routes),keys(x.rules.gates)));
  const ids=new Set(),floors=new Set();
  const r={interiors:0,thresholds:0,excluded:0,gates:0,ends:0,solo:0,paired:0,unresolved:0};
  for(const [id,p] of Object.entries(inv.places)){
    const room=g.places[id],at=reader.at(id);
    if(!p.traversable){
      ok(room.status==='excluded'&&!at.length&&!room.cells.length);
      r.excluded++;continue;
    }
    if(id===inv.entry){
      ok(room.status==='named'&&!room.cells.length&&at.length===1);r.thresholds++;
    }else{
      ok(room.status==='measured'&&!room.hold&&room.cells.some(c=>!c.solid)&&at.length);
      floors.add(room.layer);r.interiors++;
    }
    for(const token of at){
      const e=reader.side(token);
      ok(!ids.has(token)&&e===g.endpoints[token]&&e.origin===id);
      ids.add(token);r.ends++;
      if(e.status==='held'||(!e.at&&id!==inv.entry)||(!e.landing&&e.destination!==inv.entry))r.unresolved++;
      if(!e.landing){ok(e.status==='named'&&!G.arrival(e));continue}
      ok(eq(G.arrival(e),[e.landing])&&!G.arrival(e,{occupied:[e.landing]}));r.solo++;
      if(G.arrival(e,{grouped:true}))r.paired++;
      else ok(e.pair==='unavailable'&&e.pairHold);
    }
  }
  for(const [route,{ends}] of Object.entries(inv.routes)){
    ok(ends.length===2&&ends[0]!==ends[1]&&ends.every((t,i)=>ids.has(t)&&
      reader.side(t).route===route&&reader.side(t).reverse===ends[1-i]));
    r.gates++;
  }
  ok(floors.size===6&&r.interiors===65&&r.thresholds===1&&r.excluded===1&&r.gates===72);
  ok(r.ends===144&&r.solo===143&&r.paired===117&&!r.unresolved);
  console.log('PASS geometry and permission inventory',r);
  joinJourneys(g,inv);
}
function run(){
  const g=G.load(G.full),directions=G.directions(G.full);
  coverage(g);
  const reader={head:s=>s.head,observe:s=>s};
  const display=W.bind(reader,G.full),seen=new Set();
  const counts={directions:0,witnessed:0,missing:0,offers:0,prior:0,refused:0};
  const project=s=>display.present(s,{play:s.play,actor:s.actor,head:s.head,revision:s.revision});
  const actions=p=>p.chart?.floors.flatMap(f=>f.links.filter(l=>!l.passive))??[];
  for(const [token,e] of Object.entries(g.endpoints)){
    const src=g.places[e.origin],dst=g.places[e.destination];
    counts.directions++;
    const s={edition:g.edition,play:'disposable',actor:'hero',head:'retained',revision:1,place:e.origin,
      floor:src.floor,position:e.at,facing:null,visited:[e.origin],known:[token],cells:e.at?[e.at]:[],
      pending:false,paused:false,combat:false,concluded:false,
      exits:[{token,id:'offered',path:e.at?[e.at]:[]}],
      trail:{visits:{[e.origin]:'Current room',[e.destination]:'Unobserved'},exits:{[token]:'Passage'}}};
    const p=project(s);
    ok(!JSON.stringify(p).includes('Unobserved'));
    for(const key of [token,e.reverse,e.origin,e.destination,g.edition,s.head])ok(!JSON.stringify(p).includes(key));
    if(e.at){
      seen.add(e.at[0]);
      ok(p.chart.floors.length===1&&p.chart.floors[0].cells.length===1);
      const [link]=actions(p);ok(link.id==='offered'&&!('to' in link)&&link.kind===(directions[token]??'door'));
      counts.witnessed++;
      ok(!actions(project({...s,exits:[]})).length);
      ok(!actions(project({...s,known:[]})).length);
      ok(!actions(project({...s,exits:[{...s.exits[0],path:[e.at,e.at]}]})).length);
      counts.refused+=3;
      // Test every registered approach vector without granting its unseen
      // origin in any other case. Removing the disclosed route makes the
      // entry unavailable, even if both the marker and actor are still seen.
      const center=src.cells.find(c=>eq(c.at,e.at));
      for(const from of center.neighbors){
        const u={...s,position:from,cells:[from,e.at],exits:[{token,id:'offered',path:[from,e.at]}]};
        ok(actions(project(u)).length===1);
        ok(!actions(project({...u,cells:[from]})).length&&!actions(project({...u,exits:[{token,id:'offered'}]})).length);
        counts.offers++;counts.refused+=2;
      }
    }else{ok(!p.chart&&p.trail);counts.missing++}
    if(e.at&&e.landing){
      const next={...s,place:e.destination,floor:dst.floor,position:e.landing,
        visited:[e.origin,e.destination],known:[token,e.reverse],cells:[e.at,e.landing],exits:[],
        trail:{visits:{[e.origin]:'Before',[e.destination]:'Now'},exits:{}}};
      const view=project(next);
      ok(!actions(view).length);
      const passive=view.chart.floors.flatMap(f=>f.links);
      if(directions[token]){ok(passive.length===1&&passive[0].passive&&passive[0].to===view.chart.floor);counts.prior++}
      else ok(!passive.length);
    }
  }
  ok(seen.size===6&&counts.directions===144&&counts.witnessed===143&&counts.missing===1);
  console.log('PASS directional projections only',counts);
  // Both sides of each temporary partition can be personally observed.
  // Even then, the partition is never a registered navigational exit.
  const survey=require('../campaign/room-fittings43.cjs').load();
  let omitted=0,refused=0;
  for(const w of survey.walls){
    for(const [place,position,other,there] of [[w.a,w.at,w.b,w.landing],[w.b,w.landing,w.a,w.at]]){
      const s={edition:g.edition,play:'disposable',actor:'hero',head:'retained',revision:2,place,
        floor:g.places[place].floor,position,facing:null,visited:[other,place],known:[],cells:[there,position],
        pending:false,paused:false,combat:false,concluded:false,exits:[],
        trail:{visits:{[place]:'Now',[other]:'Prior'},exits:{[w.id]:'Temporary'}}};
      const packet=project(s);
      ok(packet.chart?.floors.length===1&&packet.chart.floors[0].cells.length===2);
      ok(!packet.chart.floors[0].links.length&&!packet.trail.exits.length);
      ok(!JSON.stringify(packet).includes(w.id));omitted++;
      for(const mutation of [{known:[w.id]},{exits:[{token:w.id,id:'temporary',path:[position]}]}]){
        let denied=false;
        try{project({...s,...mutation})}catch(e){denied=e.message==='Observation unavailable'}
        ok(denied);refused++;
      }
    }
  }
  ok(omitted===62&&refused===124);
  console.log('PASS temporary geometry exclusions',{omitted,refused});
}
try{run()}catch(e){
  console.error('HOLD display check',e.stack.split('\n').filter(line=>line.includes('projections43.cjs:')).map(x=>x.match(/cjs:(\d+)/)[1]));
  process.exitCode=1;
}
