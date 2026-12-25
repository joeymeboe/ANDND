// Generate an exhausted linked party in the signed prior runtime, using a
// private definition only in memory. All results and commands are synthetic.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=require('./pinned-android-html.cjs')('0.25');
const chunks=html.toString('utf8').split('\n;\n');
// Frozen module locations only apply to the two fingerprints checked above.
assert.equal(chunks.length,46);
const engine=[1,2,5,10,11,12,17,18,20,21,33,34,35,36,37,39,40].map(i=>chunks[i]).join('\n;\n');
const current=vm.runInThisContext('(()=>{const module=undefined;'+engine+'\n;return {Area,AreaPlay,AreaStore,Characters,Square,DMTactics}})()');

const {Area:A,AreaPlay:P,Square:S,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {memory,floodgate}=require('../campaign/autoplay-linked.cjs');
const prior=current.AreaStore,previous=current.Square;
const seed=10804,area=floodgate(),map=area.encounter.map;
async function run(){
 const pack=A.parse(fs.readFileSync('private/player-content/Pugilist-3.5.json','utf8'),65536,8);
 const draft=current.Characters.defaults(pack.id,pack);
 const play=current.AreaPlay.create(area,{play:'1c'.repeat(12),seed,rng:2,partyBuild:draft});
 let board=previous.create(map,seed,draft.cls,draft);
 const step=c=>{board=previous.step(map,board,c)};
 const send=intent=>step({kind:'tactic',actorId:board.battle.pending?.actorId||board.battle.active,intent});
 const act=action=>send({kind:'act',aim:{action}});
 step({kind:'wait'});step({kind:'engage'});
 for(let i=0;i<70&&board.battle;i++){
   if(board.battle.pending)send({kind:'react',accept:true});
   else if(!current.DMTactics.owner(board))send({kind:'auto'});
   else if(board.actors.hero.fatigue)act('withdraw');
   else{if(!board.actors.hero.deep)act('dig');if(board.battle.units.hero.prone)act('stand');act('dodge');act('end')}
 }
 assert.equal(board.outcome,'withdrawal');step({kind:'join'});
 assert.equal(board.actors.hero.fatigue,1);
 const slot={area,board,play,draft:''};
 const option=P.options(area,play).find(o=>o.verb==='check'),check={verb:'check',id:option.id};
 const disk=memory(),v=prior.open(disk);
 v.commit(prior.add(v.data,slot));v.send(current.AreaPlay.request(area,play,check));
 const oldPending=v.current;
 v.send(current.AreaPlay.request(area,oldPending.play,{verb:'confirm'}));
 const oldDone=v.current;
 assert.equal(Object.hasOwn(oldDone.play.rolls.at(-1),'second'),false);
 assert.deepEqual(V.open(disk).current,oldDone);
 assert.deepEqual(await V.restore(await prior.backup(oldDone),undefined,[area]),oldDone);
 const continuing=V.fork(oldPending);
 const next=memory(),now=V.open(next);now.commit(V.add(now.data,slot));
 now.send(P.request(area,play,check));
 const pending=now.current;
 assert.match(pending.play.pending.label,/Exhaustion/);
 assert.equal(pending.play.history.at(-1).checkAt,board.revision);
 const cmd=P.request(area,pending.play,{verb:'confirm'});
 now.send(cmd);
 const completed=now.current,roll=completed.play.rolls.at(-1);
 assert.equal(roll.chosen,Math.min(roll.value,roll.second));
 assert.equal(roll.value,oldDone.play.rolls[0].value);
 const saved=V.open(next);assert.deepEqual(saved.current,completed);
 const gen=saved.revision;saved.send(cmd);assert.equal(saved.revision,gen);
 const priorChoice=V.open(memory());priorChoice.commit(V.add(priorChoice.data,continuing));
 priorChoice.send(P.request(area,continuing.play,{verb:'confirm'}));
 assert.equal(priorChoice.current.play.rolls[0].chosen,roll.chosen);
 assert.throws(()=>prior.open(next),e=>e.newer===true);
 for(const cut of [1,2]){
   const d=memory(),q=V.open(d);
   q.commit(V.add(q.data,pending));
   let writes=0;
   const interrupted=V.open({read:d.read,write(...args){if(++writes>cut)throw Error('power loss');return d.write(...args)}});
   assert.throws(()=>interrupted.send(cmd));
   const restarted=V.open(d);
   assert(restarted.current.reserved);restarted.resumeDraw();
   assert.deepEqual(restarted.current,completed);
 }
 const further=V.advanceBoard(completed,S.step(map,board,{kind:'engage'}));
 assert(further.board.battle);
 assert.deepEqual(await V.restore(await V.backup(further),undefined,[area]),further);
 assert.deepEqual(V.fork(further).play.rolls,completed.play.rolls);
 // Two cancelled previews followed by a completed check on a later revision.
 // Full reconstruction should traverse this tape just once. A separate
 // reconstruction or a single-step caller cannot share its snapshot.
 let repeated=slot;
 for(const action of [check,{verb:'cancel'},check,{verb:'cancel'}]){
   const {play:s,board:b}=repeated;
   repeated={...repeated,play:P.step(area,s,P.request(area,s,action),b)};
 }
 for(const actorId of ['ally','hero']){
   repeated=V.advanceBoard(repeated,S.step(map,repeated.board,{kind:'select',actorId}));
 }
 for(const action of [check,{verb:'confirm'}]){
   const {play:s,board:b}=repeated;
   repeated={...repeated,play:P.step(area,s,P.request(area,s,action),b)};
 }
 const end=repeated.board.revision;
 const played=V.advanceBoard(repeated,S.step(map,repeated.board,{kind:'engage'}));
 const boundaries=played.play.history.map(h=>h.checkAt).filter(Boolean);
 assert.deepEqual(boundaries,[board.revision,board.revision,end,end]);
 const replay=S.replayStep;
 let steps=0;
 try{
   S.replayStep=(...args)=>{steps++;return replay(...args)};
   const before=structuredClone(played);
   const rebuilt=P.reconstruct(area,played.play,played.board);
   assert.deepEqual(rebuilt,played.play);assert.equal(steps,end);
   rebuilt.history[0].action.verb='edited';
   assert.deepEqual(played,before);
   let slow=play;
   for(const h of played.play.history)slow=P.replay(area,slow,h,played.board);
   assert.deepEqual(slow,played.play);
   const cost=boundaries.reduce((n,c)=>n+c,0);
   assert.equal(steps-end,cost);
   const duplicate=structuredClone(played.play);
   duplicate.history.at(-1).id=duplicate.history[0].id;
   assert.throws(()=>P.reconstruct(area,duplicate,played.board),/Repeated history entry/);
   const changed=structuredClone(played.board);
   changed.history[0]={kind:'finish'};
   assert.throws(()=>P.reconstruct(area,played.play,changed));
   console.log('PASS four historical checks at two board revisions. Board steps',cost,'to',end,'identical rolls, detached receipts, repeated ID and changed board refused.');
 }finally{S.replayStep=replay}
 for(const change of [b=>b.play.history.at(-1).checkAt--,b=>delete b.play.history.at(-1).checkAt,
     b=>b.play.history.at(-1).checkAt++,b=>b.play.rolls[0].second=0]){
    const bad=A.copy(further);change(bad);assert.throws(()=>V.inspect(bad,true));
 }
 console.log('PASS actual 0.25 old completed check and pending choice, new two-die decision, preview, two interrupted confirmation phases, one debit and duplicate ignored.');
 console.log('PASS earlier roll retained after a new initiative, cold restore, separate branch, older reader refusal and four changed-receipt refusals.');
}
run().catch(e=>{console.error(e.stack.split('\n').filter(x=>/^    at/.test(x)).slice(0,4).join('\n'));process.exitCode=1});
