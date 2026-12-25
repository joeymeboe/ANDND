'use strict';
// The private fixture supplies only an itinerary, never state edits. The
// reader owns every choice. No local screenshots or persistent saves.
const {isDeepStrictEqual:eq}=require('node:util');
const fs=require('node:fs'),path=require('node:path');
const G=require('../campaign/room-geometry43.cjs'),World=require('../campaign/room-house43.cjs');
const ok=v=>{if(!v)throw Error('Projection mismatch')};
const refusal=f=>{let denied=false;try{f()}catch{denied=true}ok(denied)};
const stamp=(d,s)=>({play:s.play.play,actor:s.play.actor,head:d.head(s),revision:s.play.revision});
function fixture(start){
  const DM=require('../campaign/dm-house43.cjs'),dm=DM.open(),world=World.bind(dm,G.full);
  const wrapper=World.open(dm);
  const survey=require('../campaign/room-fittings43.cjs').load();
  const protectedIds=[dm.revision,dm.rules,survey.revision,survey.full,
    ...survey.walls.map(v=>v.id),...Object.values(survey.lift).map(v=>v.source)];
  function filtered(out){
    const raw=JSON.stringify(out);
    for(const k of protectedIds)ok(!raw.includes(k));
    ok(!/"(?:walls|lift|heat|landing|permissions|endpoints|fixtures|destination|reverse|token)":/.test(raw));
  }
  const counts={choices:0,confirms:0,cancels:0,refusals:0,restores:0,views:0,combat:0,links:0,switches:0,crossings:0,frames:0};
  const pairs=[],layers=new Set(),approaches=[];
  const packets=new WeakMap(),layer=new WeakMap();
  let s=dm.start(start);
  const alternate=dm.start({...start,play:start.play==='b'.repeat(32)?'c'.repeat(32):'b'.repeat(32)});
  const alt=stamp(dm,alternate),empty=wrapper.present(alternate,alt);
  ok(empty.frame===null&&empty.chart.chart===null&&alt.head!==dm.head(s));
  ok(alt.actor===s.play.actor&&alt.revision===s.play.revision);
  refusal(()=>wrapper.present(s,alt));
  refusal(()=>wrapper.present(alternate,stamp(dm,s)));
  counts.refusals+=2;
  const meta=()=>dm.observe(s),current=()=>dm.scene(s);
  function packet(){
    if(packets.has(s))return packets.get(s);
    const o=meta(),auth=stamp(dm,s),v=dm.view(s);
    const p=world.present(s,auth);
    if(o.combat||o.concluded){
      ok(p===null);if(o.combat)counts.combat++;
    }else{
      ok(p&&p.revision===auth.revision&&p.trail.visits.length);
      const allNames=new Set([...Object.values(o.trail.visits),'Current location']);
      ok(p.trail.visits.every(n=>allNames.has(n)));
      if(!o.position||!o.cells.some(q=>eq(q,o.position)))ok(!p.chart);
      if(p.chart){
        layers.add(o.position[0]);layer.set(p,o.position[0]);
        const available=p.chart.floors.flatMap(f=>f.links.filter(l=>!l.passive));
        ok(p.chart.floors.reduce((n,f)=>n+f.cells.length,0)===o.cells.length);
        ok(p.chart.active.name===v.name);
        if(o.pending||o.paused)ok(!available.length);
        for(const l of available){
          const e=o.exits.find(e=>e.id===l.id);
          ok(e&&o.known.includes(e.token)&&o.trail.exits[e.token]===l.label);
          ok(v.actions.filter(a=>a.id===l.id&&a.label===l.label).length===1);
          ok(eq(world.passage(s,auth,{id:l.id,revision:p.revision}),{id:l.id,head:auth.head}));
          counts.links++;
        }
      }
      const raw=JSON.stringify(p);
      for(const key of [o.edition,o.floor,o.head,o.play,...o.known])if(key)ok(!raw.includes(key));
    }
    filtered(p);counts.views++;packets.set(s,p);return p;
  }
  function choose(a,advance){
    ok(a);
    const old=stamp(dm,s),cmd={id:a.id,head:old.head,...(advance?{advance}:{})};
    const before=s;
    s=dm.choose(s,cmd);counts.choices++;
    if(a.op==='cancel')counts.cancels++;
    if(a.op==='confirm')counts.confirms++;
    if(a.op==='switch')counts.switches++;
    ok(s.play.revision===before.play.revision+1);
    if(s.play.crossings!==before.play.crossings){
      ok(s.play.crossings===before.play.crossings+1&&a.op==='confirm');counts.crossings++;
    }
    refusal(()=>world.present(s,old));refusal(()=>dm.choose(s,cmd));counts.refusals+=2;
    return packet();
  }
  function frame(width=320){
    const r=wrapper.present(s,{width});
    ok(eq(r.chart,packet())&&r.actor===meta().actor&&r.head===dm.head(s));
    filtered(r.frame);
    if(r.frame){
      counts.frames++;
      for(const e of r.frame.portals){
        ok(meta().exits.some(q=>q.id===e.choice&&meta().trail.exits[q.token]===e.label));
        ok(r.chart.chart.floors.some(f=>f.links.some(l=>l.id===e.choice)));
      }
    }
    return r;
  }
  function restore(){
    const fresh=DM.open(),raw=JSON.parse(JSON.stringify(s)),head=dm.head(s),copy=fresh.restore(raw,head);
    const rebuilt=World.bind(fresh,G.full).present(copy,stamp(fresh,copy));
    ok(eq(fresh.view(copy),dm.view(s))&&eq(rebuilt,packet())&&eq(fresh.observe(copy),meta()));
    // A previous run's map or room must not persist in another run's Trail.
    ok(eq(wrapper.present(alternate,alt),empty));
    refusal(()=>fresh.restore(raw,'0'.repeat(64)));counts.refusals++;
    counts.restores++;return rebuilt;
  }
  function validate(){
    const auth=stamp(dm,s),other=auth.actor==='hero'?'ally':'hero';
    for(const mutation of [{head:'stale'},{actor:other},{play:alt.play},{revision:auth.revision+1}]){
      refusal(()=>world.present(s,{...auth,...mutation}));counts.refusals++;
    }
    refusal(()=>world.present(structuredClone(s),auth));counts.refusals++;
    ok(!world.passage(s,auth,{id:'stale',revision:auth.revision}));
    ok(!world.passage(s,auth,{id:current().actions[0]?.id,revision:auth.revision+1}));
  }
  function independent(fn){
    const first=s,head=dm.head(first);
    fn();
    s=dm.restore(JSON.parse(JSON.stringify(first)),head);
    ok(eq(packet(),packets.get(first)));
  }
  function distribution(){
    // Disclose counts only. Group before sorting so local floor numbers
    // from different characters never get treated as a shared identifier.
    const ends=new Map();
    for(const pair of pairs)for(const p of [pair.out,pair.back]){
      const k=layer.get(p);
      ok(layers.has(k));ends.set(k,(ends.get(k)??0)+1);
    }
    ok(ends.size===layers.size&&layers.size===6);
    return [...ends.values()].sort((a,b)=>a-b);
  }
  return {dm,current,meta,packet,restore,choose,validate,counts,layers,pairs,frame,approaches,independent,distribution,get s(){return s}};
}
async function main(){
  const file=path.resolve(__dirname,'../private/campaigns/production-maps/house43/journeys.cjs');
  const stat=fs.lstatSync(file);
  ok(stat.isFile()&&stat.nlink===1&&fs.realpathSync(file)===file&&!(stat.mode&0o077)&&stat.uid===process.getuid());
  ok(G.hash(fs.readFileSync(file))==='76db45cd0dfcbdf06edc3aced53c9e932c66f71e8191809e8dc1070122502f7e');
  const script=require(file);
  const t=script.run(fixture);
  console.log('PASS committed views',t.dm.revision,t.counts,'layers',t.layers.size,'pairs',t.pairs.length,'ends per layer',t.distribution());
  if(process.argv.includes('--touch')||process.argv.includes('--phone')){
    ok(t.approaches.length);
    console.log('PASS authorized room approaches',await require('./house-room-live43.cjs').run(t.approaches));
  }
  if(process.argv.includes('--charts')||process.argv.includes('--phone')){
    ok(t.pairs.length);
    console.log('PASS restored phones',await require('./house-map-private43.cjs').run(t.pairs,{doorPairs:1}));
  }
}
if(require.main===module)main().catch(e=>{
  const lines=e.stack?.split('\n').slice(1).map(l=>l.match(/(reader-map43|room-house43|journeys|dm-house43|private43)\.cjs:(\d+)/)).filter(Boolean).map(x=>x[1]+' '+x[2]);
  console.error('HOLD committed view',e.code==='MODULE_NOT_FOUND'?'missing module':e.message?.match(/^Phone map check held at [a-z -]+$/)?.[0]??'',lines);
  process.exitCode=1;
});
module.exports={fixture};
