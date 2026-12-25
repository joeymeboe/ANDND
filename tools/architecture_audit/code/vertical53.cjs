'use strict';
// Exercise the same stamped controls and tile receipts as the local reader.
const A=require('node:assert/strict'),root=process.cwd(),{fixture}=require('./journey53.cjs');
const limits=require('../../../campaign/reply-limits.cjs').zeroTier;
const Room=require('../../../campaign/room-house43.cjs'),Travel=require('../../../game/room-travel.js');
const fs=require('node:fs'),path=require('node:path');
const dest=path.join(root,'private/architecture-audit/5.3/code');fs.mkdirSync(dest,{recursive:true});
const pair=process.argv.includes('--pair');
const f=fixture(undefined,pair?fs.readFileSync(path.join(dest,'tale.json'),'utf8'):true),{dm,scene,choose,resume}=f,w=Room.open(dm),summary={areas:new Set(),steps:0,receipts:0,checks:0};
const snapshot=()=>dm.view(f.state);
function save(label){
 const a=JSON.parse(f.raw).data;
 A.equal(a.local.snapshot.head,dm.head(f.state));A.equal(a.queue.length,a.local.revision+1);
 const file=path.join(dest,(pair?'pair-':'')+label+'.json');
 if(fs.existsSync(file)){
   if(fs.readFileSync(file,'utf8')!==f.raw)throw Error('Snapshot changed: '+label);
 }else fs.writeFileSync(file,f.raw,{mode:0o600,flag:'wx'});
 console.log(label,a.local.revision,scene().place,scene().actor);
}
function view(width=320){
 const v=snapshot(),h=w.present(f.state,{width,orbit:true},limits);
 const stamp=require('../../../campaign/decision-stamp.cjs')(require('../../../campaign/game-runtime.cjs').DMLink.digest([f.state.play.play,f.state.play.revision,v.head]));
 const session={...v,stamp,sheet:{hp:f.state.play.sheets[v.actor].hp,max:require('../../../campaign/game-runtime.cjs').Characters.profile(f.state.play.sheets[v.actor]).maxHp},encounter:!!f.state.play.fight,revision:f.state.play.revision,chart:h.chart};
 const frame=w.furnished(f.state,h,session,width,2);
 A(frame?.orbit,'Missing orbit '+scene().place);A.equal(frame.actors.length,Object.values(f.state.play.members).filter(m=>m.status==='alive'&&m.place===scene().place).length);
 summary.areas.add(scene().place);
 return {...session,frame};
}
function approach(find){
 const v=view(),c=scene().actions.find(find);A(c,'Missing offer at '+scene().place);
 const row=v.actions.find(a=>a.id===c.id);A(row.passageKey);
 const a=v.frame.approaches.find(a=>a.choice===c.id);
 if(!row.atSite){
  A(a,'No approach to '+row.label);A.throws(()=>dm.choose(f.state,{id:c.id,head:dm.head(f.state)}));
  let steps=Travel.read(v);
  A(steps);const goals=a.path.map(i=>steps.points[i]);
  for(const goal of goals){
   const next=steps.targets.get(goal.join());A.equal(next?.path.length,1);
   choose(x=>x.id===next.choice);summary.steps++;
   const current=snapshot(),step=w.stride(f.state,current);summary.receipts++;
   steps=Travel.read({...current,frame:{...step,orbit:{points:step.points}}});
   A.deepEqual(steps.here,goal);
  }
 }
 const arrival=snapshot().actions.find(a=>a.passageKey===row.passageKey);
 A(arrival?.atSite);choose(a=>a.id===arrival.id);summary.checks++;
}
const go=id=>approach(a=>a.op==='go'&&dm.linkAnchor(a.target)===id);
const subject=id=>approach(a=>a.op==='subject'&&a.target===id);

const resources=()=>f.state.play.sheets.hero.resources.psi;
function ward(){
 const a=scene().actions.find(a=>/Exaltation.*Sage.*6 temp HP.*1 psi/.test(a.label));A(a);
 const before=resources();choose(x=>x.id===a.id);
 A.equal(resources(),before-1);A(f.state.play.buffs.some(r=>r.spell==='exp-exaltation'&&r.hp===6));
}
if(!pair){
choose('follow');choose('go');resume();choose(a=>a.destination==='street');
const first=view(390);A.equal(first.frame.approaches.length>0,true);
save('e7');go('enter-e2');save('inside');ward();resume();
console.log('inside',scene().place,resources(),summary.steps);
approach(a=>a.destination==='village-1');
for(let n=1;n<=19;n++)go('leg-'+n);
save('camp');subject('fire');subject('tale');save('tale');subject('insult');save('fight');
}else{choose('switch');subject('insult');save('fight')}
const combat=require('../../../campaign/session-desktop40.cjs');
let used=false;
for(let n=0;n<32&&scene().combat;n++){
 const v=view(),actions=scene().actions;
 const projected=combat.combatProjection(f.state.play,scene(),v,dm.head(f.state));
 A(projected.units.some(u=>u.side==='enemy'&&u.point));
 if(!used&&actions.some(a=>/Exaltation.*Sage.*6 temp HP.*1 psi/.test(a.label))){save('combat-ward');ward();used=true;continue}
 const foe=f.state.play.fight.origins[0];
 const close=a=>a.target?.action==='move'&&Math.max(...a.target.key.map((n,i)=>Math.abs(n-foe[i])))===1;
 const move=pair&&!f.state.play.fight.used&&actions.find(close);
 const target=actions.find(a=>/Attack · Bandit|Jab · Bandit|Punch · Bandit/.test(a.label))||move||actions.find(a=>/End turn/.test(a.label));
 A(target,'Missing attack or end');choose(a=>a.id===target.id);
}
if(pair)A(Object.values(f.state.play.members).every(m=>m.status==='alive'));save('won');if(!pair)A(used);A(f.state.play.cleared['enc-insult']);console.log('won',resources(),summary.steps);resume();
for(let n=19;n>=1;n--)go('back-leg-'+n);
save('return');go('e7');A.equal(scene().place,'porch');resume();
save('portico');console.log(JSON.stringify({...summary,areas:[...summary.areas],clock:f.state.play.clock,revision:f.state.play.revision,ending:f.state.play.ending}));
