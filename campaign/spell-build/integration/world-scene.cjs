'use strict';
// Host-side geometry checks. Never return the binding, geometry or which
// body obstructed a selection. Permissions, costs and effects still have to
// pass the ordinary decision reader with the same fresh scene.
const {check,subject,stamp,valid}=require('../../spell-rulings/host.cjs');
const {adapt}=require('../../spell-world/scene.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const {same,has,point}=require('../../spell-world/surfaces.cjs');
const {restricted,land}=require('../../spell-world/space.cjs');
const {traits,inTime}=require('../../spell-engine/conditions.cjs');
const terrain=require('./world-terrain.cjs');
const integer=Number.isSafeInteger;

function current(s,k,frame){
  const u=subject(s,k);
  check(frame?.revision===s.revision&&frame.id===u.place&&s.places?.[u.place]?.authorized===true&&
    frame.known(k,k)&&frame.entities.some(e=>e.id===k&&same(e.position,u.position))&&
    has(frame.cells,u.position));
  return u;
}
// The host supplies the actual surveyed sight line. Never invent a path
// across gaps or choose the first route around an obstruction.
function scene(s,k,g){
  check(stamp(s.sceneStamp)&&g.stamp===s.sceneStamp&&g.id===s.units[k]?.place&&
    (g.revision===undefined||g.revision===s.revision));
  const raw=adapt(s,g,k);
  current(s,k,raw);
  // Carry authoritative floor measurements through the same frame used
  // for the offer and confirmation. Do not infer ground from walkability.
  if(typeof g.isGround==='function')raw.isGround=p=>has(raw.cells,p)&&g.isGround(point(p))===true;
  if(!s.effects.some(r=>r.spell==='fog-cloud'&&r.surface?.place===g.id&&!r.suppressed&&inTime(s,r)))return raw;
  const ray=(from,to,id)=>{
    const base=raw.ray(from,to,id);
    if(!base?.visible)return base;
    // Unmeasured visibility is withheld. Fog does not create solid cover.
    const path=same(from,to)?[from]:g.trace?.(from,to);
    if(!Array.isArray(path)||!path.length||!same(path[0],from)||!same(path.at(-1),to))
      return {...base,visible:false};
    return terrain.sight(s,g.id,path,base);
  };
  const from=s.units[k].position;
  const known=(actor,id)=>{
    if(!raw.known(actor,id))return false;
    const body=raw.entities.find(e=>e.id===id);
    return id===k||!!body&&ray(from,body.position,id)?.visible===true;
  };
  return {...raw,known,ray};
}

function selection(s,k,frame,spec,targets,center){
  current(s,k,frame);
  const result=bind(frame,k,spec,targets,center);
  for(const id of targets){
    const u=subject(s,id);
    check(u.place===frame.id&&!u.dead&&!u.destroyed&&frame.entities.some(e=>e.id===id&&same(e.position,u.position)));
  }
  return result;
}
const needs=new Set(['scene-authority','observer','measured-range','measured-rays','touch','sight',
  'ordered-targets','objects','area','point','ground','path','landing','clock','field','willing']);
function sceneCapabilities(s,g,request){
  let reason='scene-authority';
  try{
    const {actor:k,id,stamp:mark,revision,needs:requested=[],spec,point:at,targets=[]}=request;
    // SpellDecision remeasures a long cast when its last interval elapses,
    // before it clears pending. No other pending selection can be offered.
    const pending=s.pending?.choice;
    const completing=s.pending?.remaining===0&&pending?.actor===k&&pending.id===id&&
      valid(pending.decision)&&pending.targets.length===targets.length&&pending.targets.every((t,i)=>t===targets[i]);
    check(valid(k)&&valid(id)&&integer(revision)&&revision===s.revision&&stamp(mark)&&mark===s.sceneStamp&&
      g.stamp===mark&&g.mode===s.context&&g.id===s.units[k]?.place&&s.turn.active===k&&
      Array.isArray(g.permitted?.[k])&&g.permitted[k].includes(id)&&
      (['board','room'].includes(g.mode)||g.actor===k)&&(g.mode!=='rest'||g.allowedDuringRest?.includes(id))&&
      ordinary(s)&&(!s.pending||completing)&&!s.travelPending&&!s.pendingFall&&!s.pendingContacts&&!s.spellPath&&
      !s.focusSave&&!s.review&&!s.interrupt&&!s.counterReview&&!s.turn.prompt&&traits(s,k).canAct);
    reason='observer';
    const frame=scene(s,k,g),u=current(s,k,frame);
    reason='unsupported-requirement';
    check(Array.isArray(requested)&&requested.every(n=>needs.has(n))&&Array.isArray(targets));
    const wanted=new Set(requested);
    if(spec||targets.length||(at&&!wanted.has('ground'))||requested.some(n=>['measured-range','measured-rays','sight','touch',
      'ordered-targets','objects','area','point','willing'].includes(n))){
      reason='selection';
      check(spec&&(!wanted.has('sight')||spec.sight!==false)&&(!wanted.has('area')||spec.area)&&
        (!wanted.has('point')||spec.kind==='point')&&(!wanted.has('ordered-targets')||targets.length)&&
        (!wanted.has('touch')||targets.length&&spec.range<=5)&&
        (!wanted.has('objects')||targets.some(t=>s.units[t]?.kind==='object'))&&
        (!wanted.has('willing')||targets.length&&targets.every(t=>s.units[t]?.willing===true)));
      selection(s,k,frame,spec,targets,at);
    }
    for(const n of wanted){
      reason=n;
      if(n==='field')check(s.context==='field'&&g.actor===k);
      if(n==='clock')check(integer(s.clock)&&s.clock>=0);
      if(n==='ground')check(frame.knownPoint(k,point(at))&&frame.isGround?.(at)===true);
      if(n==='landing'||n==='path'){
        const to=point(request.to);
        check(has(frame.cells,to)&&frame.knownPoint(k,to)&&traits(s,k).canMove);
        if(n==='landing')check(land(s,s.revision,g.id,[{id:k,position:to}]).arrived);
        else check(distance(u.position,to)===5&&graph(restricted(s,g.id)).edge(u.position,to)?.walk);
      }
    }
    return {ready:true,missing:[]};
  }catch{
    return {ready:false,missing:[reason]};
  }
}
module.exports={current,selection,scene,sceneCapabilities};
