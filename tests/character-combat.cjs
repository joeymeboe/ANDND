// Run with node tests/character-combat.cjs. No player save or network access.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=['renderer','navigation','spell-data','spell-practice','characters','party',
 'combat','wolf-rules','wolf-duel','bell-quest','bell-save'].map(name=>
 fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8')).join('\n;\n');
const program=new vm.Script(source+'\n;({Characters,Party,WolfRules,WolfDuel,SpellPractice,BellQuest,BellSave,Combat,encounter})');
const json=v=>JSON.parse(JSON.stringify(v));
const {Characters:C,SpellPractice:P}=program.runInNewContext({});
const actor=(cls,changes={})=>C.create({...C.defaults(cls),...changes});
const sideStream=values=>{
 let i=0;
 return {roll(s){const [sides,value]=values[i++];assert.equal(sides,s);assert(value>0&&value<=s);return value},
   done(){assert.equal(i,values.length)}};
};
const noDice=()=>assert.fail('An ineligible action consumed a die');

// Real combat state and animations, with filesystem-free BellSave generations.
// A new runtime on each restart also discards all uncommitted visual timers.
function play(a,{seed=450,storage,standalone=false}={}){
 const game={steps:[]},hero={},Bell={};
 const host={hero,game,Bell,paused:'',updatePlan(){},el(){return{}},toast(){},closePanel(){host.paused=''}};
 const {Party,WolfDuel:W,WolfRules:R,SpellPractice:P,BellQuest:Q,BellSave:S,Combat,encounter}=program.runInNewContext(host);
 const map=new Map();
 storage??={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 let frame=S.load(storage);
 if(!frame&&!standalone){
   const initial=Party.attach(Q.create({story:1},P.initial(),seed),a);
   frame=S.save(storage,null,initial);
 }
 const current=()=>frame?.state;
 Bell.state=standalone?{hp:a.hp,actors:{hero:a},foe:37,seed,book:{...P.initial(),slots:a.slots}}:current();
 function send(kind,fields={}){
   const s=current(), request={kind,revision:s.revision,run:s.run,actorId:'hero',...fields};
   const after=Q.step(s,request);
   assert.equal(Q.step(after,request),after,'duplicate advanced the adventure');
   frame=S.save(storage,frame,after);
   Bell.state=current();
 }
 const b=encounter();b.quest=true;W.setup(b);
 if(current()?.scene==='street'){
   send('choice');send('fight',{battle:W.snapshot(b)});
 }else if(current()?.scene==='fight')W.restore(b,current().battle);
 Bell.saveBattle=()=>{
   const d=b.duel;
   if(standalone){W.validate(W.snapshot(b));return true}
   if(!d.hp||!d.foe)send('settle',{hp:d.hp,foe:d.foe,result:d.hp?'victory':'defeat',
      wind:d.wind,surge:d.surge,book:d.book,seed:d.seed,rolls:d.rolls,log:d.log});
   else send('battle',{battle:W.snapshot(b)});
   return true;
 };
 Bell.finish=()=>{};
 game.battle=b;
 game.wolf={...b.wolf,phase:0,stride:0};
 Object.assign(hero,{x:b.current.x,y:b.current.y,phase:0,stride:0});
 const d=b.duel;
 function finish(){
   for(let i=0;i<80&&d.phase&&d.phase.kind!=='reaction';i++)Combat.tick(b,.12);
   assert(!d.phase||d.phase.kind==='reaction');
 }
 function restart(){
   const before=json(current());
   const second=play(null,{storage});
   assert.deepEqual(json(second.current()),before);
   if(before.battle)assert.deepEqual(json(second.W.snapshot(second.b)),before.battle);
   return second;
 }
 const act=id=>W.handle(id,b), feature=id=>{host.paused='choices';act(id)};
 return {b,d,R,W,P,Q,S,act,feature,current,finish,send,restart,reenter:()=>play(null,{storage})};
}

test('both fighter kits use the equipped hit bonus, damage and improved critical, one hit at a time',()=>{
 for(const kit of ['guard','great']){
   const {R,b,d,P}=play(actor('fighter',{kit}));
   assert(!R.feature(b,'strike',b.wolf,noDice));
   b.current=b.cellAt(0,0);
   assert(!R.feature(b,'strike',b.current,noDice));
   assert(!R.cast(b,P.get('fire-bolt'),0,b.wolf,noDice));
   assert(!R.feature(b,'wind',b.current,noDice));
   assert(!R.feature(b,'surge',b.current,noDice));
   const great=kit==='great';
   assert.equal(R.ac(d),great?17:19);
   assert.equal(R.attackRoll(b,()=>12).hit,great);
   assert.equal(R.shieldSlot(b,{hit:true}),0);
   const sides=great?6:8, dice=great?2:1;
   const seq=sideStream([[20,7],...Array(dice).fill([sides,3]),[20,19],...Array(dice*2).fill([sides,4])]);
   assert(R.feature(b,'strike',b.wolf,seq.roll));
   assert.equal(d.foe,37-(dice*3+4));assert(!d.action);assert.equal(d.extra,1);
   assert(R.feature(b,'strike',b.wolf,seq.roll));seq.done();
   assert.equal(d.foe,37-(dice*11+8));assert.match(d.note,/Critical/);assert.equal(d.extra,0);
   assert(!R.feature(b,'strike',b.wolf,noDice));
   assert(!R.maneuver(b,'dash'));
   assert(R.feature(b,'surge',b.current,noDice));
   assert(!R.feature(b,'surge',b.current,noDice));
   for(let i=0;i<2;i++)assert(R.feature(b,'strike',b.wolf,()=>1));
   assert.equal(d.foe,37-(dice*11+8));
   assert(!R.feature(b,'strike',b.wolf,noDice));
   R.recover(b);assert(d.action);assert.equal(d.surge,0);
 }
});

test('real quest saves retain pending attack, bonus healing, Action Surge and partial Attack through movement',()=>{
 const a=actor('fighter');a.hp=23;
 let run=play(a);run.act('strike');
 assert.equal(run.b.route.length,2);
 run.act('move');run=run.restart();
 assert.equal(run.b.budget,4);
 run.act('strike');run=run.restart();
 assert.equal(run.d.aim.s.id,'strike');
 run.act('castCancel');
 assert.equal(run.d.rolls.length,0);assert(run.d.action);
 run.act('strike');run.act('castConfirm');run.act('castConfirm');run=run.restart();
 assert.equal(run.d.extra,1);assert.equal(run.d.rolls.length,2);
 const firstFoe=run.d.foe;
 run.feature('wind');run=run.restart();
 assert.equal(run.d.wind,1);
 run.act('castConfirm');run=run.restart();
 assert.equal(run.current().hp,23+5+run.d.rolls.at(-1).value);
 assert.equal(run.current().actors.hero.wind,0);assert(!run.d.bonus);
 assert.equal(run.d.extra,1);assert.equal(run.d.foe,firstFoe);
 run.feature('surge');run=run.restart();run.act('castConfirm');run=run.restart();
 assert.equal(run.current().actors.hero.surge,0);assert(run.d.action);assert.equal(run.d.extra,1);
 assert.equal(run.d.rolls.length,3);
 run.W.board(run.b,run.b.cellAt(1,0));run.act('move');run=run.restart();
 assert.equal(run.b.budget,3);assert.equal(run.d.extra,1);
 run.act('strike');run.act('castConfirm');run=run.restart();
 assert.equal(run.d.extra,0);assert(run.d.action);
 const s=run.current();
 run.send('settle',{result:'withdrawal'});run.send('ack');
 run=run.reenter();assert.equal(run.d.hp,s.hp);assert.equal(run.d.foe,s.foe);
 assert.equal(run.d.wind,0);assert.equal(run.d.surge,0);
});

test('fighter can Dash twice via Action Surge, preview costs nothing and end turn resets movement',()=>{
 let run=play(actor('fighter'));
 run.feature('dash');assert.equal(run.b.budget,12);
 run.feature('surge');run.act('castCancel');assert.equal(run.d.surge,1);assert(!run.d.action);
 run.feature('surge');run.act('castConfirm');run.finish();
 run.feature('dash');run=run.restart();assert.equal(run.b.budget,18);
 assert(!run.d.action);assert.equal(run.d.surge,0);
 run.act('turn');run=run.restart();
 assert.equal(run.b.budget,6);assert.equal(run.d.surge,0);assert(run.d.action);
});

test('level 6 fixtures use raised HP and attack bonus, three third-level slots, and the extra preparation',()=>{
 const f=play(C.levelUp(actor('fighter'),'str'),{standalone:true});
 assert.equal(f.d.hp,52);assert.equal(f.d.profile.attack,8);
 f.b.current=f.b.cellAt(0,0);
 const rolls=sideStream([[20,6],[8,3]]);
 assert(f.R.feature(f.b,'strike',f.b.wolf,rolls.roll));rolls.done();
 assert.equal(f.d.foe,29);f.W.validate(f.W.snapshot(f.b));
 const w=play(C.levelUp(actor('wizard')),{standalone:true});
 assert.equal(w.d.hp,38);assert.deepEqual(json(w.d.book.slots),[4,3,3]);
 assert.equal(w.P.results(w.d.book,undefined,w.d.profile.prepared).length,13);
 w.W.validate(w.W.snapshot(w.b));
});

test('preparation controls the drawer, actions and reactions, including Scorching Ray upcasts',()=>{
 const draft=C.defaults('wizard');draft.prepared[draft.prepared.indexOf('shield')]='scorching-ray';
 const {b,R,d,P}=play(C.create(draft));
 const spells=P.results(d.book,undefined,d.profile.prepared).map(s=>s.id);
 assert.equal(spells.length,12);assert(spells.includes('scorching-ray'));assert(!spells.includes('shield'));
 assert(!R.feature(b,'strike',b.wolf,noDice));
 assert.equal(R.shieldSlot(b,{hit:true}),0);
 const rolls=sideStream([[20,8],[6,1],[6,2],[20,1],[20,20],[6,1],[6,1],[6,1],[6,1],[20,7]]);
 assert(R.cast(b,P.get('scorching-ray'),3,b.wolf,rolls.roll));rolls.done();
 assert.equal(d.foe,30);assert.equal(d.book.slots[2],1);
 assert.equal(d.book.counts['scorching-ray'],1);assert(!d.action);
 const original=play(actor('wizard'));
 assert(!original.R.cast(original.b,original.P.get('scorching-ray'),2,original.b.wolf,noDice));
});

test('gear effects reach attack rolls, Shield threshold, concentration and saving throws',()=>{
 const cloak=play(actor('wizard',{kit:'cloak'}),{seed:900});
 assert.equal(cloak.R.ac(cloak.d),13);
 // 12 on the d20 + 5 = 17. Shield raises AC 13 to 18.
 cloak.act('turn');const saved=cloak.restart();
 assert.equal(saved.d.pending.attack.total,17);assert(saved.d.phase.blocks);
 saved.act('useShield');const after=saved.restart();
 assert.equal(after.d.hp,32);assert.deepEqual(json(after.d.book.slots),[3,3,2]);
 for(const kit of ['focus','wand','cloak']){
   const {R,P,b,d}=play(actor('wizard',{kit}));
   const seq=sideStream(kit==='wand'?[[20,7],[10,2],[10,3]]:[[20,7]]);
   assert(R.cast(b,P.get('fire-bolt'),0,b.wolf,seq.roll));seq.done();
   assert.equal(d.foe,kit==='wand'?32:37);
   R.recover(b);
   assert(R.cast(b,P.get('fly'),3,b.current,noDice));
   const bite=sideStream([[6,1],[6,1],[20,7],[20,13]]);
   assert.equal(R.bite(b,{hit:true,crit:false,total:19,label:'fixture'},false,bite.roll),5);
   bite.done();assert.equal(d.focus,kit==='cloak'?'fly':'');assert.equal(d.prone,kit!=='cloak');
 }
});

test('invalid snapshots, actor, feature charges, target or pose do not advance the save',()=>{
 const r=play(actor('fighter'));
 const original=json(r.current());
 for(const mutate of [d=>d.wind=2,d=>d.surge=2,d=>d.extra=2,d=>d.extra=1,
   d=>d.profile.id='ally',d=>d.profile.ac++,d=>d.book.slots[0]=1,d=>d.guard=true,
   d=>d.aim={id:'strike',slot:0,cell:[0,1]},d=>d.aim={id:'fire-bolt',slot:0,cell:[0,1]}]){
   const s=json(original);mutate(s.battle.duel);assert.throws(()=>r.S.validate(s));
 }
 assert.throws(()=>r.send('battle',{battle:r.W.snapshot(r.b),actorId:'ally'}));
 assert.deepEqual(json(r.current()),original);
});
