// Public trial, local class pack only. Never create a custom definition.
'use strict';
const a=require('node:assert/strict');
const {AreaStore:V,Characters:C,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const {session,floodgate}=require('../campaign/autoplay-linked.cjs');
const pack=require('../private/player-content/Pugilist-3.5.json'),area=floodgate();
const map=area.encounter.map,partyBuild=C.defaults(pack.id,pack);
const aim=action=>({action,target:'guardian'});
function adjacent(seed){
 const r=session(area,seed,{partyBuild});r.begin();
 r.send({kind:'engage'});if(r.board.walk)r.send({kind:'finish'});
 const input=intent=>r.send({kind:'tactic',actorId:'hero',intent});
 input({kind:'act',aim:{action:'move',cell:{q:3,r:2}}});
 return {r,input,g:S.map(map).adapter(r.board)};
}
for(const action of ['push','drive'])for(const seed of [1258,1410]){
 const {r,input,g}=adjacent(seed),T=createTactics(g);
 const start=r.board.battle,initial=start.units.hero,plan=T.preview(start,aim(action));
 a.equal(plan.reason,'');a.deepEqual(plan.landing,{q:3,r:0});
 input({kind:'aim',aim:aim(action)});const pending=r.board;r.reload();a.deepEqual(r.board,pending);
 input({kind:'cancel'});a.deepEqual(r.board.battle.units,start.units);a.deepEqual(r.board.battle.rolls,start.rolls);
 input({kind:'aim',aim:aim(action)});input({kind:'confirm'});const done=r.board;
 const b=done.battle,u=b.units.hero,t=b.units.guardian;
 a.equal(u.moxie,initial.moxie-Number(action==='drive'));a.equal(u.bonus,action!=='drive');
 a.equal(u.action,action==='drive');a.equal(u.extra,Number(action==='push'));
 a.equal(u.move,initial.move);a.equal(t.move,start.units.guardian.move);
 a.equal(t.r,seed===1410?0:1);a.equal(t.prone,false);
 a.deepEqual(b.rolls.slice(-2).map(r=>r.kind),['athletics','resist']);
 a.throws(()=>input({kind:'confirm'}));r.reload();a.deepEqual(r.board,done);
 if(seed===1410)a(T.preview(b,aim(action)).reason);
 if(action==='drive')a.throws(()=>input({kind:'act',aim:aim(action)}));
 V.inspect(r.slot,true);
 console.log('PASS',action,seed===1410?'won':'resisted','preview, cancel, cold restore, confirm once and resources');
}
// Isolated terrain branches. Do not modify the imported map definition.
const {r,g}=adjacent(1410),before=r.board.battle;
const landing=p=>p.q===3&&p.r===0;
const preview=overrides=>createTactics({...g,...overrides}).preview(before,aim('drive'));
a(preview({cell:(b,p)=>landing(p)?undefined:g.cell(b,p)}).reason);
a(preview({cell:(b,p)=>landing(p)?{...p,block:true}:g.cell(b,p)}).reason);
a(preview({occupied:(b,p)=>landing(p)?b.units.ally:g.occupied(b,p)}).reason);
a(preview({neighbors:p=>g.neighbors(p).filter(x=>!landing(x))}).reason);
a(preview({height:p=>landing(p)?5:0}).reason);
const cliff=createTactics({...g,height:p=>landing(p)?0:10});
a.equal(cliff.preview(before,aim('drive')).drop,10);
const fallen=cliff.step(before,'hero',{kind:'act',aim:aim('drive')});
a(fallen.units.guardian.prone);a.equal(fallen.rolls.at(-1).kind,'fall');
a(fallen.units.guardian.hp<before.units.guardian.hp);
console.log('PASS unavailable landing, obstacle, occupancy, clipped corner, rise and fall resolution on isolated grid adapters');
