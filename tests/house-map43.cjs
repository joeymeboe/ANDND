// Isolated crossing exercise. Movement and notice use the dungeon reducer.
// The observation envelope here is a test double until the host is available.
'use strict';
const {isDeepStrictEqual:eq}=require('node:util');
const G=require('../campaign/room-geometry43.cjs'),W=require('../campaign/room-house43.cjs');
const gates=require('../campaign/dm-house-crossings43.cjs');
const ok=x=>{if(!x)throw Error('Map projection failed')};
const digest=x=>G.hash(JSON.stringify(x)),dup=structuredClone;
function refuse(fn){let threw=false;try{fn()}catch(e){threw=e.message==='Observation unavailable'}ok(threw)}
function run(){
  const map=G.load(G.full),reader=require('../campaign/dm-house-sources43.cjs').sources();
  const c=gates.bind(reader,map),stairs=G.directions(G.full),pairs=[],layers=new Set();
  const see=()=>true,none=()=>false,actors=['hero','ally'];
  const active=(s,token)=>({place:c.side(token).origin,position:c.side(token).at,facing:null,
    visited:[],seen:[],cells:[],known:[],status:'alive',steps:0,prepared:[],discoveries:[]});
  const sequence=Object.keys(stairs).filter(t=>stairs[t]==='up');
  function initial(token,actor){
    const members={};
    for(const k of actors)members[k]=active(null,k===actor?token:sequence.find(t=>[c.side(t).at[0],c.side(t).landing[0]].every(z=>z!==c.side(token).at[0]&&z!==c.side(token).landing[0])));
    const s={id:digest([token,actor]).slice(0,32),actor,members,doors:{},enabled:[],cleared:{},crossings:0,revision:1,grouped:false};
    for(const k of actors)c.notice(s,k,true);
    return s;
  }
  const stamp=s=>({play:s.id,actor:s.actor,head:digest(s),revision:s.revision});
  const dm={head:digest,observe(s){
    const m=s.members[s.actor],p=map.places[m.place],exits=[],names={},labels={};
    for(const token of m.known)if(c.plan(s,token)){
      exits.push({token,id:digest([digest(s),token])});labels[token]='Passage '+exits.length;
    }
    for(const [n,id] of m.seen.entries())names[id]='Visit '+(n+1);
    return {...stamp(s),edition:map.edition,place:m.place,floor:p.floor,position:m.position,
      facing:m.facing,visited:m.visited,cells:m.cells,known:m.known,exits,
      combat:!!s.fight,pending:!!s.pending,concluded:!!s.ending,paused:!!s.paused,
      trail:{visits:names,exits:labels}};
  },view(s){
    const o=this.observe(s);
    return {...stamp(s),name:s.actor==='hero'?'Robin':'Lark',
      actions:o.exits.map(e=>({id:e.id,label:o.trail.exits[e.token],verb:'go'}))};
  }};
  const w=W.bind(dm,G.full),show=s=>w.present(s,stamp(s));
  const links=p=>p.chart.floors.find(f=>f.id===p.chart.floor).links;
  const choice=(s,token)=>dm.observe(s).exits.find(e=>e.token===token)?.id;
  let refusals=0,crossings=0,hidden=0,comparisons=0;
  for(const token of sequence)for(const actor of actors){
    const s=initial(token,actor),other=gates.other(actor),e=c.side(token),first=dup(s);
    const out=show(s),outId=choice(s,token),original=stamp(s);
    ok(eq(s,first)&&out.chart.active.facing===null&&out.chart.floors.length===1);
    ok(links(out).some(x=>x.id===outId&&x.kind==='up'&&!Object.hasOwn(x,'to')));
    ok(eq(w.passage(s,original,{id:outId,revision:original.revision}),{head:original.head,id:outId}));
    ok(!w.passage(s,original,{id:outId,revision:0})&&!w.passage(s,original,{id:'retired',revision:1}));
    ok(![token,e.reverse,e.origin,e.destination,original.play,original.head,map.edition].some(q=>JSON.stringify(out).includes(q)));
    for(const changed of [{play:'other'},{head:'stale'},{actor:other},{revision:-1}]){
      refuse(()=>w.present(s,{...original,...changed}));refusals++;
    }
    for(const change of [
      o=>o.edition='wrong',o=>o.floor=null,o=>o.known=['expired'],o=>o.position=e.landing,
      o=>o.cells=[e.landing],o=>o.cells.push(o.cells[0]),o=>o.exits[0].id='wrong',
      o=>o.trail.exits[token]='Wrong label',o=>o.facing=[2,0],o=>o.visited=[]]){
      const bad=W.bind({...dm,observe(state){const o=dup(dm.observe(state));change(o);return o},view:dm.view.bind(dm)},G.full);
      refuse(()=>bad.present(s,original));refusals++;
    }
    const paused=show({...s,paused:true}),pending=show({...s,pending:true});
    for(const p of [paused,pending])ok(!links(p).length&&!p.trail.exits.length);
    ok(!show({...s,fight:true})&&!show({...s,ending:true}));
    const dark=dup(s);
    dark.members[actor].cells=[];dark.members[actor].seen=[];
    ok(show(dark).chart===null&&show(dark).trail.visits.length===1);hidden++;
    const dim=dup(s);dim.members[actor].position=null;
    ok(show(dim).chart===null);hidden++;
    const alt=dup(s);alt.actor=other;
    const alone=show(alt);ok(alone.chart.active.name!==out.chart.active.name);
    // A changed head invalidates choice IDs. Remove only those before
    // comparing the projection against a different unseen partner history.
    function stable(p){for(const q of links(p))q.id='offered';p.chart.revision=p.revision=0;return p}
    const changed=dup(s);changed.members[other].known=[];changed.members[other].seen=[];
    ok(eq(stable(show(s)),stable(show(changed))));comparisons++;
    for(const [facing,angle] of [[[-1,0],0],[[0,-1],90],[[1,0],180],[[0,1],270]]){
      const turned=dup(s);turned.members[actor].facing=facing;
      ok(show(turned).chart.active.facing===angle);
    }
    ok(eq(s,first));layers.add(e.at[0]);layers.add(e.landing[0]);
    c.move(s,token,see);s.revision++;crossings++;
    refuse(()=>w.present(s,original));refusals++;
    const back=show(s),backId=choice(s,e.reverse);
    ok(back.chart.floors.length===2&&links(back).some(x=>x.id===backId&&x.kind==='down'&&x.to));
    ok(back.chart.floors.filter(f=>f.id!==back.chart.floor).every(f=>f.links.every(l=>l.passive)));
    ok(!w.passage(s,stamp(s),{id:outId,revision:s.revision}));
    const restored=W.bind(dm,G.full).present(JSON.parse(JSON.stringify(s)),stamp(s));
    ok(eq(restored,back));
    pairs.push({out,back,restored,outId,backId});
    const fresh=dup(s);fresh.actor=other;
    ok(eq(stable(show(fresh)),stable(alone)));comparisons++;
    c.move(s,e.reverse,see);s.revision++;crossings++;
    ok(s.crossings===2&&eq(s.members[actor].position,e.at)&&show(s).chart.floors.length===2);
    const blind=dup(first);c.move(blind,token,none);
    ok(show(blind).chart===null);hidden++;
  }
  ok(layers.size===6&&pairs.length===10&&crossings===20);
  console.log('PASS projected crossings',crossings,'actors',actors.length,'layers',layers.size,
    'restores',pairs.length,'mask comparisons',comparisons,'Trail fallbacks',hidden,'refusals',refusals);
  return pairs;
}
if(require.main===module)Promise.resolve().then(async()=>{
  const pairs=run();
  if(process.argv.includes('--phone'))console.log('PASS offline phone sizes',await require('./house-map-private43.cjs').run(pairs));
}).catch(e=>{
  console.error('HALT projection',e.message?.match(/^Phone map check held at [a-z -]+$/)?.[0]??'',e.stack?.split('\n').filter(s=>/(house43|map43|private43).cjs:\d+/.test(s)).map(s=>s.match(/cjs:(\d+)/)[1]));
  process.exitCode=1;
});
module.exports={run};
