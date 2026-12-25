// R1 host adapter, one reviewed leg. The terrain is a private view of the
// current scene. Never persist it as an ordinary area or spend movement
// here. Radiance.step owns the existing path, stride and entry receipts.
'use strict';
const {check,sync,subject}=require('../spell-rulings/host.cjs');
const {inTime}=require('../spell-engine/conditions.cjs');
const {key}=require('./geometry.cjs');
const {location}=require('./relocation.cjs');
const S=require('./surfaces.cjs');
const storm=require('../spell-levels/4/storm-sphere.cjs');
const radiance=require('../spell-levels/4/sickening-radiance.cjs');

function step(s,e,draw,sceneFor){
  sync(s,e);
  const k=e.actor,u=subject(s,k),place=u.place,site=location(s,place);
  check(e.reviewed===true&&e.turn===s.turnNo&&Number.isSafeInteger(e.turn)&&
    (u.width??1)===1&&!s.review&&!s.pending&&!s.pendingFall&&!s.pendingContacts&&
    !s.focusSave&&!s.travelPending&&!s.interrupt&&!s.spellPath&&!s.turn.prompt);
  const to=S.point(e.to);
  check(e.kind==='forced'||e.kind==='walk'&&s.turn.active===k&&radiance.traits(s,k).exhaustion<2);
  // Avoid borrowing an old mask on a later suppressed, ended or remote
  // step. Other simultaneous contacts need their own scheduling decision.
  const areas=s.areas??{};
  for(const area of Object.values(areas))if(S.here(area,place)){
    check(area.source?.spell!==storm.id&&area.spell!==storm.id);
    check(!area.onEntry||!S.has(area.cells,to)||S.has(area.cells,u.position));
  }
  const local=S.active(s,place);
  check(local.every(r=>r.spell===radiance.id)&&local.length<=1);
  if(e.instance!==undefined)check(local.some(r=>r.instance===e.instance));
  check(!Object.values(s.wards??{}).some(r=>r.place===place&&!r.suppressed&&inTime(s,r)));
  const storms=s.effects.filter(r=>r.spell===storm.id&&r.place===place&&!r.suppressed&&inTime(s,r));
  check(storms.length<=1);
  let mask;
  if(storms.length){
    const [src]=storms;
    check(src.concentration===true&&Number.isSafeInteger(src.instance)&&src.instance>0&&
      (src.lastEnd??-1)<e.turn&&typeof sceneFor==='function');
    const scene=sceneFor(s,k);
    const cells=new Set(scene.cells.map(key)),who=scene.entities.filter(x=>x.id===k);
    check(who.length===1&&who[0].kind==='creature'&&S.same(who[0].position,u.position)&&
      cells.size===site.cells.length&&cells.size===scene.cells.length&&site.cells.every(p=>cells.has(key(p))));
    mask=storm.terrain(s,scene,src.instance);
    check(mask&&mask.place===place&&mask.source.caster===src.caster);
  }
  const name=mask?'storm-stride-'+mask.source.instance:null;
  if(mask)check(!Object.hasOwn(areas,name));
  const projected={...s,areas:mask?{...areas,[name]:mask}:areas};
  const result=radiance.step(projected,e,draw,sceneFor);
  if(mask)delete result.world.areas[name];
  if(s.areas===undefined&&!Object.keys(result.world.areas).length)delete result.world.areas;
  return result;
}
module.exports={step};
