'use strict';
// In-memory only. Join the published geometry to a synthetic final exchange.
// Never write a transcript, selector, image, location, identifier or save.
const {isDeepStrictEqual:eq}=require('node:util');
const G=require('../campaign/room-geometry43.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const B=require('../campaign/dm-house-battle43.cjs');
const {Characters:C,DMLink:L}=require('../campaign/game-runtime.cjs');
const release=require('../campaign/mapmaking/v2/release/catalog.cjs');
const runtime=require('../campaign/mapmaking/v2/runtime/index.cjs');
const {camera,render}=require('../campaign/mapmaking/v2/runtime/camera.cjs');
const {zeroTier}=require('../campaign/reply-limits.cjs');
const magic=require('../campaign/magic-session.cjs');
const map=require('../campaign/magic-map.cjs');
const {witness,placement}=require('../campaign/magic-map-battle.cjs');
const check=(v,msg)=>{if(!v)throw Error(msg)};
const copy=structuredClone;
function run(){
  const x=require('../campaign/dm-house-sources43.cjs').sources(),geo=G.load(G.full);
  const world=require('../campaign/dm-house-crossings43.cjs').bind(x,geo);
  const incidents=require('../campaign/dm-house-incidents43.cjs').bind(x,world);
  const lookup=release.lookup();
  const groups=Object.entries(G.proximity().records).filter(([,r])=>r.marks.some(m=>m.role==='printed-X'));
  const valid=groups.filter(([,r])=>!r.hold&&r.places.length===1&&lookup(r.places[0]));
  check(valid.length===1,'Reconcile release intersection');
  const [[id,p]]=valid,place=p.places[0],entry=lookup(place),{registered,scene}=entry;
  const origins=p.marks.filter(m=>m.role==='printed-X').map(m=>m.at);
  const sample=at=>registered.samples.find(v=>eq(v.at,at)&&!v.solid);
  const base=sample(p.trigger);
  const candidates=origins.filter(at=>base.neighbors.some(v=>eq(v,at))&&sample(at)?.neighbors.some(v=>eq(v,base.at)));
  // Verify the pre-observation is possible on measured geometry without
  // crossing the trigger. This does not assert an unlocked campaign route.
  const from=new Set(Object.values(geo.endpoints).filter(e=>e.destination===place&&e.status==='measured')
    .map(e=>sample(e.landing)).filter(t=>t&&t!==base));
  for(const t of from)for(const q of t.neighbors){
    const next=sample(q);
    if(next&&next!==base)from.add(next);
  }
  const to=candidates.find(at=>from.has(sample(at))),index=origins.findIndex(a=>eq(a,to));
  check(index>=0,'No pre-observed adjacent mark');
  const K=C.house43.creator,d=K.defaults('wizard');
  Object.assign(d.picks,{'class-book':['mage-armor','identify','shield','detect-magic','magic-missile','feather-fall'],
    'class-prepared':['mage-armor','shield','detect-magic','magic-missile']});
  const partyBuild=K.party(K.adjust(d),{...K.defaults('cleric'),name:'Iris'});
  const s=E.start(x,{play:'8'.repeat(32),seed:71,partyBuild});
  const actor=s.actor,m=s.members[actor];
  m.place=place;m.position=to;m.light={kind:'torch',until:600};
  world.notice(s,actor,E.canSee(s,actor));
  world.advance(s,{at:base.at},E.canSee);
  check(m.cells.some(v=>eq(v,to))&&m.cells.some(v=>eq(v,base.at)),'Observation missing');
  // A single already wounded opponent at the end of a local fight.
  const f=s.fight={id,place,slot:id,party:[actor],lead:actor,present:[],origins,
    hp:origins.map((_,i)=>Number(i===index))};
  B.create(s,f,x.profiles.profiles[id]);
  f.index=f.order.indexOf(actor);
  const offered=[];
  incidents.options(s,(op,key,label,verb)=>offered.push({op,key,label,verb}));
  const choice=offered.find(c=>c.key.action==='missile'&&c.key.key===index&&!c.key.slot);
  check(choice,'Native offer unavailable');
  const before=copy(s);before.pending=choice;
  const rows=[];
  incidents.perform(s,choice,rows);s.revision++;
  check(!s.fight&&s.cleared[id]&&rows.some(r=>r.cause==='attack'),'Native resolution missing');
  const revision=s.revision,head=E.tag([revision,rows]),play=s.play,stamp={play,actor,revision,head};
  const state={revision:'fixture',play:s};
  const observation={edition:geo.edition,play,actor,head,place,floor:geo.places[place].floor,
    facing:m.facing,position:m.position,cells:m.cells,visited:m.visited,known:m.known,exits:[],
    trail:{visits:{[place]:'Fixture'},exits:{}},pending:false,paused:false,combat:false,concluded:false};
  // Substitute only the journal/session boundary. No player controls.
  const actions=[],dm={revision:state.revision,rules:'fixture',head:()=>head,resolve:()=>rows,
    observe:()=>observation,view:()=>({head,actor,actions}),scene:()=>({...observation,actions,
      at:{[actor]:place},positions:{[actor]:m.position}}),walkGraph:()=>({cells:geo.places[place].cells})};
  const v={actor,stamp:L.digest([play,revision,head]),revision,encounter:false,pending:false,paused:false,
    outcome:null,actions,frame:null};
  v.magic=magic.project(v,s,before,rows);
  check(v.magic?.events[0]?.phase==='hit','Hit was not public');
  const initial=runtime.project({...entry,state,dm,stamp,session:v,canSee:E.canSee,walk:true});
  check(initial&&!initial.portals.length&&!initial.walk.routes.length,'No visible slice');
  const projection=placement(v,state,before,dm,initial);
  check(projection!==initial&&projection.anchors.length===initial.anchors.length+1&&
    eq(projection.anchors.at(-1),[...sample(to).point,0])&&
    projection.walk===initial.walk&&projection.portals===initial.portals,'Visual anchor not approved');
  check(placement({...v,encounter:true},state,before,dm,initial)===initial,'Active projection');
  const different={...initial,visible:{...initial.visible,loops:[]}};
  check(placement(v,state,before,dm,different)===different,'Changed slice');
  const width=320,orientation=camera(projection,scene,width);orientation.turns=0;
  const controls=require('../campaign/room-build/controls/index.cjs');
  const reader=require('../campaign/room-orbit-furnished.cjs').create(
    controls.create((visible,width)=>render(visible,width,orientation)),{oriented:true});
  const frame=reader.frame({...projection,orientation,stamp,width,current:()=>stamp,session:v,house:{actor,head,frame:null}},true,zeroTier);
  check(frame?.orbit,'No orbit frame');
  frame.walk=projection.walk;v.frame=frame;
  const saved=JSON.stringify([state,before,rows,v]);
  const result=witness(v,state,before,dm);
  check(result.length===1,'Witness rejected');
  const packet=map.attach(v,{magic:1,orbit:1,floor:1,magicMap:1},zeroTier,result);
  const legs=map.read(packet)?.items[0]?.legs;
  check(legs?.length===3&&legs.every(([i,j])=>i===frame.actors[0]&&j===projection.anchors.length-1),
    'Incomplete or misdirected darts');
  check(JSON.stringify([state,before,rows,v])===saved,'Mutated input');
  let denied=0;
  function refuse(what,change){
    const args=copy({v,state,before,rows});
    change(args);
    const out=witness(args.v,args.state,args.before,{...dm,resolve:()=>args.rows});
    check(!out.length,what);denied++;
  }
  refuse('active',x=>x.v.encounter=true);
  refuse('no previous sight',x=>x.before.members[actor].cells=[base.at]);
  refuse('no current sight',x=>x.state.play.members[actor].cells=[base.at]);
  refuse('opaque',x=>x.before.world.smoke=[place]);
  refuse('changed location',x=>x.state.play.members[actor].place='other');
  refuse('other viewer',x=>x.v.actor='ally');
  refuse('pursuit',x=>x.before.npc['active.'+id]={});
  refuse('absent point',x=>x.v.frame.orbit.points.at(-1)[2]++);
  refuse('stale',x=>x.v.stamp='a'.repeat(64));
  refuse('wrong foe',x=>x.rows.find(r=>r.cause==='attack').data.target=-1);
  refuse('unseen',x=>x.rows.find(r=>r.cause==='attack').audience=[]);
  refuse('ambiguous',x=>x.rows.push(x.rows.find(r=>r.cause==='attack')));
  refuse('no resolution',x=>x.rows.splice(x.rows.findIndex(r=>r.cause==='resolved.'+id),1));
  refuse('board',x=>x.before.fight.board={});
  refuse('not paid',x=>x.state.play.sheets[actor].slots[0]++);
  return {groups:groups.length,eligible:valid.length,adjacent:candidates.length,
    confirmedHits:1,darts:legs.length,refusals:denied,newActions:actions.length};
}
try{console.log(JSON.stringify(run()))}catch(e){
  const line=String(e.stack).match(/overnight-magic-battle.cjs:(\d+)/)?.[1];
  console.error('Battle join unavailable',line,e.stack.includes('at check (')?e.message:'private input withheld');
  process.exitCode=1;
}
