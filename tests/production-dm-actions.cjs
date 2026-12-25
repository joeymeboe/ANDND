// Public controller comparisons. No service, device, save or source pack.
'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const runtime=require('../campaign/game-runtime.cjs');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,DMTactics:T,DMLink:L,Characters:C}=runtime;
const {open}=require('../campaign/dm-decisions.cjs');
const map=require('../campaign/square.json');
const lantern=require('../examples/lantern-player.json');
const area=A.read(A.pack({format:1,campaign:'beacon-watch',area:'quay',revision:1,rules:'5e-2014',
  title:'Beacon Watch',entry:'quay',places:[{id:'quay',name:'Watch post',text:'Look around.'}],
  items:[],people:[],routes:[],events:[],facts:[],clock:null,
  encounter:{at:'quay',label:'Explore the watch',map}}));
const play='fe'.repeat(12);
const context=(board,t=T)=>({play,actor:t.owner(board),revision:board.revision});
const slot=board=>({area,board,draft:'',play:P.create(area,{play,seed:board.startSeed,rng:2})});
const view=(s,t=T)=>t.view(map,s,context(s,t)).choices;
const offer=read=>open({mode:'board',read,text:'Inspect the field'});
const tap=(ch,label)=>{
  const c=ch.packet.choices.find(row=>row.label===label);
  assert(c,'Missing typed action '+label);
  return ch.review(JSON.stringify({version:1,nonce:ch.packet.nonce,mode:'board',index:c.index}));
};
const clone=o=>JSON.parse(JSON.stringify(o));
const same=(a,b)=>assert.deepEqual(clone(a),clone(b));
let denied=0,typed=0,isolated=0;
const normal=new Set(),alternate=new Set();
function refuse(fn){assert.throws(fn);denied++}
const step=(s,c,Sq=S)=>Sq.step(map,s,c);
const tactic=(s,intent,Sq=S)=>step(s,{kind:'tactic',actorId:s.battle.pending?.actorId||s.battle.active,intent},Sq);
const act=(s,action,x={},Sq=S)=>tactic(s,{kind:'act',aim:{action,...x}},Sq);
const start=(seed=10804,draft)=>step(S.create(map,seed,draft?.cls??'wizard',draft),{kind:'engage'});
function actual(s){
  const r=clone(s);
  // Direct act and aim/confirm have different numbers of UI operations.
  delete r.history;delete r.revision;
  if(r.battle){
    delete r.battle.sequence;
    for(const roll of r.battle.rolls)delete roll.command;
  }
  return r;
}
function verify(board,label,expected,extra={}){
  const {t=T,s=S,independent=false}=extra,ctx=context(board,t),before=A.canonical(board);
  const row=view(board,t).find(r=>r.label===label);
  assert(row,'Missing controller action '+label);
  const input={choice:row.choice},q=t.propose(map,board,ctx,input);
  assert.equal(q.kind,'proposal');
  assert.equal(q.actor,ctx.actor);
  const declined=t.resolve(map,board,ctx,q,false);
  assert(!declined.accepted);assert.equal(declined.board,board);assert.equal(declined.receipt,null);
  const direct=t.resolve(map,board,ctx,q,true);
  const command=direct.commands[0];
  const id=board.battle?.pending?.kind||command.intent?.aim?.action||command.kind;
  (independent?alternate:normal).add(id);
  same(actual(direct.board),actual(expected));
  const text=t.propose(map,board,ctx,{text:label});
  assert.equal(text.kind,'proposal','Displayed label was not selectable by text: '+label);
  const written=t.resolve(map,board,ctx,text,true);
  same(written.board,direct.board);same(written.receipt,direct.receipt);
  assert.equal(written.evidence.input.text,label);
  assert.equal(t.verify(map,board,ctx,direct.evidence,direct.board),true);
  const replay=direct.commands.reduce((state,c)=>step(state,c,s),board);
  same(replay,direct.board);
  refuse(()=>t.resolve(map,board,ctx,{...q,cost:'No cost'},true));
  refuse(()=>t.resolve(map,board,{...ctx,revision:ctx.revision+1},q,true));
  assert.equal(A.canonical(board),before);
  if(independent){
    const guided=t.propose(map,board,ctx,{guided:{text:'Inspect the field',choice:row.choice,label}});
    const result=t.resolve(map,board,ctx,guided,true);
    same(result.board,direct.board);same(result.receipt,direct.receipt);
    isolated++;
  }else{
    let now=slot(board);
    const ch=offer(()=>now);
    assert(!ch.packet.choices.some(x=>/^(?:confirm|cancel|end turn)$/i.test(x.label)));
    const r=tap(ch,label),aborted=tap(ch,label);
    aborted.cancel();refuse(()=>aborted.confirm());
    assert.deepEqual(r.preview,{actor:ctx.actor,label,mode:'board',cost:row.cost,detail:row.preview});
    const result=r.confirm();
    same(result.board,direct.board);same(result.receipt,direct.receipt);
    assert.equal(result.evidence.input.guided.text,'Inspect the field');
    assert.equal(result.evidence.input.guided.label,label);
    now=V.advanceBoard(now,result.board,result.evidence);
    V.inspect(clone(now),true);
    refuse(()=>r.confirm());refuse(()=>tap(ch,label));
    typed++;
  }
  return direct.board;
}
function unavailable(board,label,t=T){
  const snapshot=A.canonical(board);
  assert(!view(board,t).some(r=>r.label===label));
  assert.equal(t.propose(map,board,context(board,t),{text:label}).kind,'clarify');
  assert.equal(A.canonical(board),snapshot);
  denied++;
}
function roam(){
  const b=S.create(map,10804,'wizard');
  refuse(()=>step(b,{kind:'walk',cell:{q:1,r:4}}));
  unavailable(b,'Move to 1,4');
  unavailable(b,'Move to 3,5');
  const go={kind:'passage',id:'enter'};
  const walk=verify(b,'Go to Watch room',step(b,go));
  let current=slot(b);
  const stale=tap(offer(()=>current),'Go to Watch room');
  refuse(()=>offer(()=>slot(walk)));
  const halt=T.propose(map,walk,context(walk),{text:'Stop'});
  const stop=T.resolve(map,walk,context(walk),halt,true).board;
  assert.equal(stop.arrivals,0);
  same(stop.positions,b.positions);
  refuse(()=>step(stop,{kind:'finish'}));
  const room=step(walk,{kind:'finish'});
  assert.equal(room.arrivals,1);
  const hand=verify(room,'Cast Mage Hand on Amber lens',step(room,{kind:'mage-hand'}));
  assert.equal(hand.itemOwner,'hero');
  same(hand.actors.hero.slots,room.actors.hero.slots);
  unavailable(hand,'Take Amber lens');
  verify(room,'Take Amber lens',step(room,{kind:'take'}));
  verify(room,'Close door to Courtyard',step(room,{kind:'close',id:'leave'}));
  verify(room,'Go to Courtyard',step(room,{kind:'passage',id:'leave'}));
  verify(b,'Go upstairs',step(b,{kind:'passage',id:'ascend'}));
  verify(b,'Move to 0,0',step(b,{kind:'walk',cell:{q:0,r:0}}));
  verify(b,'Engage Dire wolf',step(b,{kind:'engage'}));
  current=slot(stop);refuse(()=>stale.confirm());
  console.log('PASS walking, blocked and occupied cells, interrupted passage, stairs, both door directions, closing, pickup, Mage Hand and engagement');
}
function turns(){
  const w=start();
  const msg=L.task(slot(w),'Go challenge the beast',[area.digest],'tactical');
  assert(!msg.request.choices.some(c=>/End Turn|Move to |\d+,\d+/.test(c.label)));
  assert(view(w).some(c=>c.label==='End Turn'));
  const next=act(w,'end');
  assert.notEqual(T.owner(next),T.owner(w));
  for(const [label,action] of [['Dash','dash'],['Dodge','dodge'],['Disengage','disengage'],['Withdraw','withdraw']])
    verify(w,label,act(w,action));
  const spell=(name,action,x)=>verify(w,'Cast '+name,act(w,action,x));
  spell('Fire Bolt at Dire wolf','fire-bolt',{target:'guardian',slot:0});
  spell('Light','light',{slot:0});
  spell('Ray of Frost at Dire wolf','ray-of-frost',{target:'guardian',slot:0});
  const extra=C.defaults();
  extra.prepared=extra.prepared.map(k=>k==='fireball'?'scorching-ray':k);
  const rays=start(10804,extra);
  verify(rays,'Cast Scorching Ray at Dire wolf (level 2)',
    act(rays,'scorching-ray',{targets:['guardian'],slot:2}));
  spell('Fireball at 3,1 (level 3)','fireball',{cell:{q:3,r:1},slot:3});
  spell('Magic Missile at Dire wolf (level 2)','magic-missile',{slot:2,targets:['guardian']});
  spell('Fly on Rowan (level 3)','fly',{target:'ally',slot:3});
  const misty=spell('Misty Step at 2,1 (level 2)','misty-step',{cell:{q:2,r:1},slot:2});
  unavailable(misty,'Cast Magic Missile at Dire wolf (level 1)');
  unavailable(w,'Cast Misty Step at 3,1 (level 2)');
  refuse(()=>act(w,'misty-step',{cell:{q:3,r:1},slot:2}));
  refuse(()=>act(w,'fire-bolt',{target:'ally',slot:0}));
  refuse(()=>act(w,'invisibility',{targets:['hero','hero'],slot:3}));
  const both={targets:['hero','ally'],slot:3};
  let b=spell('Invisibility on both (level 3)','invisibility',both);
  const resume=s=>{
    for(let i=0;i<12;i++){
      if(s.battle.pending)s=tactic(s,{kind:'react',accept:false});
      else if(T.owner(s)==='hero')return s;
      else if(T.owner(s))s=act(act(s,'dodge'),'end');
      else s=tactic(s,{kind:'auto'});
    }
    assert.fail('No player turn');
  };
  b=resume(act(b,'end'));
  b=resume(act(act(b,'invisibility',both),'end'));
  assert.equal(b.battle.units.hero.slots[2],0);
  unavailable(b,'Cast Invisibility on both (level 3)');
  refuse(()=>act(b,'invisibility',both));
  let current=slot(w);
  const stale=tap(offer(()=>current),'Cast Fly on Rowan (level 3)');
  current=slot(b);refuse(()=>stale.confirm());
  const other=tap(offer(()=>current),'Dash');
  current={...current,play:{...current.play,writer:'chat'}};refuse(()=>other.confirm());
  const hidden=act(step(step(S.create(map,8,'wizard'),{kind:'wait'}),{kind:'engage'}),
    'move',{cell:{q:0,r:5}});
  const concealed=offer(()=>slot(hidden));
  assert(!/guardian|wolf|hp|initiative|slots|effects/i.test(JSON.stringify(concealed.packet)));
  unavailable(hidden,'Cast Fire Bolt at Dire wolf');
  unavailable(hidden,'Cast Fire Bolt at Unknown');
  const f=start(2);
  assert.equal(T.owner(f),'ally');
  unavailable(f,'Attack Dire wolf');refuse(()=>act(f,'strike',{target:'guardian'}));
  const cell={q:3,r:2};
  const near=verify(f,'Move to 3,2',act(f,'move',{cell}));
  refuse(()=>act(f,'move',{cell:{q:1,r:4}}));
  const attack={target:'guardian'};
  const once=verify(near,'Attack Dire wolf',act(near,'strike',attack));
  const twice=verify(once,'Attack Dire wolf',act(once,'strike',attack));
  unavailable(twice,'Attack Dire wolf');
  const surge=verify(twice,'Action Surge',act(twice,'surge'));
  assert.equal(surge.actors.ally.surge,0);
  unavailable(surge,'Action Surge');
  console.log('PASS movement, turn owner, extra attacks, Action Surge, utility, control, multi-target, teleport and area spell, invalid path and targets, depleted slots and changed writer');
}
function reactions(){
  const tie=start(10950);
  verify(tie,'Rowan first',tactic(tie,{kind:'tie',target:'ally'}));
  const guardian=start(8,C.defaults('fighter'));
  refuse(()=>offer(()=>slot(guardian)));
  const pending=tactic(guardian,{kind:'auto'});
  assert.equal(pending.battle.pending.actorId,'ally');
  const cast=verify(pending,'Cast Shield',tactic(pending,{kind:'react',accept:true}));
  assert.equal(cast.actors.ally.slots[0],pending.actors.ally.slots[0]-1);
  assert.equal(cast.battle.units.ally.reaction,false);
  refuse(()=>step(cast,{kind:'tactic',actorId:'ally',intent:{kind:'react',accept:true}}));
  verify(pending,'Pass',tactic(pending,{kind:'react',accept:false}));
  const hurt=tactic(tactic(start(3),{kind:'auto'}),{kind:'react',accept:false});
  const heal=verify(hurt,'Use healing potion on Elara',act(hurt,'potion',{target:'hero'}));
  assert.equal(heal.actors.ally.potions,0);
  assert(heal.actors.hero.hp>hurt.actors.hero.hp);
  let moving=S.create(map,2,'fighter',C.defaults('fighter'));
  for(const c of [{kind:'walk',cell:{q:4,r:2}},{kind:'finish'},{kind:'select',actorId:'ally'},
    {kind:'walk',cell:{q:3,r:3}},{kind:'finish'},{kind:'engage'}])moving=step(moving,c);
  moving=act(moving,'invisibility',{target:'hero',slot:2});
  moving=act(act(moving,'move',{cell:{q:2,r:5}}),'end');
  if(T.owner(moving)==='hero')moving=act(moving,'end');
  const opp=tactic(moving,{kind:'auto'});
  assert.equal(opp.battle.pending.kind,'opportunity');
  verify(opp,'React',tactic(opp,{kind:'react',accept:true}));
  console.log('PASS initiative tie, companion reaction and decline, repeated reaction denied, autonomous phase withheld, opportunity, hidden target and one owned healing charge');
}
function packs(){
  const chosen=cls=>({...C.defaults(cls),skills:cls==='wizard'?['History','Investigation']:['Athletics','Intimidation'],
    custom:{...lantern,options:lantern.options.filter(o=>!o.base||o.base===cls)}});
  const caster=start(10804,chosen('wizard'));
  assert.equal(caster.battle.units.hero.profile.spellAttack,7);
  refuse(()=>L.task(slot(caster),'Go challenge the beast',[area.digest],'tactical'));
  for(const slot of [1,2,3]){
    const spell='pack-lantern-1-gleam';
    const result=verify(caster,'Cast Signal Flare at Dire wolf (level '+slot+')',
      act(caster,spell,{slot,target:'guardian'}));
    assert.equal(result.actors.hero.slots[slot-1],caster.actors.hero.slots[slot-1]-1);
  }
  const martial=start(10804,chosen('fighter'));
  assert.equal(martial.battle.units.hero.profile.secondWind,2);
  verify(martial,'Move to 3,2',act(martial,'move',{cell:{q:3,r:2}}));
  const knockedDown=build=>tactic(step(step(S.create(map,6,'fighter',build),
    {kind:'wait'}),{kind:'engage'}),{kind:'auto'});
  const regular=knockedDown(C.defaults('fighter')),prone=knockedDown(chosen('fighter'));
  const after=verify(regular,'Stand',act(regular,'stand'));
  assert.equal(after.battle.units.hero.move,15);
  assert.equal(regular.revision,prone.revision);
  let sameTurn=slot(regular);
  const prior=tap(offer(()=>sameTurn),'Stand');
  sameTurn=slot(prone);
  refuse(()=>prior.confirm());
  const healed=verify(prone,'Second Wind (+2 HP)',act(prone,'wind'));
  assert.equal(healed.actors.hero.hp,Math.min(martial.actors.hero.hp,
    prone.actors.hero.hp+healed.battle.rolls.at(-1).value+7));
  unavailable(healed,'Second Wind (+2 HP)');
  let aid=start(4,chosen('fighter'));
  for(let n=0;n<3;n++){
    if(n)aid=act(aid,'end');
    aid=tactic(tactic(act(aid,'end'),{kind:'auto'}),{kind:'react',accept:false});
  }
  verify(aid,'Stabilize Elara',act(aid,'stabilize',{target:'ally'}));
  const bad={...C.defaults('pugilist'),custom:{format:'andnd-class-2',id:'pugilist',revision:35,options:[]}};
  refuse(()=>start(10804,bad));
  console.log('PASS public Lantern wizard and fighter builds, bonus spell at every eligible slot, standard standing, enhanced Second Wind, stabilization, same-revision sheet change, custom-board boundary and unreviewed independent class refusal');
  return prone;
}

// No independent pack is loaded, modified or trusted. This isolated fixture
// provides synthetic unit stats at the Characters boundary. The board, movement,
// turn controller, prices and resolver are unchanged application scripts.
function isolatedController(points=4,hp=40){
  const base=C.create(C.defaults('fighter'));
  const hero={...base,cls:'pugilist',name:'Tester',level:6,hp,wind:0,surge:0,
    moxie:points,bloodied:1,fatigue:0,deep:0,tempHp:0};
  const profile={...C.profile(base),cls:'pugilist',name:hero.name,maxHp:40,ac:12,level:6,
    die:8,crit:20,magical:true,maxMoxie:4,counterCost:1,followCost:1,weapon:'Unarmed'};
  const Characters={...C,create:(draft,id)=>id==='hero'?clone(hero):C.create(draft,id),
    profile:a=>a.id==='hero'?clone(profile):C.profile(a)};
  const scripts=['spell-data','spell-practice','tactics-map','tactics','square-map','square','dm-tactics'];
  const src=scripts.map(f=>fs.readFileSync(path.join(__dirname,'..','game',f+'.js'),'utf8')).join('\n;');
  const ctl=vm.runInNewContext(src+'\n;({s:Square,t:DMTactics})',{Area:A,Characters});
  const begin=seed=>step(ctl.s.create(map,seed,'pugilist',C.defaults('pugilist')),{kind:'engage'},ctl.s);
  return {...ctl,begin,independent:true};
}
function independentActions(){
  const api=isolatedController(),{s,t,begin}=api;
  const b=begin(10804);
  const check=(state,label,action,x={})=>verify(state,label,act(state,action,x,s),api);
  const dash='Stick and Move · Dash',shove='Stick and Move · Shove Dire wolf';
  const target={target:'guardian'};
  const move=check(b,dash,'stick');
  assert.equal(move.battle.units.hero.move,60);
  assert.equal(move.actors.hero.moxie,3);
  unavailable(move,'Brace Up',t);
  const braced=check(b,'Brace Up','brace');
  assert.equal(braced.actors.hero.tempHp,braced.battle.rolls.at(-1).value+8);
  assert.equal(check(b,'Dig Deep','dig').actors.hero.deep,10);
  const near=check(b,'Move to 3,2','move',{cell:{q:3,r:2}});
  for(const bad of [dash+' and attack',shove+' then attack','Stick and Move','Dash and Dodge',
    'Stick and Move · Shove','Stick and Move · Dash now'])unavailable(near,bad,t);
  for(const [label,action] of [[shove,'trip'],['Shove prone Dire wolf','shove'],['Grapple Dire wolf','grapple'],
      ['Haymaker Dire wolf','haymaker']])check(near,label,action,target);
  const oneTwo='The Old One-Two Dire wolf';
  unavailable(near,oneTwo,t);
  const hit=check(near,'Attack Dire wolf','strike',target);
  check(hit,'Bonus strike Dire wolf','jab',target);
  check(hit,'Bonus grapple Dire wolf','clinch',target);
  const multi={targets:['guardian']};
  const combo=check(hit,oneTwo,'one-two',multi);
  assert.equal(combo.actors.hero.moxie,3);
  assert.equal(combo.battle.units.hero.bonus,false);
  unavailable(combo,oneTwo,t);
  const out=isolatedController(0),spent=out.begin(10804);
  unavailable(spent,dash,out.t);
  refuse(()=>act(spent,'brace',{},out.s));
  let counter=false,bloodied=false,follow=false;
  const hurt=isolatedController(4,21);
  for(let i=1;i<400&&(!bloodied||!counter);i++){
    const a=hurt.begin(i);
    if(hurt.t.owner(a))continue;
    const battle=tactic(a,{kind:'auto'},hurt.s);
    if(battle.battle?.pending?.kind!=='counter')continue;
    const react=(state,accept)=>tactic(state,{kind:'react',accept},hurt.s);
    if(!counter){
      const block=react(battle,true);
      if(block.battle?.pending?.kind==='return-blow'){
        verify(battle,'Cross Counter',block,hurt);
        verify(block,'Strike back',react(block,true),hurt);
        assert.equal(block.actors.hero.moxie,3);counter=true;
      }
    }
    if(!bloodied){
      const pass=react(battle,false);
      if(pass.battle?.pending?.kind==='bloodied'){
        const gained=verify(pass,'Bloodied but Unbowed',react(pass,true),hurt);
        assert.equal(gained.actors.hero.bloodied,0);bloodied=true;
      }
    }
  }
  for(let seed=10804;seed<11304&&!follow;seed++){
    const fight=begin(seed);
    if(t.owner(fight)!=='hero'||fight.battle.pending)continue;
    const close=act(fight,'move',{cell:{q:3,r:2}},s);
    const first=act(close,'strike',target,s),prior=act(first,'one-two',multi,s);
    if(!prior.battle?.units.hero.follow)continue;
    const last=check(prior,'One, Two, Three, Floor Dire wolf','floor',target);
    assert.equal(last.actors.hero.moxie,2);follow=true;
  }
  assert(counter&&bloodied&&follow);
  console.log('PASS isolated Pugilist action contract, bonus costs, contested targets, exhaustion of points, unique conjunction labels, compound refusals, follow-up, counter, return and bloodied reactions');
}
roam();turns();reactions();
const prone=packs();
independentActions();
function longStride(){
  assert.equal(prone.battle.units.hero.move,35);
  assert(prone.battle.units.hero.prone);
  const snapshot=A.canonical(prone),current=slot(prone),ctx=context(prone);
  const review=tap(offer(()=>current),'Stand');
  const proposal=T.propose(map,prone,ctx,{text:'Stand'});
  assert.equal(review.preview.cost,'Half speed');
  assert.equal(proposal.kind,'proposal');
  let attempt;
  try{attempt=act(prone,'stand')}catch(e){
    assert.match(e.message,/^Invalid encounter state\.$/);
    assert.throws(()=>T.resolve(map,prone,ctx,proposal,true),/not available/);
    assert.throws(()=>review.confirm(),/unavailable/);
    assert.equal(A.canonical(prone),snapshot);
    console.log('KNOWN FAILURE 10-STAND-35. Public Lantern fighter with all compatible options, Beacon seed 6, companion waits, engage, guardian auto, Stand.');
    console.log('Expected legal Stand and whole-foot movement remaining. At 35 ft, half speed leaves 17.5 ft and the integer movement check fails.');
    console.log('Direct controller, local text and typed review all refuse after preview. Prior board intact. Base 30 ft Stand succeeds with 15 ft remaining.');
    console.log('OPEN Game owner. Recheck consistent rounding in speed, eligibility and debit. This failure prevents full action acceptance.');
    process.exitCode=1;
    return;
  }
  const risen=verify(prone,'Stand',attempt);
  assert(!risen.battle.units.hero.prone);
  assert(Number.isInteger(risen.battle.units.hero.move));
  console.log('PASS Long Stride standing after knockdown',prone.battle.units.hero.move,'ft to',risen.battle.units.hero.move,'ft');
}
longStride();
// The linked state suite adds pick-up, counterspell, missile-shield and
// feather-fall. Hidden prompts, automatic turns and End Turn stay local.
const required=[
  'walk','passage','close','take','mage-hand','engage',
  'move','stand','dash','dodge','disengage','withdraw','potion','stabilize',
  'strike','wind','surge','tie','shield','opportunity',
  'fire-bolt','light','ray-of-frost','magic-missile','scorching-ray',
  'fireball','invisibility','fly','misty-step','pack-lantern-1-gleam'
];
const extension=[
  'strike','move','stick','trip','brace','dig','shove','grapple','haymaker',
  'jab','clinch','one-two','floor','counter','return-blow','bloodied'
];
assert.deepEqual(normal,new Set(required));
assert.deepEqual(alternate,new Set(extension));
console.log('PASS public board action IDs',normal.size,[...normal].sort().join(' '));
console.log('PASS synthetic class action IDs',alternate.size,[...alternate].sort().join(' '));
console.log('PASS',typed,'typed controller comparisons,',isolated,'isolated synthetic profile comparisons,',denied,'refusals');
console.log('LIMIT synthetic Pugilist sheet exercises controller choices only. No independent pack, device or hosted ranker. Local custom boards do not export choices.');
console.log('LIMIT direct act comparison omits UI revision, history and roll command numbers. Tap, text and typed paths compare exact boards and receipts including those fields.');
console.log('LIMIT sampled reachable choices on the public Beacon map. No claim for other maps, every target cell or all campaign options.');
for(const f of ['game/dm-tactics.js','game/tactics.js','game/player-content.js','campaign/dm-decisions.cjs','tests/production-dm-actions.cjs']){
  const digest=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',f))).digest('hex');
  console.log('SHA-256',f,digest);
}
