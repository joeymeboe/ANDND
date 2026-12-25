'use strict';
// Disposable party and public reader contracts only. No player session.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const {Characters:{creator2:K},DMLink:L}=require('../campaign/game-runtime.cjs');
const P=require('../campaign/encounter-placement.cjs'),B=require('../campaign/dm-house-battle43.cjs');
const E=require('../campaign/dm-house-events43.cjs'),{project}=require('../campaign/encounter-projection.cjs');
const Markers=require('../game/combat-markers.js'),Mesh=require('../game/room-mesh.js');
const {x,geo}=require('../campaign/combat-space.cjs').read();
const {id,slot,place,trigger}=P.inventory().find(r=>r.id==='pack'&&!r.reason),p=x.profiles.profiles[id];
const s=E.start(x,{play:'e'.repeat(32),seed:17,partyBuild:K.party(K.defaults('fighter'),{...K.defaults('fighter'),name:'Pip'})});
s.actor='hero';
const m=s.members.hero,base=trigger;
Object.assign(m,{place,position:base,light:{kind:'test',until:600},cells:[base],seen:[place],visited:[place]});
const f=s.fight={id,slot,place,party:['hero'],hp:Array(p.count).fill(p.hp),returnable:true};
A(P.begin(s,f,p));
B.create(s,f,p);f.index=f.order.indexOf(s.actor);
const layer=Object.keys(geo.floors).find(k=>geo.floors[k].layer===base[0]);
const key=createHash('sha256').update(JSON.stringify([s.play,s.actor,layer,base])).digest('hex').slice(0,24);
const frame={floor:{key,offset:[0,0]},orbit:{v:1,xyz:[[0,0,0],[1,0,0],[0,1,0]],rgb:[[10,20,30]],
  tri:[[0,1,2,0,-1]],cuts:[],lights:[]}};
const actions=[];
B.options(s,p,(op,target,label,verb)=>actions.push({op,target,label,verb,id:L.digest([op,target])}));
const v={frame,actor:s.actor,place:'Encounter',sheet:{hp:10,max:12},revision:1,
  actions:actions.map(({id,verb,label})=>({id,verb,label}))};
const read=(state=s,extra={})=>project(state,{actions},{...v,...extra});
const before=structuredClone({s,frame}),combat=read(),pending=read(s,{pending:true});
A.deepEqual(read(structuredClone(s)),combat);
A.deepEqual(pending.targets,[]);A.deepEqual(pending.moves,[]);A(!pending.end);
const dark=structuredClone(s);dark.world.smoke=[place];
A.deepEqual(read(dark).units.map(u=>u.id),combat.order);
const offMap=read(s,{frame:null});
A.deepEqual(offMap.order,combat.order);
A(offMap.units.every(u=>u.offMap&&!u.point&&!u.footprint));
A.deepEqual(offMap.targets,combat.targets);
// Conceal only from this observer. No remembered marker or reusable ID.
dark.fight.effects??={};
for(const u of combat.units)if(u.number)dark.fight.effects[u.id]={hiddenFrom:['hero']};
const hidden=read(dark);
const other=structuredClone(dark);
other.actor='ally';
other.members.ally=structuredClone(other.members.hero);
other.fight.party=['ally'];
other.fight.order=['ally','enemies'];
other.fight.index=0;
const alternate=read(other,{actor:'ally',pending:true});
A.deepEqual(alternate.units.filter(u=>u.number).map(u=>u.id),combat.units.filter(u=>u.number).map(u=>u.id));
A(alternate.units.every(u=>u.offMap&&!u.point));
A.deepEqual(read(dark),hidden);
A(!hidden.units.some(u=>u.side==='enemy'));A(!hidden.targets.length);
dark.fight.index=f.order.indexOf('enemies');dark.fight.reaction={i:0};
const reaction=read(dark);
A.deepEqual(reaction.units.find(u=>u.id===reaction.active),{id:'enemies',side:'enemy',name:'Unseen opponent'});
const foes=combat.units.filter(u=>u.number);
A(foes.length>1&&new Set(foes.map(u=>u.id)).size===foes.length);
const strike=actions.find(a=>a.target.action==='strike'),move=actions.find(a=>a.target.action==='move');
A(strike&&move);
const selected='foe'+(strike.target.key+1);
A(combat.targets.some(t=>t.id===strike.id&&t.unit===selected));
A(combat.moves.some(t=>t.id===move.id));
const mesh=Markers.decorate(frame,combat);
A(mesh.tri.length>frame.orbit.tri.length);
Mesh.prepare(mesh,frame.floor);A.equal(Markers.decorate(frame,hidden),frame.orbit);
const shared=structuredClone(combat);
for(const u of shared.units)u.point=[.5,.5,0];
A.equal(new Set(shared.units.map(u=>String(Markers.anchor(shared,u)))).size,shared.units.length);
A.deepEqual({s,frame},before);

const file=n=>fs.readFileSync(path.join(__dirname,'../game',n),'utf8');
const html='<meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}body{margin:0}.ar-page{height:100vh}'+
  ['combat-hud','combat-tracker','game-log'].map(n=>file(n+'.css')).join('\n')+
  '</style><div id="areaRoot"><div class="ar-page"><div class="ar-inner"><canvas id="room"></canvas></div></div></div>'+
  ['object-hud','game-log','combat-tracker','combat-markers','combat-overlay','combat-hud'].map(n=>'<script>'+file(n+'.js')+'</script>').join('');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
 try{
   const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:640}});
   await page.setContent(html);
   const result=await page.evaluate(({v,combat,pending,hidden,offMap,selected,move})=>{
     const el=id=>document.getElementById(id),room=el('room'),clicked=[];
     for(const [i,a] of v.actions.entries()){
       const b=document.createElement('button');b.id='action-'+i;b.textContent=a.label;
       b.onclick=()=>clicked.push(a.id);room.parentNode.append(b);
     }
     const mount=(c,props={},restore)=>CombatHUD.mount({v:{...v,...props,combat:c},el,restore,play:'e'.repeat(32),live:()=>true});
     const hud=mount(combat),pen=room.getContext('2d');
     const orbit={camera:()=>({topDown:true}),project:([x,y])=>[x*80,y*80]};
     const hits=CombatOverlay.draw(pen,orbit,combat,hud.selected);
     const cards=[...document.querySelectorAll('.ct-card')];
     const fits=cards.every(b=>b.offsetWidth>=44)&&document.body.scrollWidth<=innerWidth;
     const distinct=cards.filter(b=>b.classList.contains('ct-enemy')).every(b=>{
       b.click();return hud.selected===b.dataset.unit;
     });
     hud.select(CombatOverlay.pick(hits,...hits.find(h=>h.unit===selected).head).unit);
     document.querySelector('.ch-main').click();
     // Choose the approved attack, then its target. Inspecting an enemy
     // alone must never commit a strike or any movement.
     if(clicked.length)throw Error('Inspection spent an action');
     document.querySelector('.ch-pick').click();
     document.querySelector('.ch-specific:not([hidden]) button')?.click();
     hud.select(selected);
     hud.move(CombatOverlay.pick(hits,...hits.find(h=>h.choice===move).center).choice);
     hud.move(combat.end);hud.dispose();hud.move(move);
     const hold=mount(pending,{pending:true});
     const guarded=hold.blocked();hold.dismiss();hold.move(move);hold.dispose();
     const remote=mount(offMap);
     document.querySelector('[data-unit="'+selected+'"]').click();
     const inspect=remote.selected===selected&&!CombatOverlay.draw(pen,orbit,offMap,selected).length;
     remote.dispose();
     const restored=mount(hidden,{}, {id:selected,mode:'target'});
     const lost=!restored.selected&&!document.querySelector('.ct-enemy');restored.dispose();
     return {fits,distinct,guarded,lost,inspect,clicked};
   },{v,combat,pending,hidden,offMap,selected,move:move.id});
   A.deepEqual(result,{fits:true,distinct:true,guarded:true,lost:true,inspect:true,clicked:[strike.id,move.id]});
   console.log('Encounter HUD passed. Distinct foes, temporary mesh, shared cell, move and strike, resume, hidden and pending.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
