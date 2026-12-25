'use strict';
// No campaign history, game commands, catalog writes or survey addresses in output.
const A=require('node:assert/strict');
const load=n=>require('../campaign/'+n+'.cjs');
const {compile,house}=load('mapmaking/v2/unified/index');
const {index,assemble}=load('continuous-space'),R=load('unified-route');
const {geo}=house(),space=index(geo),same=(a,b)=>String(a)===String(b);
const count={ordinary:0,openings:0,vertical:0,exterior:0,refused:0};
function verify(g){
  const w=index(g);
  A.deepEqual(w.issues,[]);
  for(const {at,landing,token,costFeet} of g.edges){
    const opts={from:at,to:landing,allow:e=>e.token===token};
    const step=R.steps(w,opts).find(s=>same(s.at,landing)&&s.edge?.token===token);
    A(step&&step.cost===costFeet&&step.geometry.distance>0);
    const {points}=step.geometry;
    A.deepEqual(points[0],w.origin(at).map((n,i)=>i===2?n:n+.5));
    A.deepEqual(points.at(-1),w.origin(landing).map((n,i)=>i===2?n:n+.5));
    const back=step.edge?.reverse?w.edge(step.edge.reverse):null;
    if(back)A.deepEqual(back.geometry.points,[...points].reverse());
    if(token){
      count[step.edge.vertical?'vertical':'openings']++;
      A(!R.steps(w,{...opts,allow:()=>false}).some(s=>s.edge?.token===token));
      count.refused++;
    }else count.ordinary++;
    const path=R.query(w,opts).path;
    const dest=w.cell(landing).neighbors.find(n=>!same(n,at));
    if(!dest)continue;
    const longer=R.query(w,{...opts,to:dest}).path;
    if(longer.length>1&&same(longer[0].at,landing))A.deepEqual(longer[0],path[0]);
  }
}
verify(geo);
for(const token of Object.keys(geo.endpoints)){
  const edge=space.edge(token);
  if(!edge.traversable){
    A(edge.status==='named'&&(!edge.at||!edge.landing));
    A(!geo.edges.some(e=>e.token===token));
    count.exterior++;
  }
}
A.equal(count.exterior,2);
const source={version:1,feet:5,entry:['a',0,0],floors:[
  {id:'a',layer:7,height:0,rows:['.'.repeat(70)],marks:{post:[0,69]}},
  {id:'b',layer:2,height:1,rows:['...'],marks:{post:[0,0]}}],
  stairs:[['a',0,69],['b',0,0]].map(at=>({id:'rise',at,direction:'both',feet:15}))};
const make=src=>{const r=compile(src);A(r.ok,JSON.stringify(r.report.errors));return r.geo};
const line=make(source),split=structuredClone(source);
split.floors[0].regions=[{id:'division',rect:[0,30,0,50]}];
const other=make(split);
verify(other);
const from=line.entry,to=[2,0,0],route=g=>R.query(index(g),{from,to});
const planned=route(line).path;
A.equal(planned.length,72);
// A duplicate advance cannot turn a valid suffix into extra movement.
const repeated=[planned[0],...planned];
const interrupted=R.commit(index(line),{from,path:repeated,apply:()=>{}});
A.equal(interrupted.reason,'invalidated');
A.equal(interrupted.prefix.length,1);
A.deepEqual(route(line).path,route(other).path);
A.deepEqual(line.edges,other.edges);
A.equal(R.query(index(line),{from,to,known:p=>!same(p,to)}).reason,'unknown');
A.equal(R.query(index(line),{from,to,allow:()=>false}).path.length,0);
const gap=structuredClone(line);
gap.places['floor:a'].cells[0].neighbors=[[7,0,67]];
A.throws(()=>assemble(gap),/invalid-neighbor/);
const stair=structuredClone(line);
stair.endpoints['rise:forward'].landing=[2,0,1];
A.throws(()=>assemble(stair),/displaced-landing/);

// A disposable party at either end of a known route. Never execute a
// previous movement command to prepare the other side.
const X=load('dm-house-sources43').sources(),T=load('dm-house-crossings43'),W=T.bind(X,geo);
const K=load('game-runtime').Characters.house43.creator,E=load('dm-house-events43');
const elf=c=>K.adjust({...K.defaults(c),origin:'Elf'});
const partyBuild=K.party(elf('ranger'),elf('paladin')),lookup=load('mapmaking/v2/release/catalog').lookup();
const room=name=>Object.keys(X.rules.rooms).find(id=>X.rules.rooms[id].name===name);
const visited=['Portico','Foyer','Main hall','Upper hall','Third-floor landing'].map(room);
const links=visited.slice(1).map((id,i)=>space.edges(visited[i]).find(e=>e.destination===id));
const start=space.edges(visited[0]).find(e=>!e.landing).at,end=links.at(-1).landing;
function view(position,known=links.flatMap(e=>[e.token,e.reverse])){
  const s=E.start(X,{seed:22,partyBuild,play:'1'.repeat(32)});
  const place=space.cell(position).place;
  const cells=visited.flatMap(id=>geo.places[id].cells.filter(c=>!c.solid).map(c=>c.at));
  s.grouped=s.following=true;
  for(const k of T.actors)Object.assign(s.members[k],{place,known,cells,visited,seen:visited,
    position:k===s.actor?position:space.cell(position).neighbors[0]});
  const exits=W.at(place).filter(token=>W.plan(s,token)).map((token,i)=>({token,id:String(i)}));
  const stamp={actor:s.actor,play:s.play,head:'disposable',revision:0};
  const o={...stamp,edition:geo.edition,place,position,cells,known,visited,exits,floor:geo.places[place].floor,
    trail:{visits:Object.fromEntries(visited.map(v=>[v,true]))},paused:false,pending:false,combat:false,concluded:false};
  const dm={head:()=>stamp.head,observe:()=>o},registered=lookup(place).registered;
  const visible={loops:registered.outline.loops,walls:[],partitions:registered.outline.internal};
  const floor=load('connected-floors').project({dm,state:{play:s},stamp,registered,visible,lookup});
  A(floor?.world);
  for(const t of floor.waypoints??[]){
    A(t.path.length&&floor.passages.some(p=>p.id===t.via));
    A(!('next' in t||'crossing' in t));
    const offset=t.deck?floor.levels.find(l=>l.key===t.deck).offset:[0,0,0];
    A.deepEqual(t.path.at(-1),[t.cell[0]+offset[0],t.cell[1]+offset[1],offset[2]]);
  }
  return {floor,base:cells.find(p=>p[0]===position[0])};
}
const point=(v,p)=>space.offset(v.base,p);
function samples(a,b){
  const v=view(a),f=v.floor;
  const t=f.waypoints.find(w=>same(w.path.at(-1),point(v,b)));
  A(t.deck&&f.joins.length>=2);
  const path=[point(v,a),...t.path];
  let flights=0;
  for(let i=1;i<path.length;i++)if(path[i][2]!==path[i-1][2]){
    const [lower,upper]=[path[i-1],path[i]].sort((a,b)=>a[2]-b[2]);
    const center=([x,y,z])=>[x+.5,y+.5,z];
    A(f.joins.some(j=>same(j.from,center(lower))&&same(j.to,center(upper))));
    flights++;
  }
  A.equal(flights,2);
  A.deepEqual(t.path.slice(0,f.passages.find(p=>p.id===t.via).path.length),f.passages.find(p=>p.id===t.via).path);
  return path.map(p=>p.map((x,i)=>x+f.world[i]));
}
A.deepEqual(samples(start,end),samples(end,start).reverse());
const limited=view(start,[]).floor;
A(!limited.waypoints?.some(t=>t.deck));
A(limited.effects?.length===1&&limited.passages?.length===1);
A(limited.passages[0].follower);
const local={cell:at=>index(line).cell(at),edges:()=>[]};
A.equal(R.query(local,{from,to:planned[0].at}).path[0].geometry.distance,1);
console.log(JSON.stringify({maps:2,...count,steps:72,flights:2,reverse:true}));
