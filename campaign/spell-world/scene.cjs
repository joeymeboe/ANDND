// Scene-owned geometry, independent of turn costs, grants and save format.
// Host supplies an actor's own reviewed IDs and cells. Never merge observers.
'use strict';
const W=require('./targets.cjs');
const roster=require('./roster.cjs');
const {absent,present,localSenses}=require('../spell-rulings/knowledge.cjs');
const check=ok=>{if(!ok)throw Error('Spell scene unavailable.')};
const key=p=>[p.q,p.r,p.z??0].join(',');
function adapt(s,geometry,actor){
  const {mode,id,feet,observers,objects=[],map,cells,rays}=geometry;
  check(mode===s.context&&['board','field','room','dialogue','travel','rest'].includes(mode));
  roster.ready(s);
  const view=observers[actor];
  check(Array.isArray(view?.ids)&&Array.isArray(view?.cells)&&present(s,actor)&&!s.units[actor].hidden);
  const place=s.units[actor].place;
  if(s.banishmentTransit?.[actor])check(place===id);
  const here=k=>present(s,k)&&(s.units[k].place===place||
    place===undefined&&s.units[k].place===id&&!s.banishmentTransit?.[k]);
  const carriedHere=u=>!absent(s,u.owner)&&[u.heldBy,u.carriedBy,u.wornBy].every(k=>k==null||here(k));
  const props=objects.filter(o=>(o.place===undefined||o.place===place)&&carriedHere(o)&&
    !absent(s,o.id)&&(!s.units[o.id]||here(o.id)));
  const entities=Object.entries(s.units).filter(([k,u])=>here(k)&&(u.kind!=='object'||carriedHere(u))).map(([id,u])=>({
    id,position:u.position,team:roster.team(s,id)??(u.kind==='object'?'neutral':Object.hasOwn(s.casters,id)?'ally':'enemy'),
    kind:u.kind??'creature',
    invisible:u.invisible,outlined:u.outlined,dead:u.dead,willing:u.willing,
    ...(u.kind==='object'?{flammable:u.flammable,carriedBy:u.carriedBy,wornBy:u.wornBy,burning:u.burning,destroyed:u.destroyed}:{})
  })).concat(props.map(u=>({...u,kind:'object'})));
  // Flock's remote witness packet is handled separately. A sight swap
  // cannot grant the familiar's sight to the caster's original body.
  const {remote,blinded,hearingOnly}=localSenses(s,actor);
  const seen=remote?view.cells.filter(p=>key(p)===key(s.units[actor].position)):view.cells;
  const knownCells=new Set(seen.map(key));
  const ids=entities.filter(u=>(!remote||u.id===actor)&&view.ids.includes(u.id)&&!s.units[u.id]?.hidden&&
    knownCells.has(key(u.position))).map(u=>u.id);
  const frame={id,revision:s.revision,feet,entities,observers:{[actor]:{ids,cells:seen}}};
  const result=mode==='board'?W.board(map,frame):W.field({...frame,cells,rays});
  // Blindness alone does not erase a known location or change physical
  // cover. A reviewed local exception is observer- and subject-specific.
  // It cannot make an unknown target known or use a remote body's senses.
  const ray=result.ray,projected=new Map(entities.map(u=>[u.id,u.position]));
  result.ray=(from,to,subject)=>{
    if(subject!=null&&!projected.has(subject))return {clear:false,visible:false,cover:Infinity};
    const line=ray(from,to,subject);
    if(!line?.visible||!blinded)return line;
    if(!remote&&!hearingOnly&&subject&&result.known(actor,subject)&&
      key(from)===key(projected.get(actor))&&key(to)===key(projected.get(subject))&&
      geometry.localSight?.(actor,subject)===true)return line;
    return {...line,visible:false};
  };
  if(geometry.links)Object.assign(result,{links:geometry.links,impact:geometry.impact,bentCover:geometry.bentCover});
  if(s.shelters){
    const {permits}=require('../spell-levels/3/leomunds-tiny-hut.cjs');
    const ray=result.ray;
    result.ray=(from,to,subject)=>permits(s,place,from,to,'magic')?ray(from,to,subject):
      {visible:permits(s,place,from,to,'vision')&&ray(from,to,subject)?.visible===true,clear:false,cover:Infinity};
  }
  if(s.effects?.some(e=>['greater-invisibility','invisibility','sequester'].includes(e.spell))){
    // A prop can live only in scene geometry. Respect its current bearer
    // without adding it to the roster or modifying the host's knowledge.
    const units={...s.units,...Object.fromEntries(props.map(o=>[o.id,{...o,kind:'object'}]))};
    return require('../spell-levels/4/greater-invisibility.cjs').view(
      {...s,units},result,actor,geometry.perceives);
  }
  return result;
}
// Each candidate comes from the host's current, authorized choice list.
// Allocate action IDs after filtering so unseen actors never affect numbering.
function offers(scene,actor,spec,candidates,identify){
  const actions=[],bindings=new Map();
  for(const {targets,point,label,verb} of candidates){
    let binding;
    try{binding=W.bind(scene,actor,spec,targets,point)}catch{continue}
    const id=identify(actions.length);
    check(typeof id==='string'&&id&&!bindings.has(id)&&typeof label==='string'&&label&&typeof verb==='string'&&verb);
    bindings.set(id,binding);
    actions.push({id,label,verb});
  }
  return {actions,resolve:(id,fresh)=>{
    const b=bindings.get(id);
    check(b);
    return W.verify(b,fresh,actor,spec,b.targets,b.point);
  }};
}
module.exports={adapt,offers};
