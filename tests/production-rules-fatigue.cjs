// Local reviewed trial on stdin. Only disclose counts and the public
// reproduction steps. Every actor, board and receipt is disposable.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,Characters:C,Square:S,DMTactics:D,createTactics}=
  require('../campaign/game-runtime.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const rules=require('../campaign/production-rules.cjs').createRules(C);
const map=require('../campaign/square.json');
const area=A.read(A.pack({format:1,campaign:'beacon-watch',area:'quay',revision:1,rules:'5e-2014',
  title:'Beacon Watch',entry:'quay',places:[{id:'quay',name:'Watch post',text:'Look around.'}],
  items:[],people:[],routes:[],events:[],facts:[],clock:null,
  encounter:{at:'quay',label:'Explore the watch',map}}));
const seed=10804,play='24'.repeat(12);
const step=(s,c)=>S.step(map,s,c);
const tactic=(s,intent)=>step(s,{kind:'tactic',actorId:s.battle.pending?.actorId||s.battle.active,intent});
const act=(s,action)=>tactic(s,{kind:'act',aim:{action}});
let stage='admission',gaps=0;
function exhaust(draft){
  stage='ordinary combat';
  let b=step(step(S.create(map,seed,draft.cls,draft),{kind:'wait'}),{kind:'engage'});
  for(let turn=0;turn<70&&b.battle;turn++){
    if(b.battle.pending)b=tactic(b,{kind:'react',accept:true});
    else if(!D.owner(b))b=tactic(b,{kind:'auto'});
    else if(b.actors.hero.fatigue){
      assert.equal(b.actors.hero.fatigue,1);
      return S.validate(map,act(b,'withdraw'));
    }else{
      if(!b.actors.hero.deep)b=act(b,'dig');
      if(b.battle.units.hero.prone)b=act(b,'stand');
      b=act(act(b,'dodge'),'end');
    }
  }
  assert.fail('No exhaustion');
}
function verify(actor,kind,dice,command,check){
  const event={kind,command},mod=(score)=>Math.floor((score-10)/2);
  const add=kind==='initiative'?mod(actor.scores.dex):mod(actor.scores.wis)+
    (C.profile(actor).trained.includes('Medicine')?3:0);
  const pair=[18,3].map(value=>({command,kind,actorId:actor.id,value,sides:20}));
  for(const order of [pair,pair.slice().reverse()]){
    const r=rules.battle(actor,event,order);
    assert.equal(r.modifier,add);
    assert.equal(r.selected,3);
    assert.equal(r.total,3+add);
  }
  assert.throws(()=>rules.battle(actor,event,[pair[0]]));
  assert.throws(()=>rules.battle(actor,event,pair.concat(pair[0])));
  assert.throws(()=>rules.battle(actor,event,[pair[0],{...pair[1],command:command+1}]));
  assert.throws(()=>rules.battle(actor,event,[pair[0],{...pair[1],actorId:'other'}]));
  if(dice.length===1){
    assert.throws(()=>rules.battle(actor,event,dice));
    gaps++;
    console.log('OPEN Game 03 ·',kind,'received one d20 for a fatigued actor. Two required. The shared checker refused the receipt.');
    return false;
  }
  const result=rules.battle(actor,event,dice);
  check(result);
  console.log('PASS Game 03 ·',kind,'used both dice and the lower face.');
  return true;
}
function reentry(s){
  stage='verified withdrawal and return';
  const slot={area,play:P.create(area,{play,seed,rng:2}),draft:'',board:s};
  const prior=A.canonical(slot);
  V.inspect(structuredClone(slot),true);
  const next=S.validate(map,step(s,{kind:'engage'})),b=next.battle;
  const dice=b.rolls.filter(d=>d.kind==='initiative'&&d.actorId==='hero');
  const ok=verify(s.actors.hero,'initiative',dice,1,r=>assert.equal(r.total,b.units.hero.initiative));
  const ch=open({mode:'board',read:()=>slot,text:'Inspect the field'});
  const {mode,nonce,version,choices}=ch.packet;
  const index=choices.find(c=>c.label==='Engage Dire wolf').index;
  const proposal=ch.review(JSON.stringify({mode,nonce,version,index}));
  if(ok)assert.deepEqual(proposal.confirm().board,next);
  else assert.throws(()=>proposal.confirm(),/unavailable/);
  assert.throws(()=>proposal.confirm());
  assert.equal(A.canonical(slot),prior);
  console.log('PASS Beacon seed 10804 · solo fight through exhaustion, withdraw, attempt return. Typed confirmation enforced the receipt. Original state and prior history remained intact.');
}
function stabilize(draft){
  stage='separate stabilization fixture';
  // The low-HP companion is a fresh controller input, never a forged save.
  const empty=S.create(map,seed,draft.cls,draft);
  const hero={...empty.actors.hero,fatigue:1},ally={...empty.actors.ally,hp:1};
  const s={...empty,seed:1,actors:{hero,ally},positions:{hero:{q:3,r:4},ally:{q:3,r:3}}};
  const T=createTactics(S.map(map).adapter(s));
  let b=T.create(s,s.floor,{guardian:s.foe.hp});
  for(let n=0;n<13&&!b.result;n++){
    const aim={action:'stabilize',target:'ally'};
    if(b.pending)b=T.step(b,b.pending.actorId,b.pending.kind==='tie'?
      {kind:'tie',target:'hero'}:{kind:'react',accept:false});
    else if(b.active==='guardian'||!b.units[b.active].hp)b=T.step(b,b.active,{kind:'auto'});
    else if(b.active==='hero'&&!T.preview(b,aim).reason){
      const done=T.step(b,b.active,{kind:'act',aim});
      verify(hero,'medicine',done.rolls.filter(r=>r.kind==='medicine'),done.sequence,
        r=>assert.equal(r.success,done.units.ally.stable));
      return;
    }else b=T.step(b,b.active,{kind:'act',aim:{action:'end'}});
  }
  assert.fail('Missing prompt');
}
function randomSequence(seed,rolls){
  // Use exact integer arithmetic independent of the controller's Math.imul.
  let state=BigInt(seed);
  for(const r of rolls){
    state=(1664525n*state+1013904223n)&0xffffffffn;
    assert.equal(r.value,1+Number((state*BigInt(r.sides))>>32n));
  }
  return Number(state);
}
function compareFormats(board,kind,label){
  stage=kind+' version check';
  const ctx={play,actor:D.owner(board),revision:board.revision};
  const proposal=D.propose(map,board,ctx,{text:label});
  assert.equal(proposal.kind,'proposal');
  const slot={area,board,play:P.create(area,{play,seed,rng:2}),draft:''};
  const before=A.canonical(slot);
  const modern=D.resolve(map,board,ctx,proposal,true);
  const channel=open({mode:'board',read:()=>slot,text:'Inspect the field'});
  const {version,mode,nonce,choices}=channel.packet;
  const index=choices.find(r=>r.label===label).index;
  const typed=channel.review(JSON.stringify({version,mode,nonce,index})).confirm();
  assert.deepEqual(typed.board,modern.board);
  assert.deepEqual(typed.receipt,modern.receipt);
  const oldCommands=[...board.history,...modern.commands];
  const old=D.resolve(map,board,ctx,proposal,true,oldCommands);
  assert.deepEqual(old.board,modern.commands.reduce((b,cmd)=>S.replayStep(map,b,cmd),board));
  assert.equal(modern.board.history.at(-1)[kind],2);
  assert(!Object.hasOwn(old.board.history.at(-1),kind));
  assert.equal(modern.receipt.draws,old.receipt.draws+1);
  for(const value of [old,modern]){
    const next=value.board,b=next.battle;
    const rolls=b.rolls.slice(board.battle?.rolls.length||0);
    const dice=rolls.filter(r=>r.kind===kind&&r.actorId==='hero');
    assert.equal(dice.length,value===modern?2:1);
    assert.equal(randomSequence(board.seed,rolls),next.seed);
    assert.equal(next.seed,b.seed);
    assert.equal(randomSequence(b.initialSeed,b.rolls),b.seed);
    assert.equal(value.receipt.draws,rolls.length);
    const unit=b.units.hero;
    if(kind==='initiative'){
      const modifier=Math.floor((next.actors.hero.scores.dex-10)/2);
      assert.equal(unit.initiative,Math.min(...dice.map(r=>r.value))+modifier);
    }else{
      const modifier=C.skill(next.actors.hero,'Medicine');
      assert.equal(b.units.ally.stable,Math.min(...dice.map(r=>r.value))+modifier>=10);
    }
    stage=kind+' cold replay';
    const saved={...slot,board:next,tacticalLog:[value.evidence]};
    const restored=V.inspect(structuredClone(saved),true);
    assert.deepEqual(restored,saved);
    assert.deepEqual(D.resolve(map,board,ctx,proposal,true,restored.board.history),value);
    for(const change of [
      r=>r.board.history.at(-1)[kind]=99,
      r=>{
        if(value===old)r.board.history.at(-1)[kind]=2;
        else delete r.board.history.at(-1)[kind];
      },
      r=>r.board.seed^=1,
      r=>r.board.battle.rolls.at(-1).value=0,
      r=>r.tacticalLog[0].receipt.draws++
    ]){
      const fake=structuredClone(saved);change(fake);
      assert.throws(()=>V.inspect(fake,true));
    }
  }
  assert.equal(A.canonical(slot),before);
  const marked={...modern.commands[0],[kind]:2};
  assert.throws(()=>step(board,marked));
  assert.throws(()=>S.replayStep(map,board,{...modern.commands[0],[kind]:0}));
  if(kind==='medicine')assert.throws(()=>S.replayStep(map,board,marked));
  return modern.board;
}
function fullRoute(withdrawn){
  stage='regroup and approach';
  const together=step(withdrawn,{kind:'join'});
  const move=step(together,{kind:'walk',cell:{q:4,r:5}});
  const start=step(move,{kind:'finish'});
  let b=compareFormats(start,'initiative','Engage Dire wolf');
  stage='ordinary ally rescue';
  const aim={action:'stabilize',target:'ally'};
  for(let n=0;n<100&&b.battle;n++){
    const p=b.battle.pending;
    if(p)b=tactic(b,p.kind==='tie'?{kind:'tie',target:'hero'}:{kind:'react',accept:false});
    else if(!D.owner(b))b=tactic(b,{kind:'auto'});
    else if(D.owner(b)==='hero'&&!b.actors.ally.hp&&!b.actors.ally.dead){
      const T=createTactics(S.map(map).adapter(b));
      if(!T.preview(b.battle,aim).reason){
        const done=compareFormats(b,'medicine','Stabilize '+b.actors.ally.name);
        const direct=tactic(b,{kind:'act',aim});
        assert.equal(direct.history.at(-1).medicine,2);
        assert.equal(direct.seed,done.seed);
        assert.deepEqual(direct.actors,done.actors);
        assert.deepEqual(direct.battle.units,done.battle.units);
        console.log('PASS validated full party route, typed engagement, confirmed and direct first aid. Prior and revised command formats restored for both rolls. Verified d20 order, every combat draw and exact next random state. Invalid markers, seed, faces and receipt edits refused.');
        return;
      }
      b=act(b,'end');
    }else if(D.owner(b)==='hero')b=act(act(b,'dodge'),'end');
    else b=act(b,'end');
  }
  assert.fail('No first aid');
}
try{
  const pack=A.parse(fs.readFileSync(0,'utf8'),65536,8),draft=C.defaults(pack.id,pack);
  const original=A.canonical(pack);
  assert.equal(pack.format,'andnd-class-2');
  const withdrawn=exhaust(draft);
  reentry(withdrawn);
  stabilize(draft);
  if(!gaps)fullRoute(withdrawn);
  assert.equal(A.canonical(pack),original);
  console.log('PASS shared checks for both orders, wrong count, command and actor. Additional isolated first aid fixture. No private save was opened.');
  if(gaps){
    console.log('FAIL',gaps,'combat comparisons. Preserve prior histories when revising the controller.');
    process.exitCode=1;
  }
}catch{
  console.error('FAIL trial during',stage);
  process.exitCode=1;
}
