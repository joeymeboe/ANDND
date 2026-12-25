// Exercise the typed adapter against real public controllers, local travel
// clocks and concentration carried between combat and exploration.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,DMTactics:T,Square:S}=require('../campaign/game-runtime.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const {floodgate,journey}=require('../campaign/autoplay-linked.cjs');
const {area:road}=require('./room-layout.cjs');
const play='be'.repeat(12),seed=1832;
const fresh=area=>({area,play:P.create(area,{play,seed,rng:2}),board:null,draft:''});
const offer=(read,mode='story')=>open({read,mode,text:'Inspect a crossing'});
const send=(s,action)=>({...s,play:P.step(s.area,s.play,P.request(s.area,s.play,action),s.board)});
const select=(s,verb,id)=>P.options(s.area,s.play).find(o=>o.verb===verb&&o.id===id);
const clone=structuredClone;
let denied=0;
function refuse(fn){assert.throws(fn);denied++}
function review(c,label){
  const {nonce,version,mode,choices}=c.packet;
  const choice=choices.find(r=>r.label===label);
  assert(choice,'Unavailable choice '+label);
  return c.review(JSON.stringify({version,mode,nonce,index:choice.index}));
}
function stage(s,verb,id){
  const before=A.canonical(s),label=select(s,verb,id).label;
  let calls=0;
  const channel=offer(()=>{calls++;return s});
  assert.equal(calls,1);
  const action=review(channel,label);
  assert.equal(calls,2);
  const command=action.confirm();
  assert.equal(calls,3);
  const opened={...s,play:P.step(s.area,s.play,command)};
  assert.equal(A.canonical(s),before);
  assert.equal(opened.play.pending.label,action.preview.cost);
  assert.deepEqual(opened.play.pending.action,{verb,id});
  assert.equal(opened.play.elapsed,s.play.elapsed);
  assert.equal(opened.play.random,s.play.random);
  assert.deepEqual(opened.play.owners,s.play.owners);
  refuse(()=>action.confirm());
  return V.inspect(clone(opened),true);
}
function travel(){
  let s=fresh(road);
  const selectLeg=()=>offer(()=>s).packet.choices.map(r=>r.label);
  assert(!selectLeg().some(x=>x.includes('Cross the bridge')));
  const tampered=clone(s);tampered.play.known.hero.push('north.found');
  refuse(()=>offer(()=>tampered));
  const forced=clone(s);forced.play.owners['north.ticket']='hero';
  refuse(()=>offer(()=>forced));
  s=send(stage(s,'inspect','north.watch'),{verb:'confirm'});
  const bridge=stage(s,'go','link.1');
  assert.match(bridge.play.pending.label,/walk.*2 minutes.*400 ft/);
  const paused=send(bridge,{verb:'confirm'});
  assert.equal(paused.play.elapsed,60);
  assert.equal(paused.play.trip.left,60);
  assert.equal(paused.play.scheduled.length,2);
  refuse(()=>offer(()=>paused));
  for(const verb of ['resume','return']){
    const replay=V.inspect(clone(paused),true);
    const command=P.request(road,replay.play,{verb,id:'link.1'});
    const end=P.step(road,replay.play,command);
    assert.equal(P.step(road,end,command),end);
    assert.equal(end.elapsed,120);assert.equal(end.trip,null);
    assert.equal(end.scheduled.length,3);
    assert.equal(end.at.hero,verb==='return'?'north.start':'south.start');
    assert.equal(end.at.ally,'north.start');
  }
  const high=send(s,{verb:'go',id:'north.climb'});
  assert(!select(high,'go','link.2'));
  const pass=send(stage(s,'take','north.ticket'),{verb:'confirm'});
  const up=send(stage(pass,'go','north.climb'),{verb:'confirm'});
  const ride=stage(up,'go','link.2');
  assert.match(ride.play.pending.label,/45 seconds.*Spend Pass/);
  assert.equal(send(ride,{verb:'cancel'}).play.owners['north.ticket'],'hero');
  const arrived=send(ride,{verb:'confirm'});
  assert.equal(arrived.play.owners['north.ticket'],null);
  assert.equal(arrived.play.elapsed,45);
  assert.equal(arrived.play.at.hero,'south.porch');
  assert(!P.options(road,arrived.play).some(o=>o.id==='link.2'));
  console.log('PASS one authoritative read per issue, review and confirmation. Forged knowledge and ownership rejected. Timed bridge, two simultaneous events, interruption, resume, return, fare, cancellation and one-way travel.');
}
function resolveBoard(s,label){
  const snapshot=A.canonical(s),map=s.area.encounter.map,b=s.board;
  let reads=0;
  const ch=offer(()=>{reads++;return s},'board');
  assert(!ch.packet.choices.some(x=>/end turn|end focus|end concentration|wait here/i.test(x.label)));
  const picked=review(ch,label);
  assert.equal(reads,2);
  const result=picked.confirm();
  assert.equal(reads,3);
  const ctx={play:s.play.play,actor:T.owner(b),revision:b.revision};
  const written=T.resolve(map,b,ctx,T.propose(map,b,ctx,{text:label}),true);
  assert.deepEqual(result.board,written.board);
  assert.deepEqual(result.receipt,written.receipt);
  const control=result.commands.reduce((x,c)=>S.step(map,x,c),b);
  assert.deepEqual(control,result.board);
  assert.equal(A.canonical(s),snapshot);
  const done=V.advanceBoard(s,result.board,result.evidence);
  refuse(()=>picked.confirm());
  return V.inspect(clone(done),true);
}
function carried(){
  const a=floodgate(),m=a.encounter.map;
  const original={...fresh(a),board:S.step(m,S.create(m,seed,'wizard'),{kind:'engage'})};
  for(const [cast,turns,targets] of [['Cast Invisibility on both (level 3)',599,2],
    ['Cast Fly on Elara (level 3)',99,1]]){
    const paid=resolveBoard(original,cast);
    const outside=resolveBoard(paid,'Withdraw');
    assert.equal(outside.board.actors.hero.slots[2],original.board.actors.hero.slots[2]-1);
    assert.equal(outside.board.concentration.left,turns);
    assert.equal(outside.board.concentration.targets.length,targets);
    assert.equal(outside.board.history.at(-1).carry,1);
    const reenter=offer(()=>outside,'board').packet.choices.find(c=>/^Engage /.test(c.label));
    assert(reenter);
    let now=outside;
    const openProposal=review(offer(()=>now,'board'),reenter.label);
    const tampered=clone(outside);
    tampered.tacticalLog[0].receipt.cost='Free';
    refuse(()=>offer(()=>tampered,'board'));
    now=tampered;
    refuse(()=>openProposal.confirm());
    const altered=clone(outside);
    altered.board.concentration.left++;
    refuse(()=>offer(()=>altered,'board'));
    const normal=resolveBoard(outside,reenter.label);
    assert.equal(normal.board.battle.units.hero.expires,turns+1);
    assert.deepEqual(normal.board.actors.hero.slots,outside.board.actors.hero.slots);
    now=outside;
    const stale=review(offer(()=>now,'board'),reenter.label);
    now=V.advanceBoard(outside,S.step(m,outside.board,{kind:'end-focus'}));
    refuse(()=>stale.confirm());
    const dropped=resolveBoard(now,reenter.label);
    assert.equal(dropped.board.battle.units.hero.focus,'');
    assert.deepEqual(dropped.board.actors.hero.slots,outside.board.actors.hero.slots);
    // Replay the pre-handoff command format on a cold copy. Its saved outcome
    // cannot acquire concentration merely because a newer controller can.
    const legacy=paid.board;
    const old=outside.board.history.slice(legacy.revision).reduce((s,c)=>{
      const {carry,...cmd}=c;
      return S.replayStep(m,s,cmd);
    },legacy);
    assert(!old.concentration);
    assert.deepEqual(old.actors.hero.slots,outside.board.actors.hero.slots);
    S.validate(clone(m),clone(old));
  }
  console.log('PASS two concentration spells matched typed review, label and board controls through withdrawal and re-entry. Local spell dismissal invalidated the review. Altered logs and durations refused. Earlier command format retained its original outcome.');
}
function visibility(){
  const {digest,...base}=clone(require('../game/ferry.json'));
  const map=require('../campaign/square.json');
  const a=A.read(A.pack({...base,encounter:{at:base.entry,label:'Practice',map}}));
  let s={...fresh(a),board:S.create(map,seed,'wizard')};
  const original=offer(()=>s,'board');
  const old=review(original,'Go upstairs');
  const route=P.options(a,s.play).find(o=>o.verb==='go');
  assert(route);
  s=send(s,{verb:'go',id:route.id});
  assert(!P.view(a,s.play).encounter);
  refuse(()=>old.confirm());
  refuse(()=>offer(()=>s,'board'));
  s=send(s,{verb:'switch'});
  const v=P.view(a,s.play);
  assert(v.encounter&&!v.together);
  refuse(()=>offer(()=>s,'board'));
  console.log('PASS earlier board withheld while away from its opening and while the party is split. Old authorization cannot reach a hidden control.');
}
function triggers(){
  const start=(rule,seed=10804)=>{
    const m=structuredClone(require('../campaign/square.json'));
    m.id='tower';m.revision=2;
    if(rule==='pickup'){
      m.item={...m.item,at:[2,4],floor:m.entry};
      m.encounter.pickup=true;
    }else if(rule==='fall'){
      const f=m.floors[0];
      f.heights=f.rows.map(row=>Array(row.length).fill(0));
      f.heights[5][2]=20;
    }else{
      m.encounter.template='rune-armor';
      if(rule==='surprised')m.encounter.surprised=['hero'];
      if(rule==='silence')m.floors[0].silence=[m.start.hero];
    }
    const {digest,...base}=clone(require('../game/ferry.json'));
    const area=A.read(A.pack({...base,encounter:{at:base.entry,label:'Practice',map:m}}));
    return {area,play:P.create(area,{play,seed,rng:2}),draft:'',
      board:S.step(m,S.create(m,seed,'wizard'),{kind:'engage'})};
  };
  function auto(s){
    refuse(()=>offer(()=>s,'board'));
    const b=S.step(s.area.encounter.map,s.board,{kind:'tactic',actorId:'guardian',intent:{kind:'auto'}});
    return V.advanceBoard(s,b);
  }
  function prompt(s,key,label,cost){
    const p=s.board.battle.pending;
    assert.equal(p.kind,key);
    let now=s;
    const ch=offer(()=>now,'board');
    assert.deepEqual(ch.packet.choices.map(c=>c.label),[label,'Pass']);
    const live=review(ch,label);
    assert.equal(live.preview.cost,cost);
    assert.equal(live.preview.actor,p.actorId);
    const yes=resolveBoard(s,label),no=resolveBoard(s,'Pass');
    const slot=p.slot-1,amount=x=>x.board.actors[p.actorId].slots[slot];
    assert.equal(amount(yes),amount(s)-1);
    assert.equal(amount(no),amount(s));
    const direct=accept=>S.step(s.area.encounter.map,s.board,
      {kind:'tactic',actorId:p.actorId,intent:{kind:'react',accept}});
    assert.deepEqual(yes.board,direct(true));
    assert.deepEqual(no.board,direct(false));
    now=no;
    refuse(()=>live.confirm());
    return [yes,no];
  }
  const ledge=start('fall');
  const preview=review(offer(()=>ledge,'board'),'Move to 2,4');
  assert.match(preview.preview.detail,/Drop 20 ft.*2d6/);
  const falling=resolveBoard(ledge,'Move to 2,4');
  const [safe,landed]=prompt(falling,'feather-fall','Cast Feather Fall','Reaction · Level 1 slot');
  assert.equal(safe.board.actors.hero.hp,ledge.board.actors.hero.hp);
  assert(!safe.board.battle.units.hero.prone);
  assert(landed.board.actors.hero.hp<safe.board.actors.hero.hp&&landed.board.battle.units.hero.prone);
  const missile=auto(start('missile',3));
  const [blocked,released]=prompt(missile,'counterspell','Cast Counterspell','Reaction · Level 3 slot');
  const [shield,hit]=prompt(released,'missile-shield','Cast Shield','Reaction · Level 1 slot');
  assert.equal(blocked.board.actors.hero.hp,shield.board.actors.hero.hp);
  assert(hit.board.actors.hero.hp<shield.board.actors.hero.hp);
  const damage=hit.board.battle.rolls.filter(r=>r.kind==='magic-missile');
  assert.equal(damage.length,1);
  assert.equal(shield.board.actors.hero.hp-hit.board.actors.hero.hp,3*(damage[0].value+1));
  const caught=auto(start('surprised',3));
  assert(!caught.board.battle.pending&&!caught.board.battle.units.hero.reaction);
  assert.equal(caught.board.actors.hero.hp,hit.board.actors.hero.hp);
  const quiet=start('silence');
  assert(!offer(()=>quiet,'board').packet.choices.some(c=>c.label.startsWith('Cast ')));
  const response=auto(start('silence',3));
  const [interrupted,unshielded]=prompt(response,'counterspell','Cast Counterspell','Reaction · Level 3 slot');
  assert.equal(interrupted.board.actors.hero.hp,blocked.board.actors.hero.hp);
  assert(!unshielded.board.battle.pending);
  assert.equal(unshielded.board.actors.hero.hp,hit.board.actors.hero.hp);
  const original=start('pickup');
  const take=review(offer(()=>original,'board'),'Take Amber lens');
  assert.equal(take.preview.cost,'Free interaction');
  const taken=resolveBoard(original,'Take Amber lens');
  assert.equal(taken.board.itemOwner,'hero');
  assert.equal(taken.board.battle.loot,null);
  assert.deepEqual(taken.board.battle.units.hero,original.board.battle.units.hero);
  assert(!offer(()=>taken,'board').packet.choices.some(c=>c.label==='Take Amber lens'));
  refuse(()=>S.step(taken.area.encounter.map,taken.board,{kind:'tactic',actorId:'hero',
    intent:{kind:'act',aim:{action:'pick-up'}}}));
  console.log('PASS confirmed 20 ft drop with rescue or fall, counterspell, missile shield, two declines, surprise, adjacent combat pickup and repeated pickup refusal. Compared slots, hit points, actors and recovered decisions.');
  console.log('PASS silence withheld verbal spells and shield without suppressing an eligible somatic counter.');
}
function linked(){
  // Obtain the independent route only through public direct controls.
  const checkpoints=[];
  const direct=journey(7,{observe(slot,action){checkpoints.push({slot,action})}});
  const first=checkpoints[0].slot,area=first.area,m=area.encounter.map;
  let s={area,play:P.create(area,{play:first.play.play,seed:7,rng:2}),board:null,draft:''};
  const labels=['Engage Dire wolf','Move to 3,2','Attack Dire wolf','Attack Dire wolf',
    'Cast Magic Missile at Dire wolf (level 3)','Go to Gear room','Take Brass crank','Go upstairs',
    'Engage Armor','Cast Magic Missile at Armor (level 3)','Move to 6,3','Attack Armor',
    'Attack Armor','Go downstairs','Go to Wharf'];
  let reviews=0;
  const state=({history,revision,...body})=>body;
  function storyState(slot){
    const p=state(clone(slot.play));
    if(p.encounter?.revision){
      assert.equal(p.encounter.revision,slot.board.completedAt);
      delete p.encounter.revision;
    }
    return p;
  }
  function comparable(b){
    if(!b)return null;
    const value=state(clone(b));
    if(value.completedAt){
      assert.equal(value.completedAt,b.revision);
      value.completedAt=true;
    }
    if(value.battle){
      // The direct player selects a strike target in one tap. The proposal
      // opens Strike and then selects that target before confirmation.
      delete value.battle.sequence;
      for(const r of value.battle.rolls)delete r.command;
    }
    return value;
  }
  const apply=(slot,action)=>({...slot,play:P.step(area,slot.play,P.request(area,slot.play,action),slot.board)});
  const restore=slot=>V.inspect(JSON.parse(JSON.stringify(slot)),true);
  for(let i=0;i<checkpoints.length;i++){
    const {action:a}=checkpoints[i];
    if(a.verb){
      if(['talk','finish'].includes(a.verb)&&!s.play.ending){
        s=stage(s,a.verb,a.id);
        if(a.verb==='talk')s=apply(s,{verb:'confirm'});
      }else s=apply(s,a);
    }else if(a.kind==='open'){
      s={...s,board:S.create(m,s.play.seed,'wizard')};
    }else if(a.kind==='return'){
      assert(s.play.cleared);
      refuse(()=>offer(()=>s,'board'));
    }else if(a.kind==='finish'||['act','auto'].includes(a.intent?.kind)){
      if(a.intent?.kind==='auto')refuse(()=>offer(()=>s,'board'));
      s=V.advanceBoard(s,S.step(m,s.board,a));
    }else{
      s=resolveBoard(s,labels[reviews++]);
      if(a.intent?.kind==='aim'){
        while(checkpoints[i].action.intent?.kind==='aim')i++;
        assert.equal(checkpoints[i].action.intent.kind,'confirm');
      }
    }
    const expected=checkpoints[i].slot;
    s=restore(s);
    assert.deepEqual(comparable(s.board),comparable(expected.board));
    assert.deepEqual(storyState(s),storyState(expected));
  }
  assert.equal(reviews,labels.length);
  assert.equal(s.tacticalLog.length,reviews);
  assert.equal(s.play.history.filter(h=>h.action.verb==='victory').length,1);
  assert.equal(s.play.history.at(-1).line,direct.slot.play.history.at(-1).line);
  assert.equal(s.play.ending,'market');
  refuse(()=>offer(()=>s));
  console.log('PASS linked public route with',reviews,'reviewed board operations and two battles. Gameplay matched direct controls, ignoring UI history and command counters. Exact typed replay, unique victory, witness response and ending checked after per-step restore.');
}
function witnesses(){
  let s;
  const run=journey(13,{fallenCarrier:true,observe(slot,a){if(a.kind==='return')s=slot}});
  assert(s.play.lostAlly&&s.play.cleared&&s.board.actors.ally.dead);
  assert.equal(s.board.itemOwner,'hero');
  const known=clone(s.play.known.ally);
  const visible=offer(()=>s).packet.choices;
  assert(!visible.some(o=>/Rowan/.test(o.label)));
  s=send(stage(s,'talk','ivo'),{verb:'confirm'});
  const before=stage(s,'finish','market');
  const command=P.request(s.area,before.play,{verb:'confirm'});
  assert.equal(command.action.version,2);
  const live=P.step(s.area,before.play,command,s.board);
  const legacy=P.replay(s.area,before.play,{id:command.id,action:{verb:'confirm'}},s.board);
  for(const p of [live,legacy]){
    assert.equal(p.ending,run.slot.play.ending);
    assert.deepEqual(p.known.ally,known);
    V.inspect({...s,play:p},true);
  }
  assert.deepEqual(live.history.at(-1).audience,['hero']);
  assert.deepEqual(legacy.history.at(-1).audience,['hero','ally']);
  assert.equal(live.history.filter(h=>h.action.verb==='loss').length,1);
  assert.equal(live.history.filter(h=>h.action.verb==='victory').length,1);
  refuse(()=>offer(()=>({...s,play:live})));
  console.log('PASS companion loss, sole surviving witness and no private transfer. Prior audience receipts retained. Loss and victory applied once before the reviewed ending.');
}
travel();carried();visibility();triggers();linked();witnesses();
console.log('PASS',denied,'authority and replay refusals.');
