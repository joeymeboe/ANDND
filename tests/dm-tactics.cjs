// Independent command fixtures for the Stage 5 controls and the Stage 6 adapter.
// The map and all names used here are original public fixtures.
'use strict';
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {test}=require('node:test'),assert=require('node:assert/strict');
const modules=['spell-data','spell-practice','characters','tactics-map','tactics','square-map','square','area','dm-tactics'];
const js=modules.map(n=>fs.readFileSync(path.resolve(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;');
const {D,S,T,A}=vm.runInThisContext('(()=>{'+js+';return {D:DMTactics,S:Square,T:createTactics,A:Area}})()');
const doc=require('../campaign/square.json');
const clone=o=>JSON.parse(JSON.stringify(o));
const choice=(actorId,intent)=>({kind:'tactic',actorId,intent});
const direct=(id,action,args={})=>choice(id,{kind:'act',aim:{action,...args}});
const aim=(id,action,args={})=>choice(id,{kind:'aim',aim:{action,...args}});
const confirm=id=>choice(id,{kind:'confirm'});
const react=(id,accept)=>choice(id,{kind:'react',accept});
const auto=choice('guardian',{kind:'auto'}),engage={kind:'engage'},finish={kind:'finish'};
const context=(s,actor=s.battle?.pending?.actorId||s.battle?.active||s.selected)=>
 ({actor,revision:s.revision,play:'local-fixture',head:'current-head'});
const step=(map,state,...commands)=>commands.reduce((s,c)=>S.step(map,s,c),state);
const fight=(cls='fighter',seed=2,map=doc)=>step(map,S.create(map,seed,cls),engage);
const digest=o=>A.hash(A.canonical(o));
function compare(map,s,text,commands,cost,confirmNeeded=true){
 const ctx=context(s),before=clone(s);
 const p=D.propose(map,s,ctx,{text});
 assert.equal(p.kind,'proposal',text);assert.equal(p.input.text,text);
 assert.equal(p.cost,cost);assert.equal(p.confirm,confirmNeeded);
 const v=D.view(map,s,ctx),declared=v.choices.find(x=>x.choice===p.choice);
 assert(declared);assert.equal(p.preview,declared.preview);assert.equal(p.label,declared.label);
 const click=D.propose(map,s,ctx,{choice:declared.choice});
 const {input,request,...rest}=p,{input:pressed,request:other,...tapped}=click;
 assert.notEqual(request,other);
 assert.deepEqual(rest,tapped);
 const cancelled=D.resolve(map,s,ctx,p,false);
 assert.deepEqual(cancelled,{accepted:false,board:before,receipt:null,commands:[]});
 // The third branch below may be a cold resume from a different process.
 const typed=D.resolve(JSON.parse(A.canonical(map)),JSON.parse(A.canonical(s)),clone(ctx),clone(p),true);
 const control=D.resolve(map,s,ctx,click,true);
 const expected=step(map,s,...commands);
 assert.deepEqual(typed.commands,commands);
 assert.deepEqual(typed.board,expected);assert.deepEqual(control.board,typed.board);
 assert.deepEqual(control.receipt,typed.receipt);
 assert.equal(D.owner(s),ctx.actor);
 assert(D.verify(map,s,ctx,typed.evidence,expected));
 assert(D.verify(map,s,ctx,control.evidence,expected));
 assert.equal(typed.receipt.commands,digest(commands));
 assert.equal(typed.receipt.after,digest(expected));
 assert.equal(typed.receipt.from,s.revision);assert.equal(typed.receipt.to,expected.revision);
 assert.deepEqual(s,before);
 console.log(JSON.stringify({command:p.label,actor:ctx.actor,cost,draws:typed.receipt.draws,
   control:digest(control.receipt),text:digest(typed.receipt),stateDifferences:0}));
 return expected;
}
function blocked(map,s,inputs){
 const ctx=context(s),initial=clone(s);
 for(const input of inputs){
   const entry=typeof input==='string'?{text:input}:input;
   const p=D.propose(map,s,ctx,entry);
   assert.equal(p.kind,'clarify',JSON.stringify(input));
   assert.throws(()=>D.resolve(map,s,ctx,p,true));
 }
 assert.deepEqual(s,initial);
}
test('travel preserves pending approach, Stop and single arrival across cold reload',()=>{
 const s=S.create(doc,8,'wizard');
 const approach=compare(doc,s,'I go to Watch room',[{kind:'passage',id:'enter'}],'',false);
 assert(approach.walk);assert.equal(approach.arrivals,0);
 assert.deepEqual(D.view(doc,approach,context(approach)).choices.map(x=>x.label),['Stop']);
 const stopped=compare(doc,approach,'Stop walking',[{kind:'stop'}],'',false);
 assert.equal(stopped.walk,null);assert.equal(stopped.arrivals,0);
 const room=step(doc,clone(approach),finish);
 assert.equal(room.arrivals,1);assert.throws(()=>step(doc,room,finish));
 const withLens=compare(doc,room,'Pick up Amber lens',[{kind:'take'}],'',false);
 const carried=withLens.walk?step(doc,withLens,finish):withLens;
 assert.equal(carried.itemOwner,'hero');
 const back=compare(doc,carried,'Use door',[{kind:'passage',id:'leave'}],'',false);
 assert.equal((back.walk?step(doc,back,finish):back).arrivals,2);
 compare(doc,s,'Move to 2, 4',[{kind:'walk',cell:{q:2,r:4}}],'',false);
 compare(doc,s,'Fight Dire wolf',[engage],'',false);
 const steps=compare(doc,s,'Climb stairs',[{kind:'passage',id:'ascend'}],'',false);
 const upstairs=step(doc,steps,finish);
 const down=compare(doc,upstairs,'Go downstairs',[{kind:'passage',id:'descend'}],'',false);
 assert.equal((down.walk?step(doc,down,finish):down).floor,s.floor);
});
test('combat movement, real terrain cost, end turn, tie ownership and cold confirmation',()=>{
 const s=fight('wizard');
 const cell={q:3,r:3};
 const movement=aim('ally','move',{cell});
 const next=compare(doc,s,'Move to square 3,3',[movement,confirm('ally')],'15 ft');
 assert.equal(next.battle.units.ally.move,15);
 compare(doc,step(doc,s,movement),'confirm',[confirm('ally')],'15 ft',false);
 compare(doc,step(doc,s,movement),'cancel',[choice('ally',{kind:'cancel'})],'',false);
 const ended=compare(doc,next,'End my turn',[direct('ally','end')],'End turn',false);
 assert.notEqual(ended.battle.active,'ally');
 const tie=fight('wizard',44);
 assert.equal(tie.battle.pending.kind,'tie');
 assert.equal(D.view(doc,tie,context(tie)).choices.length,2);
 compare(doc,tie,'Rowan first',[choice('hero',{kind:'tie',target:'ally'})],'',false);
});
test('wizard spell slots, exact targeting, upcast, unfinished aim, cell risk and an illegal second action',()=>{
 const s=fight(),base=aim('ally','magic-missile',{slot:1});
 const target=aim('ally','magic-missile',{slot:1,targets:['guardian']});
 const spent=compare(doc,s,' I cast Magic Missile at the Dire wolf! ',[base,target,confirm('ally')],'Action · Level 1 slot');
 assert.equal(spent.actors.ally.slots[0],s.actors.ally.slots[0]-1);
 assert(spent.foe.hp<s.foe.hp);
 blocked(doc,spent,['Cast Magic Missile at Dire wolf','Cast Fire Bolt at Dire wolf']);
 compare(doc,step(doc,s,base),'Cast Magic Missile at Dire wolf',[target,confirm('ally')],'Action · Level 1 slot');
 compare(doc,s,'Cast Magic Missile at Dire wolf at level 3',
   [aim('ally','magic-missile',{slot:3}),aim('ally','magic-missile',{slot:3,targets:['guardian']}),confirm('ally')],
   'Action · Level 3 slot');
 compare(doc,s,'Cast Invisibility on Rowan',[aim('ally','invisibility',{slot:2}),
   aim('ally','invisibility',{slot:2,target:'hero'}),confirm('ally')],'Action · Level 2 slot');
 const p=D.propose(doc,s,context(s),{text:'Cast Fireball at 3,3'});
 assert.match(p.preview,/Party at risk/);
 compare(doc,s,'Cast Fireball at 3,3',[aim('ally','fireball',{slot:3}),
   aim('ally','fireball',{slot:3,cell:{q:3,r:3}}),confirm('ally')],'Action · Level 3 slot');
 const first={...doc,startLevel:1},novice=fight('fighter',2,first);
 blocked(first,novice,['Cast Fireball at 3,3','Cast Magic Missile at Dire wolf at level 2']);
 compare(first,novice,'Cast Fire Bolt at Dire wolf',[aim('ally','fire-bolt',{slot:0}),
   aim('ally','fire-bolt',{slot:0,target:'guardian'}),confirm('ally')],'Action · No slot');
});
test('reaction owner can cast Shield or pass, intervening attack, item use and extra attack',()=>{
 const foe=fight('wizard',3),s=step(doc,foe,auto),ctx=context(s);
 assert.equal(s.battle.active,'guardian');assert.equal(ctx.actor,'hero');
 assert.throws(()=>D.view(doc,foe,context(foe,'hero')));
 assert.throws(()=>D.view(doc,foe,context(foe,'guardian')));
 const v=D.view(doc,s,ctx);
 assert.deepEqual(v.choices.map(c=>c.label),['Cast Shield','Pass']);
 assert.equal(v.prompt,s.battle.pending.text);
 blocked(doc,s,['End turn','Cast Fire Bolt at Dire wolf','Confirm','React']);
 const blockedHit=compare(doc,s,'Cast Shield',[react('hero',true)],'Reaction · Level 1 slot',false);
 const passed=compare(doc,s,'Pass',[react('hero',false)],'',false);
 assert.equal(blockedHit.actors.hero.slots[0],passed.actors.hero.slots[0]-1);
 const given=compare(doc,blockedHit,'Give healing potion to Elara',
   [aim('ally','potion'),aim('ally','potion',{target:'hero'}),confirm('ally')],'Action · 1 potion');
 assert.equal(given.actors.ally.potions,0);
 assert(given.actors.hero.hp>blockedHit.actors.hero.hp);
 const attack=[aim('ally','strike'),aim('ally','strike',{target:'guardian'}),confirm('ally')];
 const hit=compare(doc,blockedHit,'Attack the Dire wolf',attack,'Action');
 compare(doc,hit,'Attack the Dire wolf',attack,'Extra attack');
});
test('fighter can react when an opponent leaves reach, even during its automatic turn',()=>{
 const map={...doc,start:{hero:[4,2],ally:[3,3]}};
 let s=step(map,fight('fighter',2,map),direct('ally','invisibility',{slot:2,target:'hero'}),
    direct('ally','move',{cell:{q:2,r:5}}),direct('ally','end'));
 if(s.battle.active==='hero')s=step(map,s,direct('hero','end'));
 s=step(map,s,auto);
 assert.equal(s.battle.pending.kind,'opportunity');
 compare(map,s,'Opportunity attack',[react('hero',true)],'Reaction',false);
 compare(map,s,'Decline',[react('hero',false)],'',false);
});
test('questions, quotation, invalid targets and extra fields do nothing',()=>{
 const s=fight(),ctx=context(s),before=clone(s);
 for(const text of ['Can I cast Fire Bolt at Dire wolf?','I end turn?','Where can I move?']){
   const q=D.propose(doc,s,ctx,{text});
   assert.equal(q.kind,'question');assert.throws(()=>D.resolve(doc,s,ctx,q,true));
 }
 blocked(doc,s,['"End turn"','I cast Magic Missile at it','Cast Magic Missile at guardian',
   'Cast Magic Missile at Elara','Cast Magic Missile at Rowan','Cast Magic Missile at Dire wolf at level 4',
   'Move to 1,4','Move to 3,1','Move to 44,1','Move to -1,1','Attack then move',
   'I do not end turn','Say "End turn"','End turn\n','End turn or dodge','End turn and fire',
   {choice:-1},{choice:999},{choice:0,actor:'hero'},{text:'End turn',choice:0},{text:'End turn',hp:300},
   {text:'End turn'+' '.repeat(360)},null,[],{kind:'auto'}]);
 blocked(doc,fight('wizard'),['Attack Dire wolf','Use healing potion on me']);
 assert.deepEqual(s,before);
});
test('hidden, disabled, locked and ambiguous destinations, concealed opponents and private state',()=>{
 const map=clone(doc),links=map.floors[0].links;
 links[0].hidden=true;links[0].label='Private room';links[0].id='hidden-room';
 map.floors[1].links[0].back='hidden-room';links[1].locked=true;
 map.floors[0].rows[3]='..##f.';
 const s=S.create(map,2);
 const v=D.view(map,s,context(s));
 assert(!/Private room|hidden-room|room|guardian|wolf|Stairs|Amber lens|seed|effects|history|rolls|slots/i.test(JSON.stringify(v)));
 blocked(map,s,['Private room','Go to Private room','Use door','Take Amber lens','Go upstairs','Engage Dire wolf']);
 const same=clone(doc);
 same.floors[0].links[1].label='Watch room';
 blocked(same,S.create(same),['Watch room','Go to Watch room']);
 const oneWay=clone(doc);
 oneWay.floors[1].links[0].disabled=true;
 const inside=step(oneWay,S.create(oneWay),{kind:'passage',id:'enter'},finish);
 blocked(oneWay,inside,['Courtyard','Go to Courtyard','Use door']);
 const start=step(doc,S.create(doc,8,'wizard'),{kind:'wait'},engage,
   direct('hero','move',{cell:{q:0,r:5}}));
 assert(!T(S.map(doc).adapter(start)).visible(start.battle,'guardian'));
 const seen=D.view(doc,start,context(start));
 assert(!/guardian|wolf|rolls|initiative|seed|effects|history/i.test(JSON.stringify(seen)));
 assert(seen.choices.some(c=>c.label==='Withdraw'));
 blocked(doc,start,['Cast Fire Bolt at Dire wolf','Cast Magic Missile at Guardian']);
 for(const at of [[2,0],[2,1],[3,3],[4,2]]){
   const other={...doc,encounter:{...doc.encounter,at}};
   const place=step(other,S.create(other,8,'wizard'),{kind:'wait'},engage,
     direct('hero','move',{cell:{q:0,r:5}}));
   assert.deepEqual(D.view(other,place,context(place)),seen);
 }
});
test('reject stale, foreign and mutated requests without paying for them',()=>{
 const s=fight(),ctx=context(s),before=clone(s);
 const p=D.propose(doc,s,ctx,{text:'Cast Fire Bolt at Dire wolf'});
 for(const bad of [{play:'other'},{actor:'hero'},{actor:'guardian'},{revision:99},{head:'old'},{play:''}])
   assert.throws(()=>D.resolve(doc,s,{...ctx,...bad},p,true));
 for(const bad of [{input:{choice:0}},{input:{text:'Cast Fire Bolt at Dire wolf!'}},
   {input:{choice:p.choice}},{cost:''},{preview:'A different target'},{choice:0},{confirm:false},
   {binding:'other'},{actor:'hero'},{commands:[{kind:'auto'}]}])
   assert.throws(()=>D.resolve(doc,s,ctx,{...p,...bad},true));
 assert.throws(()=>D.resolve(doc,s,ctx,p,'yes'));
 const sameRevision=fight('fighter',4);
 assert.throws(()=>D.resolve(doc,sameRevision,ctx,p,true));
 const {board:next,evidence}=D.resolve(doc,s,ctx,p,true);
 assert.throws(()=>D.verify(doc,s,ctx,{...evidence,request:''},next));
 assert.throws(()=>D.verify(doc,s,ctx,{...evidence,input:{text:'Cast Fire Bolt at Dire wolf!'}},next));
 assert.throws(()=>D.verify(doc,s,ctx,{...evidence,receipt:{...evidence.receipt,cost:''}},next));
 assert.throws(()=>D.verify(doc,s,ctx,evidence,{...next,seed:1000}));
 assert.throws(()=>D.resolve(doc,next,context(next),p,true));
 const altered=clone(doc);altered.floors[0].name='Other venue';
 assert.throws(()=>D.resolve(altered,s,ctx,p,true));
 assert.deepEqual(s,before);
});
