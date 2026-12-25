'use strict';
// One host-authorized measured leg. Project difficult ground only during
// this movement. The live concentration source owns all entry receipts.
const {check,sync,subject}=require('../spell-rulings/host.cjs');
const S=require('../spell-world/surfaces.cjs');
const Z=require('../spell-world/zones.cjs');
const {area}=require('../spell-world/movement.cjs');
const {ledger}=require('../spell-levels/shared/bonus.cjs');
const Links=require('./links.cjs');
const difficult=new Set(['evards-black-tentacles','insect-plague','maelstrom','spike-growth','web']);
const entries=new Map([
  ['create-bonfire',()=>require('../spell-build/pilot/world.cjs')],
  ['moonbeam',()=>require('../spell-levels/2/moonbeam.cjs')],
  ['web',()=>require('../spell-levels/2/web.cjs')],
  ['spike-growth',()=>require('../spell-levels/2/spike-growth.cjs')],
  ['whirlwind',()=>require('../spell-levels/7/whirlwind.cjs')],
  ['cloud-of-daggers',()=>require('../spell-levels/2/cloud-of-daggers.cjs')],
  ['evards-black-tentacles',()=>require('../spell-levels/4/evards-black-tentacles.cjs')],
  ['wall-of-fire',()=>require('../spell-levels/4/wall-of-fire.cjs')],
  ['cloudkill',()=>require('../spell-levels/5/cloudkill.cjs')],
  ['insect-plague',()=>require('../spell-levels/5/insect-plague.cjs')]
]);
const terrain='temporary-spell-ground';
function step(s,e,draw,sceneFor){
  sync(s,e);
  const u=subject(s,e.actor),place=u.place,to=S.point(e.to);
  check(!s.focusSave&&!s.review&&e.turn>=0&&!Object.hasOwn(s.areas??{},terrain));
  const local=S.active(s,place).filter(r=>r.surface.cells&&S.has(r.surface.cells,to));
  const entering=local.filter(r=>entries.has(r.spell)&&(r.spell==='spike-growth'||
    !S.has(r.surface.cells,u.position)&&(r.spell==='web'?s.turn.active===e.actor:
      r.surface.entered[e.actor]!==e.turn)));
  // A trajectory with a competing contact cannot choose the order itself.
  check(entering.length<=1&&!local.some(r=>['sickening-radiance','storm-sphere'].includes(r.spell)));
  const due=entering[0];
  if(due)check((e.instance===undefined||due.instance===e.instance)&&
    (['spike-growth','web'].includes(due.spell)?e.turn>=(due.surface.entered[e.actor]??-1):
      e.turn>(due.surface.entered[e.actor]??-1))&&
    e.turn>(due.surface.end?.[e.actor]??-1)&&e.turn>=(due.surface.start?.[e.actor]??-1));
  const hard=local.some(r=>difficult.has(r.spell)||r.spell==='nathairs-mischief'&&r.surface.roll===4);
  const input=hard?{...s,areas:{...s.areas,[terrain]:{...area([to],{difficult:true}),place}}}:s;
  const {world,events}=Z.step(input,e,draw);
  if(hard)delete world.areas[terrain];
  if(due&&S.same(world.units[e.actor].position,to)){
    check(!events.length&&!world.pendingContacts);
    const link=S.active(world,place).find(x=>x.spell===due.spell&&x.instance===due.instance&&x.caster===due.caster);
    check(link);
    link.surface.entered[e.actor]=e.turn;
    const scene=sceneFor?.(world,e.actor);
    if(scene)check(scene.revision===world.revision&&scene.id===place);
    const {rolls,die}=ledger(draw);
    const event=entries.get(link.spell)().onEnter(world,link,e.actor,die,scene);
    events.push({...event,rolls});
  }
  return {world:Links.reconcile(s,world),events};
}
module.exports={step};
