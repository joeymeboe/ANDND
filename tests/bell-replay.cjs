// Isolated storage and fresh JS realms, with the same board, dice, spells and
// quest modules as the phone. No production save is read or modified.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const source=['renderer','navigation','spell-data','spell-practice','combat','wolf-rules',
  'wolf-duel','bell-save','bell-quest','bell-ui'].map(name=>
  fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8')).join('\n;\n');
const json=a=>JSON.parse(JSON.stringify(a));
function runtime(localStorage=fixture().storage,BellDisk){
  const game={steps:[]};
  return vm.runInNewContext(source+
    '\n;({S:BellSave,Q:BellQuest,R:WolfRules,W:WolfDuel,P:SpellPractice,encounter,Bell,game})',
    {localStorage,BellDisk,game,story:0,hero:{},paused:'',updatePlan(){},el:()=>({remove(){}}),toast(){},
      afterWalk:null,faceMara(){},stopMoving(){},closePanel(){},showBoard(b){game.battle=b},panel(){},button(){}});
}
const {S,Q,R,W,P,encounter}=runtime();
const initial=(story=0)=>Q.create({story},P.initial(),546);
function fixture(){
  const data=new Map();
  const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
  return {storage,data};
}
function request(state,kind,props={}){
  return {kind,...props,run:state.run,revision:state.revision,id:state.run+':'+state.revision};
}
function step(state,kind,props){
  return Q.step(state,request(state,kind,props));
}
function freshBoard(s){
  const {storage}=fixture();
  S.save(storage,null,{...s,revision:0,receipts:[]});
  const x=runtime(storage);
  x.Bell.boot();
  assert(!x.Bell.failed);
  const b=encounter();b.quest=true;
  x.W.setup(b);
  return b;
}
function fight(s){
  return step(step(s,'choice'),'fight',{battle:W.snapshot(freshBoard(s))});
}
function board(s){
  const b=encounter();b.quest=true;
  return W.restore(b,s.battle);
}
function decision(s,model=Q) {
  const {run,revision,scene,story,topic,player,walk,hp,foe,book,battle,seed,encounter,
    route,withdrawals,journal,maraKnows,result,log,rolls,receipts}=s;
  return json({run,revision,scene,story,topic,player,walk,hp,foe,book,battle,seed,encounter,
    route,withdrawals,journal,maraKnows,result,log,rolls,receipts,options:model.choices(s)});
}

test('four old story values import once, preserving legacy keys and inventing no encounter',()=>{
  for(let story=0;story<=3;story++){
    const {storage,data}=fixture();
    const player={x:1,y:1,yaw:0};
    const legacy={version:2,story,player,mode:'tap',prefs:{street:{angle:1,pitch:.8,zoom:1.1}}};
    const book=P.initial();
    book.sort='recent';book.filters.action=['Bonus action'];P.cast(book,'misty-step',2);
    data.set('briarwick.demo.1',JSON.stringify(legacy));
    data.set('briarwick.hud.v1','saved positions');
    data.set('andnd.lantern.v1.0','practice only');
    data.set(R.key,JSON.stringify(book));
    const original=[...data];
    const migrate=()=>Q.create(JSON.parse(data.get('briarwick.demo.1')),P.read(data.get(R.key)),18);
    assert.throws(()=>S.save({...storage,setItem(){throw Error('denied')}},null,migrate()),/denied/);
    assert.equal(S.load(storage),null);
    const first=S.save(storage,null,migrate());
    const second=S.load(storage);
    assert.deepEqual(second,first);
    const s=second.state;
    assert.deepEqual([s.story,s.journal.length,s.maraKnows,s.route,s.encounter,json(s.player)],
      [story,story+1,story===3,story>=2?'unknown':'guarded',0,player]);
    assert.deepEqual(json(s.book),{...json(book),slots:[4,3,2]});
    for(const [k,v] of original)assert.equal(data.get(k),v);
  }
});

test('either generation can fail, be torn or lose its acknowledgement',()=>{
  const {storage,data}=fixture();
  let previous=S.save(storage,null,initial());
  for(const kind of ['talk','accept','choice','leave']){
    const next=step(previous.state,kind);
    assert.throws(()=>S.save({...storage,setItem(){throw Error('out of space')}},previous,next),/space/);
    assert.deepEqual(S.load(storage).state,previous.state);
    assert.throws(()=>S.save({...storage,setItem(k,v){data.set(k,v.slice(0,10))}},previous,next),/verified/);
    const recovered=S.load(storage);
    assert(recovered.recovered);
    assert.deepEqual(recovered.state,previous.state);
    assert.throws(()=>S.save({...storage,setItem(k,v){data.set(k,v);throw Error('stopped')}},previous,next),/stopped/);
    const readback=S.load(storage);
    assert.deepEqual(readback.state,next);
    assert.deepEqual(S.save(storage,previous,next),readback);
    assert.throws(()=>S.save(storage,previous,previous.state),/changed/);
    previous=readback;
  }
  data.set(S.key+'.0','damaged');data.set(S.key+'.1','also damaged');
  const before=[...data];
  assert.throws(()=>S.load(storage),/preserved/);
  assert.throws(()=>S.save(storage,null,initial()),/preserved/);
  assert.deepEqual([...data],before);
});

test('reject stale revisions, changed requests, unconfirmed restarts and cross-run replay',()=>{
  const a=initial(), cmd=request(a,'talk');
  const b=Q.step(a,cmd);
  assert.strictEqual(Q.step(b,cmd),b);
  assert.throws(()=>Q.step(b,{...cmd,kind:'ask'}),/reused/);
  assert.throws(()=>Q.step(b,{...cmd,id:'late'}),/out of date/);
  const c=step(b,'leave');
  assert.throws(()=>step(c,'restart'),/Confirm/);
  const reset=request(c,'restart',{confirmed:true,seed:a.seed});
  const d=Q.step(c,reset);
  assert.notEqual(d.run,c.run);
  assert.equal(d.revision,c.revision+1);
  assert.strictEqual(Q.step(d,reset),d);
  assert.throws(()=>Q.step(d,cmd),/out of date/);
});

test('legal scene transitions guard acceptance, discovery, reporting and re-entry',()=>{
  const a=initial(), b=step(a,'talk'), c=step(b,'ask',{topic:'when'});
  assert.equal(c.topic,'when');
  assert.equal(step(c,'leave').story,0);
  const d=step(c,'accept'), e=step(d,'choice'), f=step(e,'leave');
  assert.equal(f.story,1);
  assert.deepEqual(f.journal,d.journal);
  const states=[
    [a,'talk walk restart'],[b,'ask accept leave'],[d,'talk walk choice restart'],
    [e,'fight bypass leave'],[step(d,'talk'),'ask choice leave'],
    [step(initial(2),'talk'),'report leave'],[step(initial(3),'talk'),'leave']
  ];
  for(const [s,legal] of states){
    assert.equal(Q.choices(s).join(' '),legal);
    for(const kind of 'talk walk restart ask accept choice leave fight bypass battle settle report ack'.split(' ')){
      if(!Q.choices(s).includes(kind))assert.throws(()=>step(s,kind),/available/);
    }
  }
  assert.throws(()=>step(b,'report'),/available/);
  assert.throws(()=>step(e,'settle',{result:'victory'}),/available/);
});

const bypassStart={turn:1,budget:6,current:[0,-2],route:[],pins:[],locked:0};
function detour(s){
  return step(step(s,'choice'),'bypass',{battle:bypassStart});
}
function nearGoal(s){
  const b=encounter(), route=b.find(b.current,b.goal).map(c=>[c.q,c.r]);
  return step(s,'battle',{battle:{...bypassStart,route}});
}
function cast(s){
  const b=board(s), spell=P.get('magic-missile');
  b.duel.aim=null;
  assert(R.cast(b,spell,1,b.wolf,R.roller(b,'cast')));
  return step(s,'battle',{battle:W.snapshot(b)});
}

test('reject invalid versions, resources, mixed scenes and impossible cells',()=>{
  const street=initial(), duel=fight(initial(1)), bypass=detour(initial(1));
  for(const invalid of [
    {...street,version:99},{...street,hp:33},{...street,seed:-1},
    {...street,rolls:[{command:1,kind:'cast',sides:4,value:5}]},
    {...street,player:{x:999,y:0,yaw:0}},{...street,maraKnows:true},
    {...street,book:{...street.book,slots:[5,3,2]}},
    {...duel,scene:'street'},{...duel,hp:15},
    {...duel,battle:{...duel.battle,wolf:[999,0]}},
    {...bypass,battle:{...bypass.battle,current:[0,0]}}
  ])assert.throws(()=>S.validate(invalid));
  assert.throws(()=>step(bypass,'settle',{result:'bypass'}),/blocked/);
  assert.throws(()=>step(duel,'settle',{result:'victory'}),/blocked/);
});

test('replay comparison catches roll, cost, witness, position and option changes',()=>{
  const s=cast(fight(initial(1)));
  const expected=decision(s);
  assert.deepEqual(decision({...s,animationTime:999}),expected);
  for(const mutate of [
    x=>x.battle.duel.rolls[0].value++,
    x=>x.book.slots[0]--,
    x=>x.maraKnows=true,
    x=>x.battle.current[0]++,
    x=>x.options.pop()
  ]){
    const actual=decision(s);
    mutate(actual);
    assert.notDeepEqual(actual,expected);
  }
});

// Run the decision against loaded state in a fresh JS realm, then test an
// interruption on both sides of setItem, with duplicate delivery of the command.
function checkpoint(from,kind,props){
  const cmd=request(from,kind,props);
  const clean=Q.step(from,cmd);
  const {storage,data}=fixture();
  const body=JSON.stringify(from);
  data.set(S.key+'.'+from.revision%2,JSON.stringify({body,sum:S.digest(body)}));
  const x=runtime(storage), before=x.S.load(storage);
  const resumed=x.Q.step(before.state,cmd);
  assert.deepEqual(decision(resumed,x.Q),decision(clean));
  const stopped={...storage,setItem(){throw Error('stop before write')}};
  assert.throws(()=>x.S.save(stopped,before,resumed),/before write/);
  assert.deepEqual(decision(S.load(storage).state),decision(from));
  const lost={...storage,setItem(k,v){data.set(k,v);throw Error('stop after write')}};
  assert.throws(()=>x.S.save(lost,before,resumed),/after write/);
  const reloaded=S.load(storage).state;
  assert.strictEqual(Q.step(reloaded,cmd),reloaded);
  assert.deepEqual(decision(reloaded),decision(clean));
  return reloaded;
}

test('walk, promise, return, detour, delayed report and witness memory recover on either side of a write',()=>{
  const player={x:-1,y:-.5,yaw:0};
  let s=checkpoint(initial(),'walk',{player,walk:{talk:true,path:[{x:1,y:1}]}});
  assert(s.walk.talk);
  s=checkpoint(s,'talk');
  assert.equal(s.walk,null);
  s=checkpoint(s,'ask',{topic:'when'});
  s=checkpoint(s,'accept');
  s=checkpoint(s,'choice');
  s=checkpoint(s,'leave');
  s=checkpoint(s,'talk');
  s=checkpoint(s,'choice');
  s=checkpoint(s,'bypass',{battle:bypassStart});
  const b=encounter(), path=b.find(b.current,b.goal).map(c=>[c.q,c.r]);
  const halfway={...bypassStart,current:path[2],budget:3};
  s=checkpoint(s,'battle',{battle:{...bypassStart,route:path.slice(0,3)}});
  s=checkpoint(s,'battle',{battle:halfway});
  s=checkpoint(s,'battle',{battle:{...halfway,budget:6,turn:2,route:path.slice(3)}});
  s=checkpoint(s,'settle',{encounter:s.encounter,result:'bypass'});
  assert.equal(s.route,'guarded');
  assert.deepEqual(json(s.book.slots),[4,3,2]);
  s=checkpoint(s,'ack');
  s=checkpoint(s,'talk');
  s=checkpoint(s,'leave');
  assert.equal(s.story,2);
  assert(!s.maraKnows);
  s=checkpoint(s,'talk');
  s=checkpoint(s,'report');
  assert(s.maraKnows);
  assert.equal(s.journal.filter(line=>line.includes('told Mara')).length,1);
  assert.throws(()=>step(s,'report'),/available/);
  assert.equal(checkpoint(s,'leave').story,3);
});

test('all exits settle once, including simultaneous fall, interrupted writes and an explicitly confirmed new run',()=>{
  const opened=fight(initial(1)), spent=cast(opened);
  const scenarios=[
    [spent, 'victory',22,0,2,'clear'],
    [spent, 'withdrawal',spent.hp,spent.foe,1,'guarded'],
    [spent, 'defeat',0,16,1,'guarded'],
    [spent, 'defeat',0,0,1,'guarded'],
    [detour(initial(1)), 'withdrawal',32,37,1,'guarded'],
    [nearGoal(detour(initial(1))), 'bypass',32,37,2,'guarded']
  ];
  for(const [from,result,hp,foe,story,route] of scenarios){
    const rolls=from.battle.duel?.rolls??[];
    const s=checkpoint(from,'settle',{encounter:from.encounter,result,hp,foe,rolls,log:['final action']});
    assert.deepEqual(json(s.rolls),json(rolls));
    assert.deepEqual([s.scene,s.result,s.hp,s.foe,s.story,s.route,s.maraKnows,s.battle,s.log[0]],
      ['result',result,hp,foe,story,route,false,null,'final action']);
    assert.deepEqual(json(s.book),json(from.book));
    if(story===2)assert.deepEqual(json(s.player),{x:-.3,y:3.6,yaw:.84});
    else assert.deepEqual(json(s.player),json(from.player));
    assert.throws(()=>step(s,'settle',{result}),/available/);
    if(!hp){
      assert.throws(()=>step(s,'ack'),/available/);
      assert.throws(()=>step(s,'restart',{confirmed:false}),/Confirm/);
      const reset=checkpoint(s,'restart',{confirmed:true,seed:s.seed});
      assert.notEqual(reset.run,s.run);
      assert.deepEqual([reset.story,reset.hp,reset.foe,...reset.book.slots],[0,32,37,4,3,2]);
    }else assert.equal(checkpoint(s,'ack').story,story);
  }
});

test('re-entry after withdrawal preserves health, prior casts and the wounded wolf across either route',()=>{
  let s=fight(initial(1));
  const b=board(s);
  b.duel.aim={s:P.get('magic-missile'),slot:1,cell:b.wolf};
  s=checkpoint(s,'battle',{battle:W.snapshot(b)});
  assert.throws(()=>step(s,'settle',{result:'withdrawal'}),/current action/);
  s=checkpoint(s,'battle',{battle:cast(s).battle});
  assert.equal(s.book.counts['magic-missile'],1);
  assert(s.foe<37);
  s=checkpoint(s,'settle',{result:'withdrawal',hp:21});
  const street=checkpoint(s,'ack');
  const again=fight(street), bypass=nearGoal(detour(street));
  assert.throws(()=>step(again,'settle',{result:'withdrawal',encounter:s.encounter}),/date/);
  assert.throws(()=>step(again,'battle',{battle:W.snapshot(freshBoard(initial(1)))}),/restore/);
  for(const next of [again,checkpoint(bypass,'settle',{result:'bypass'})]){
    assert.deepEqual([next.hp,next.foe,next.withdrawals,...next.book.slots],[21,s.foe,1,3,3,2]);
  }
});

// Drive the complete UI-to-store boundary. One run plays the callbacks, the
// other discards the VM immediately after every saved input, even mid-animation.
function play(restart,shield){
  const {storage}=fixture(), frames=[];
  const player={x:-1.75,y:2.4,yaw:1.02};
  let saved=S.save(storage,null,initial(1));
  saved=S.save(storage,saved,step(saved.state,'choice',{player}));
  let x=runtime(storage);
  x.Bell.boot();
  assert(x.Bell.handle('questFight',null));
  function perform(kind){
    const b=x.game.battle;
    if(kind==='aim'){
      b.duel.aim={s:x.P.get('magic-missile'),slot:1,cell:b.wolf};
      assert(x.Bell.saveBattle(b));
    }else assert(x.W.handle(kind,b));
    assert(!x.Bell.failed);
    const current=decision(x.Bell.state,x.Q);
    assert.deepEqual(current,decision(S.load(storage).state));
    if(restart){
      x=runtime(storage);
      x.Bell.boot();
      assert(!x.Bell.failed);
      if(current.scene==='fight'){
        x.Bell.resume();
        assert.deepEqual(json(x.W.snapshot(x.game.battle)),current.battle);
      }
    }else if(current.scene==='fight'){
      for(let i=0;i<20 && b.duel.phase?.next;i++)b.duel.phase.next();
    }
    assert.deepEqual(decision(x.Bell.state,x.Q),current);
    frames.push(current);
  }
  perform('turn');
  assert.equal(x.Bell.state.battle.duel.pending.attack.total,14);
  assert(!x.Bell.canWithdraw());
  assert.throws(()=>step(x.Bell.state,'settle',{result:'withdrawal'}),/current action/);
  perform(shield?'useShield':'skipShield');
  perform('aim');
  perform('castConfirm');
  assert.equal(x.Bell.state.book.slots[0],shield?2:3);
  for(let i=0;i<32 && x.Bell.state.scene==='fight';i++)
    perform(x.Bell.state.battle.duel.pending?'skipShield':'turn');
  const last=x.Bell.state;
  assert.equal(last.result,'defeat');
  assert.equal(last.hp,0);
  assert.deepEqual(json(last.player),player);
  assert.equal(last.receipts.filter(r=>r.kind==='settle').length,1);
  assert(last.log.length && last.rolls.length);
  return frames;
}
for(const shield of [true,false]){
  test('actual quest battle survives every input through defeat, Shield '+(shield?'accepted':'declined'),()=>{
    assert.deepEqual(play(true,shield),play(false,shield));
  });
}

test('native bridge uses the last pair of tokens, pauses on collision, and never falls back to a different save',()=>{
  const {storage,data}=fixture();
  S.save(storage,null,initial(3)); // stale WebView data must never supersede the disk
  const old=[...data];
  const slots=['',''];
  const disk={
    read:i=>slots[i],
    write(i,left,right,text){
      if(left!==slots[0]||right!==slots[1])return false;
      slots[i]=text;
      return true;
    }
  };
  const start=initial(1), body=JSON.stringify(start);
  slots[0]=JSON.stringify({body,sum:S.digest(body)});
  function boot(){
    const x=runtime(storage,disk);
    x.Bell.boot();
    assert(!x.Bell.failed);
    return x;
  }
  const a=boot(), stale=boot();
  assert.equal(a.Bell.state.story,1);
  a.game.steps=[{x:-1,y:1}];
  assert(a.Bell.saveWalk());
  const written=slots.slice();
  assert(written[0] && written[1]);
  stale.game.steps=[{x:-2,y:1}];
  assert(!stale.Bell.saveWalk());
  assert(stale.Bell.failed);
  assert.deepEqual(slots,written);
  assert.deepEqual(decision(boot().Bell.state),decision(a.Bell.state));
  const interrupted=boot(), original=disk.write;
  disk.write=(...args)=>{
    // Alter the other slot between the JS read and the native compare-and-write.
    slots[1]+=' ';
    return original(...args);
  };
  interrupted.game.steps=[{x:2,y:1}];
  assert(!interrupted.Bell.saveWalk());
  assert(interrupted.Bell.failed);
  assert.equal(slots[0],written[0]);
  assert.deepEqual(decision(boot().Bell.state),decision(a.Bell.state));
  assert.deepEqual([...data],old);
});
