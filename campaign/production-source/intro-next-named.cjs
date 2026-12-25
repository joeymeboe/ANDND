'use strict';
// Private single-leader rehearsal of the map owner's named comparisons.
// A named passage can advance the existing staged story only. It never
// supplies tactical authority, duration, a 3D clearance or a transit price.
const {Area:A,AreaStore:V,AreaPlay:P}=require('../game-runtime.cjs');
const {bind,hash}=require('../room-access31.cjs');
const {pins}=require('./intro-next.cjs');
const {fields,check,plain,digest}=require('../rules-expansion/record.cjs');
const declarations=Object.freeze({...pins,
  landmarks:'3dadc10b51796aacb3bd008f8ee33c926446a3c53a7efe01129c33c85f837058',
  controls:'3105ff0689e7e4a3eb5e3f1ca372b2f0c68d560e290f3250106f77756aeddf16',
  records:'541d88d46f3b4998bb9044f8a0a5378e4c2db697e7c02dd861bfb468a16e6cce'});
const tag=x=>digest(A.canonical(x));
const same=(x,y)=>check(tag(x)===tag(y));
function named(files){
  fields(files,['area','geometry','landmarks','records']);
  for(const [name,raw] of Object.entries(files))check(typeof raw==='string'&&digest(raw)===declarations[name]);
  const area=A.read(files.area),g=JSON.parse(files.geometry),a=JSON.parse(files.area);
  const records=JSON.parse(files.records),landmarks=JSON.parse(files.landmarks);
  check(g.authority==='private-review-only'&&records.authority==='authoring-only'&&!records.permissions.length);
  const thresholds=['exterior','landing'].map(kind=>{
    const {route,from,to,via,mark}=g.plan.connections.find(r=>r.kind===kind);
    const r=a.routes.find(d=>d.id===route);
    return {route,kind,endpoints:[r.from,r.to],from,to,...(via?{via}:{}),mark};
  });
  check(hash(thresholds)===declarations.controls);
  const register={use:'named-review',geometry:hash(g.plan),document:hash(a),offset:landmarks.crop.offset,thresholds};
  const survey=bind(g.plan,a,register);
  const places=new Map(Object.entries(records.places).filter(([,x])=>x.staged).map(([id,p])=>[p.staged,id]));
  const approved=new Map();
  for(const [name,row] of Object.entries(records.links)){
    if(!row.control)continue;
    const route=row.control.route;
    const ref=area.routes.find(r=>r.id===route);
    check(!approved.has(route)&&ref?.back&&row.basis==='inferred'&&!records.held.includes(name));
    same([places.get(ref.from),places.get(ref.to)].sort(),[row.a,row.b].sort());
    approved.set(route,{route,name,from:ref.from,to:ref.to});
  }
  check(approved.size===area.routes.length&&places.size===16&&records.quest.entry===places.get(area.entry));
  const basis=tag([declarations,survey.revision,area.digest]);
  function position(play){
    // Derive the pose from the replayed route sequence. No saved coordinate
    // can be used to teleport or to restore a held tactical position.
    const who=play.actor,other=who==='hero'?'ally':'hero';
    check(!play.grouped&&play.writer==='app'&&!play.ending&&!play.trip&&!play.lostAlly&&play.at[other]===area.entry);
    V.inspect({area,play,board:null,draft:''},true);
    let place=area.entry,at=null,revision=0;
    for(const [index,row] of play.history.entries()){
      const {verb,id}=row.action;
      if(verb==='switch'){check(!index&&who==='ally');continue}
      check(['take','check','confirm','cancel','go'].includes(verb));
      if(verb!=='go')continue;
      const edge=approved.get(id);
      check(edge&&[edge.from,edge.to].includes(place));
      const side=survey.scene.places.get(place).links.find(l=>l.route===id);
      place=side.to;at=side.landing;revision++;
      same(row.audience,[who]);
    }
    check(place===play.at[who]);
    return {actor:who,revision,place,at};
  }
  const allowed=play=>new Set(P.options(area,play).filter(x=>x.verb==='go').map(x=>x.id));
  function preview(play,route){
    check(!play.pending&&approved.has(route));
    const before=position(play);
    const path=survey.approach(before,route,allowed(play));
    check(!path.segment.tactical&&path.segment.crossingFeet===null);
    return {route,basis,head:tag(play),path};
  }
  function checkpoint(play,sequence,pending=null){
    const state={basis,play,sequence,pending};
    return structuredClone({state,head:tag(state)});
  }
  function begin(play){
    check(!play.pending&&play.revision===(play.actor==='hero'?0:1));
    position(play);
    return checkpoint(play,0);
  }
  function restore(state,head){
    fields(state,['basis','play','sequence','pending']);
    check(Number.isSafeInteger(state.sequence)&&state.sequence>=0&&state.sequence<Number.MAX_SAFE_INTEGER);
    check(basis===state.basis&&tag(state)===head);
    if(state.pending!==null)same(state.pending,preview(state.play,state.pending.route));
    return position(state.play);
  }
  return Object.freeze({basis,begin,restore});
}
module.exports={named,declarations};
