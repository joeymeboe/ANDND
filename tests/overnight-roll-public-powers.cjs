// Public scratch actors. Prove power totals before an HP cap and reject
// unrelated automatic, hidden and cross-actor rows even beside a real effect.
'use strict';
require('./overnight-roll-public-stage.cjs');
const assert=require('node:assert/strict'),{Characters:C}=require('../campaign/game-runtime.cjs');
const R=require('../campaign/roll-public.cjs'),E=require('../campaign/dm-house-events43.cjs');
const P=require('../campaign/session-powers43.cjs').create(E),K=C.house43.creator;
function project(state,actor,pending){
 const view={actor,pending,actions:[{id:'confirmed',verb:'confirm'}]};
 R.present(view,state,true);return view;
}
for(const [id,cls,sides] of [['false-life','wizard',4],['second-wind','fighter',10],
 ['cure-wounds','druid',8],['healing-word','druid',4]]){
 const d=K.defaults(cls);
 if(cls==='wizard'){
   d.picks['class-prepared']=['mage-armor','false-life','longstrider','magic-missile'];
   d.picks['class-book']=[...d.picks['class-prepared'],'shield','detect-magic'];
 }
 if(cls==='druid')d.picks['class-prepared']=['goodberry','healing-word','faerie-fire','cure-wounds'];
 const s=E.start({inventory:{entry:'road'}},{seed:33,play:'a'.repeat(32),
   partyBuild:K.party(K.adjust(d),{...K.defaults('fighter'),name:'Pip'})});
 s.sheets.hero.hp--;s.members.hero.position=[1,0,0];s.members.hero.light={kind:'test',until:200};
 const choices=[];
 P.options(s,(op,key,label,verb)=>choices.push({op,key,label,verb}));
 const cmd=choices.find(c=>c.key.id===id&&c.key.target==='hero');assert(cmd,id);
 const prior={play:{...structuredClone(s),pending:cmd}};
 R.observe(prior,null,false,[],{});
 assert(project(prior,'hero',true).rollPrompt);
 const rows=[];P.perform(s,cmd,rows);
 const next={play:s};
 R.observe(next,prior,true,rows,{});
 const r=project(next,'hero',false).rollResult;
 const data=rows.at(-1).data,p=C.profile(s.sheets.hero);
 assert.equal(r.dice[0].sides,sides);assert.equal(r.dice[0].face,data.roll??data.rolls[0]);
 assert.equal(r.modifier,cls==='wizard'?4:cls==='fighter'?1:p.mods[p.casting]);
 assert.equal(r.total,r.dice[0].face+r.modifier);
 if(cls!=='wizard')assert.equal(data.healed,1);
 assert(!project(next,'ally',false).rollResult);
 for(const patch of [{audience:['ally']},{cause:'other'},{line:null}]){
   const hidden={play:s};R.observe(hidden,prior,true,[{...rows.at(-1),...patch}],{});
   assert(!project(hidden,'hero',false).rollResult);
 }
 const automatic={play:s};R.observe(automatic,prior,false,rows,{});
 assert(!project(automatic,'hero',false).rollResult);
}
console.log('PASS 4 personal powers, uncapped numeric results, 20 negative actor, audience, cause, line and automatic projections.');
