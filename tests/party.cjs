// Roster, actor ownership, choices and progression through the real journal writer.
const assert=require('node:assert/strict'),{test}=require('node:test');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=['renderer','navigation','spell-data','spell-practice','characters','combat',
  'wolf-rules','wolf-duel','party','bell-save','bell-quest','bell-ui']
  .map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;\n');
const compiled=new vm.Script(source+'\n;({C:Characters,Party,S:BellSave,Q:BellQuest,R:WolfRules,W:WolfDuel,Bell,encounter})');
const runtime=localStorage=>compiled.runInNewContext({localStorage,hero:{},story:0});
const {C,Party,S,Q,encounter}=runtime();
const copy=x=>JSON.parse(JSON.stringify(x));
const eq=(actual,expected)=>assert.deepEqual(copy(actual),copy(expected));
const command=(s,kind,props={})=>({kind,...props,run:s.run,revision:s.revision,id:s.run+':'+s.revision});
const legacy=(story=0,seed=100)=>Q.create({story},null,seed);
const hero=(cls='wizard',seed=100,story=0)=>Party.attach(legacy(story,seed),C.create(C.defaults(cls)));
function fixture(s){
  const bytes={};
  const storage={getItem:k=>bytes[k]??null,setItem:(k,v)=>{bytes[k]=v}};
  if(s){
    const body=JSON.stringify(s);
    bytes[S.key+'.'+s.revision%2]=JSON.stringify({body,sum:S.digest(body)});
  }
  return {bytes,storage};
}
function move(s,kind,props){
  // A write, a new VM, a retry of the same request and a control without interruption.
  const before=copy(s), req=command(s,kind,props),next=Q.step(s,req);
  eq(s,before);
  const {storage}=fixture(s),prior=S.load(storage);
  S.save(storage,prior,next);
  const fresh=runtime(storage);
  const restored=fresh.S.load(storage).state;
  eq(restored,next);
  eq(fresh.Q.choices(restored),Q.choices(next));
  assert.strictEqual(fresh.Q.step(restored,copy(req)),restored);
  assert.throws(()=>fresh.Q.step(restored,{...req,kind:'forged'}),/reused/);
  assert.equal(restored.revision,s.revision+1);
  return copy(restored);
}
function invalid(s,kind,props){
  const before=copy(s);
  assert.throws(()=>Q.step(s,command(s,kind,props)));
  eq(s,before);
}
const recruit=s=>move(s,'recruit');
const accept=s=>move(move(s,'talk'),'accept');
function fight(s){
  const x=runtime(fixture(s).storage);
  x.Bell.boot();
  assert(!x.Bell.failed);
  const b=x.encounter(); b.quest=true;
  x.W.setup(b);
  return move(move(s,'choice'),'fight',{battle:x.W.snapshot(b)});
}
function detour(s){
  const first={turn:1,budget:6,current:[0,-2],route:[],pins:[],locked:0};
  const board=move(move(s,'choice'),'bypass',{battle:first});
  const b=encounter(),route=b.find(b.current,b.goal).map(c=>[c.q,c.r]);
  return move(board,'battle',{battle:{...first,route}});
}
const resolve=(s,result,fields={})=>move(s,'settle',{result,encounter:s.encounter,...fields});
const tell=s=>move(move(move(s,'talk'),'report'),'leave');
const advance=(s,actorId,choice)=>move(s,'advance',{actorId,choice});
const draw=(s,n)=>1+Math.floor(((Math.imul(s.seed,1664525)+1013904223)>>>0)/4294967296*n);
const seedFor=n=>{for(let i=0;i<3000;i++)if(draw({seed:i},20)===n)return i;throw Error('Missing sample')};

test('older saves, a refused conversion, a corrupt generation and a future schema preserve progress',()=>{
  for(const story of [0,1,2,3]){
    const old=legacy(story);
    old.hp=17;old.book.slots=[1,2,0];old.book.uses=['shield'];old.book.counts.shield=4;
    const {storage,bytes}=fixture(old),prior=copy(bytes),x=runtime(storage);
    x.Bell.boot();
    const s=x.Bell.state;
    assert(!x.Bell.failed);
    eq([s.story,s.revision,s.run,s.hp,s.book,s.seed,s.player,s.journal],
       [old.story,old.revision,old.run,old.hp,old.book,old.seed,old.player,old.journal]);
    eq(s.actors.hero,{...C.legacy(),hp:17,slots:[1,2,0]});
    eq(bytes,prior);
    const candidate=Q.step(s,command(s,'talk'));
    assert.throws(()=>S.save({...storage,setItem(){throw Error('denied')}},S.load(storage),candidate),/denied/);
    eq(bytes,prior);
    const saved=S.save(storage,S.load(storage),candidate);
    eq(S.load(storage),saved);
    const corrupt={...saved.state,actors:{}};
    storage.setItem(S.key+'.1',fixture(corrupt).bytes[S.key+'.1']);
    assert(S.load(storage).recovered);
    eq(S.load(storage).state,old);
    const future=fixture({...saved.state,version:5}).bytes;
    storage.setItem(S.key+'.1',future[S.key+'.1']);
    assert.throws(()=>S.load(storage),/newer/);
    assert.throws(()=>S.save(storage,saved,candidate),/newer/);
    assert.equal(storage.getItem(S.key+'.1'),future[S.key+'.1']);
  }
});

test('party identity survives the invitation, decline, joining, waiting, returning and a fresh quest',()=>{
  const solo=hero(),declined=move(solo,'decline');
  invalid(declined,'decline');
  const after=accept(declined);
  assert(Party.canInvite(after));
  const active=recruit(after);
  invalid(active,'recruit');
  eq(active.members,['hero','ally']);
  eq(active.actors.hero,solo.actors.hero);
  assert(active.actors.ally.cls==='fighter' && active.actors.ally.name==='Nell');
  assert.equal(active.journal.filter(s=>s.includes('joined me')).length,1);
  const allyGear=move(active,'equip',{actorId:'ally',kit:'great'});
  eq(allyGear.actors.hero,active.actors.hero);
  const equipped=move(allyGear,'equip',{actorId:'hero',kit:'cloak'});
  eq(equipped.actors.ally,allyGear.actors.ally);
  const wait=move(equipped,'waitHere');
  eq(wait.members,['hero']);
  invalid(wait,'equip',{actorId:'ally',kit:'guard'});
  invalid(wait,'waitHere');
  const again=move(wait,'rejoin');
  eq(again.actors,equipped.actors);
  invalid(again,'rejoin');
  invalid(again,'restart',{confirmed:false,draft:C.defaults('fighter')});
  const reset=move(again,'restart',{confirmed:true,draft:C.defaults('fighter'),seed:777});
  eq([reset.members,reset.actors,reset.story,reset.milestone,reset.camp.hours],
     [['hero'],{hero:C.create(C.defaults('fighter'))},0,null,0]);
  assert.notEqual(reset.run,again.run);
  const old={...command(again,'equip',{actorId:'ally',kit:'guard'}),id:'obsolete'};
  assert.throws(()=>Q.step(reset,old),/out of date/);
  for(const mutate of [
    s=>{s.members=['ally']},s=>s.members.push('ally'),s=>{s.actors.ally.id='hero'},
    s=>{s.actors.ally.inventory=s.actors.hero.inventory},s=>{s.actors.ally.inventory[0].owner='hero'},
    s=>{s.invitation='waiting'},s=>{s.actors.hero.hp--},s=>{s.receipts[0].actorId='missing'}
  ]){
    const malformed=copy(again);mutate(malformed);
    assert.throws(()=>S.validate(malformed));
  }
  console.log('Roster snapshots',JSON.stringify([solo,declined,active,wait,again].map(s=>[s.invitation,s.members])));
  console.log('Two-actor fixture',JSON.stringify(again.actors));
});

test('Insight uses the chosen actor, rolls once on miss, tie and success and never blocks the quest',()=>{
  for(const [die,actorId,total] of [[6,'hero',11],[7,'hero',12],[8,'hero',13],[7,'ally',8],[11,'ally',12],[20,'ally',21]]){
    const s=move(recruit(hero('wizard',seedFor(die))),'talk'),before=copy(s.actors);
    const checked=move(s,'insight',{actorId}),result=checked.insight;
    eq(result,{actorId,bonus:total-die,die,total,dc:12,passed:total>=12});
    assert.equal(checked.seed,(Math.imul(s.seed,1664525)+1013904223)>>>0);
    eq(checked.actors,before);
    assert(!checked.maraKnows && checked.journal.at(-1).includes(total>=12?Party.clue:Party.miss));
    invalid(checked,'insight',{actorId:actorId==='hero'?'ally':'hero'});
    const accepted=move(checked,'accept');
    eq(accepted.insight,result);
    invalid(move(accepted,'talk'),'insight',{actorId:'hero'});
    eq(Q.choices(move(accepted,'choice')),['fight','bypass','leave']);
    console.log('Check',checked.journal.at(-1),JSON.stringify(checked.receipts.at(-1)));
  }
  invalid(move(move(recruit(hero()),'waitHere'),'talk'),'insight',{actorId:'ally'});
  invalid(move(hero(),'talk'),'insight',{actorId:'ally'});
});

test('legacy v2 duels stay solo, false modifiers fail, equipment cannot be swapped mid-turn and no award is granted early',()=>{
  for(const cls of ['wizard','fighter']){
    const joined=recruit(hero(cls)),start=accept(joined),b=fight(start);
    eq(b.battle.duel.profile,C.profile(start.actors.hero));
    eq(b.actors.ally,start.actors.ally);
    invalid(b,'equip',{actorId:'hero',kit:cls==='fighter'?'great':'wand'});
    invalid(b,'battle',{battle:b.battle,actorId:'ally'});
    for(const key of ['attack','spellAttack','ac']){
      const bad=copy(b);bad.battle.duel.profile[key]++;
      assert.throws(()=>S.validate(bad));
    }
    const withdrawn=move(resolve(b,'withdrawal',{hp:20,foe:29}),'ack');
    const resumed=fight(withdrawn);
    eq([resumed.hp,resumed.foe,resumed.milestone,resumed.actors.ally],[20,29,null,joined.actors.ally]);
    const lost=resolve(resumed,'defeat',{hp:0,foe:15});
    assert.equal(lost.milestone,null);
    const walking=move(start,'walk',{walk:{path:[start.player],talk:false}});
    for(const at of [walking,move(start,'talk'),move(start,'choice'),b,detour(start),lost]){
      for(const k of ['shortRest','longRest','waitNight','advance'])invalid(at,k,{actorId:'hero'});
    }
    console.log('Solo encounter',cls,JSON.stringify({active:b.battle.duel.profile.id,members:b.members}));
  }
  const solo=move(resolve(fight(accept(hero())),'withdrawal'),'ack');
  invalid(solo,'recruit');
});

test('short rests honor active membership, single-die decisions, full HP, exhausted dice and recovery budget',()=>{
  const s=recruit(hero());
  Object.assign(s.actors.hero,{hp:11,slots:[1,1,0]});
  s.hp=11;s.book.slots=[1,1,0];
  Object.assign(s.actors.ally,{hp:41,hitDice:1,wind:0,surge:0});
  S.validate(s);
  const wait=move(s,'waitHere');
  invalid(wait,'shortRest',{options:{ally:[0,0,0]}});
  invalid(wait,'shortRest',{options:{hero:[1,0,1]}});
  const rest=move(wait,'shortRest',{options:{hero:[1,1,0]}});
  eq([rest.camp.hours,rest.book.slots,rest.actors.hero.recovery],[1,[2,2,0],0]);
  eq(rest.actors.ally,s.actors.ally);
  eq(Q.choices(rest),['heal','endRest']);
  for(const kind of ['talk','rejoin','shortRest','longRest','restart'])invalid(rest,kind);
  invalid(rest,'heal',{actorId:'ally'});
  const d6=draw(rest,6),healed=move(rest,'heal',{actorId:'hero'});
  eq([healed.hp,healed.actors.hero.hitDice,healed.camp.hours],[11+d6+2,4,1]);
  const resumed=move(move(healed,'endRest'),'rejoin');
  invalid(resumed,'shortRest',{options:{hero:[0,0,1]}});
  const rest2=move(resumed,'shortRest');
  eq([rest2.actors.ally.wind,rest2.actors.ally.surge],[1,1]);
  const d10=draw(rest2,10),healedAlly=move(rest2,'heal',{actorId:'ally'});
  eq([healedAlly.actors.ally.hp,healedAlly.actors.ally.hitDice,healedAlly.hp],[44,0,healed.hp]);
  eq(healedAlly.camp.history.at(-1).dice,[{actorId:'ally',die:d10,healed:3}]);
  invalid(healedAlly,'heal',{actorId:'ally'});
  const full=move(hero(),'shortRest');
  assert(!full.camp.healing);
  invalid(full,'heal',{actorId:'hero'});
  const exhausted=copy(s);exhausted.actors.hero.hitDice=0;exhausted.actors.ally.hitDice=0;
  assert(!move(exhausted,'shortRest').camp.healing);
  console.log('Two rest receipts',JSON.stringify(healedAlly.camp.history));
});

test('long rest cooldown covers both boundaries, spell changes and invalid selection leave no partial write',()=>{
  const s=recruit(hero('fighter'));
  s.hp=s.actors.hero.hp=17;
  Object.assign(s.actors.hero,{hitDice:1,wind:0,surge:0});
  Object.assign(s.actors.ally,{slots:[1,2,1],hitDice:0,recovery:0});
  const prepared=s.actors.ally.prepared.map(id=>id==='fly'?'scorching-ray':id);
  invalid(s,'longRest',{options:{ally:prepared.slice(0,5)}});
  const wait=move(s,'waitHere');
  const solo=move(wait,'longRest');
  eq(solo.actors.ally,s.actors.ally);
  const rested=move(s,'longRest',{options:{ally:prepared}});
  eq([rested.hp,rested.actors.hero.hitDice,rested.actors.hero.wind,rested.actors.hero.surge],[44,3,1,1]);
  eq([rested.actors.ally.slots,rested.actors.ally.hitDice,rested.actors.ally.recovery,rested.actors.ally.prepared],
      [[4,3,2],2,1,prepared]);
  eq([rested.camp.hours,rested.camp.lastLong,Party.waitHours(rested)],[8,8,16]);
  invalid(rested,'longRest');
  const waited=move(rested,'waitNight');
  eq(waited.actors,rested.actors);
  assert.equal(move(waited,'longRest').camp.hours,32);
  let before=rested;
  for(let i=0;i<15;i++)before=move(before,'shortRest');
  invalid(before,'longRest');
  const at=move(before,'shortRest'),after=move(at,'shortRest');
  eq([before,at,after].map(x=>[x.camp.hours,Party.waitHours(x),Q.choices(x).includes('longRest')]),
      [[23,1,false],[24,0,true],[25,0,true]]);
  assert.equal(move(at,'longRest').camp.lastLong,32);
  assert.equal(move(after,'longRest').camp.lastLong,33);
  console.log('Second long rest allowed at elapsed hour 24, finishing at 32. First finished at 8.');
});

test('either route and delayed report award exactly once. Claim order and membership changes preserve eligibility',()=>{
  for(const route of ['victory','bypass']){
    const s=accept(recruit(hero('fighter')));
    const result=route==='victory'?resolve(fight(s),'victory',{hp:30,foe:0}):resolve(detour(s),'bypass');
    assert.equal(result.milestone,null);
    const back=move(result,'ack'),deferred=move(move(back,'talk'),'leave');
    assert.equal(deferred.milestone,null);
    const reported=tell(deferred);
    eq(reported.milestone,{id:reported.run+'/report',eligible:['hero','ally'],claimed:[]});
    invalid(move(reported,'talk'),'report');
    invalid(reported,'advance',{actorId:'hero',choice:'wis'});
    const ally=advance(reported,'ally');
    eq([ally.actors.ally.level,ally.actors.ally.slots,ally.milestone.claimed],[6,[4,3,3],['ally']]);
    invalid(ally,'advance',{actorId:'ally'});
    const again=move(move(ally,'waitHere'),'rejoin');
    const both=advance(again,'hero','str');
    eq([both.actors.hero.level,both.hp,both.milestone.claimed],[6,back.hp+8,['ally','hero']]);
    invalid(both,'advance',{actorId:'hero',choice:'str'});
    assert.equal(both.journal.filter(x=>x.includes('told Mara')).length,1);
    eq(both.actors,advance(advance(reported,'hero','str'),'ally').actors);
    const waiting=tell(move(back,'waitHere'));
    eq(waiting.milestone.eligible,['hero']);
    const rejoined=move(waiting,'rejoin');
    invalid(rejoined,'advance',{actorId:'ally'});
    eq(advance(rejoined,'hero','con').actors.ally,rejoined.actors.ally);
    console.log(route,JSON.stringify(both.milestone),'waiting',JSON.stringify(waiting.milestone));
  }
});

test('importing a finished adventure permits one milestone only, preserving injury, slots and usage',()=>{
  const old=legacy(3);
  old.hp=14;old.book.slots=[0,1,0];old.book.uses=['shield'];old.book.counts.shield=4;
  const imported=Party.attach(old);
  const next=advance(imported,'hero');
  eq([next.hp,next.book.slots,next.book.counts,next.milestone.claimed,next.actors.hero.level],
    [20,[0,1,1],{shield:4},['hero'],6]);
  invalid(next,'advance',{actorId:'hero'});
  const before=fixture(imported),previous=S.load(before.storage);
  assert.throws(()=>S.save(before.storage,previous,{...next,revision:9}),/revision/);
  eq(S.load(before.storage),previous);
  S.save(before.storage,previous,next);
  assert.throws(()=>S.save(before.storage,previous,{...next,journal:[...next.journal,'stale']}),/changed/);
  eq(S.load(before.storage).state,next);
});

// Optional historical release test. ANDND_ARCHIVE_DIR holds v.html for each
// v in 0.6, 0.7, 0.8, extracted from the corresponding APK's assets/ANDND-Play.html.
// Run the actual old script only after checking its recorded release digest.
if(process.env.ANDND_ARCHIVE_DIR)for(const v of ['0.6','0.7','0.8']){
  test('archive '+v+' · import old decisions, costs and pending actions twice without changing the original',()=>{
    const html=fs.readFileSync(path.join(process.env.ANDND_ARCHIVE_DIR,v+'.html'),'utf8');
    const sha=require('node:crypto').createHash('sha256').update(html).digest('hex');
    const record=fs.readFileSync(path.join(__dirname,'../ANDND-'+v+'-SHA256.txt'),'utf8');
    assert(record.includes(sha+'  ANDND-Play.html'));
    const start=html.indexOf('const SpellData = ['),end=html.indexOf('const el=id=>document.getElementById(id);',start);
    assert(start>0 && end>start);
    const oldScript=new vm.Script(html.slice(start,end)+
      '\n;({Bell,W:WolfDuel,S:BellSave,Q:BellQuest,R:WolfRules,P:SpellPractice,encounter,game})');
    const oldRealm=localStorage=>oldScript.runInNewContext({
      window:{},game:{steps:[],wolf:{}},hero:{},paused:'',story:0,localStorage,updatePlan(){},toast(){},el(){return{}}});
    const old=oldRealm(),run=(s,k,extra)=>old.Q.step(s,command(s,k,extra));
    const first=old.Q.create(null,null,450),talk=run(first,'talk'),promise=run(talk,'accept'),route=run(promise,'choice');
    const oldFight=oldRealm(fixture(route).storage);
    oldFight.Bell.boot();
    const b=oldFight.encounter();b.quest=true;
    oldFight.W.setup(b);
    const opened=run(route,'fight',{battle:oldFight.W.snapshot(b)});
    b.duel.aim={s:oldFight.P.get('magic-missile'),slot:1,cell:b.wolf};
    const preview=run(opened,'battle',{battle:oldFight.W.snapshot(b)});
    b.duel.aim=null;
    assert(oldFight.R.cast(b,oldFight.P.get('magic-missile'),1,b.wolf,oldFight.R.roller(b,'cast')));
    const spent=run(preview,'battle',{battle:oldFight.W.snapshot(b)});
    const result=run(spent,'settle',{result:'withdrawal',rolls:spent.battle.duel.rolls});
    const pending=oldRealm(fixture(opened).storage);
    pending.Bell.boot();
    const wolf=pending.encounter();wolf.quest=true;pending.game.battle=wolf;
    pending.W.restore(wolf,opened.battle);
    pending.W.handle('turn',wolf);
    assert(!pending.Bell.failed);
    const reaction=pending.Bell.state;
    assert.equal(reaction.battle.duel.pending.attack.total,14);
    const board=old.encounter();
    const detour=run(route,'bypass',{battle:{turn:1,budget:6,current:[0,-2],route:[],pins:[],locked:0}});
    const plan=run(detour,'battle',{battle:{...detour.battle,route:board.find(board.current,board.goal).map(c=>[c.q,c.r])}});
    const done=old.Q.create({story:3},null,450);
    const states={first,talk,promise,route,opened,preview,spent,result,reaction,detour,plan,done};
    for(const [label,source] of Object.entries(states)){
      const {storage,bytes}=fixture(source),original=copy(bytes);
      eq(old.S.load(storage).state,source);
      let prior;
      for(let n=0;n<2;n++){
        const latest=runtime(storage);
        latest.Bell.boot();
        assert(!latest.Bell.failed);
        const current=latest.Bell.state;
        assert(current.version===2 && current.actors.hero.legacy);
        const projection=Object.fromEntries(Object.keys(source).map(k=>[k,current[k]]));
        projection.version=1;
        if(projection.battle?.duel){
          projection.battle=copy(current.battle);
          for(const key of ['profile','wind','surge','extra'])delete projection.battle.duel[key];
        }
        eq(projection,source);
        eq(current.actors.hero.slots,source.book.slots);
        assert.equal(current.actors.hero.hp,source.hp);
        if(prior)eq(current,prior);
        prior=copy(current);
        eq(bytes,original);
        if(label==='reaction'){
          const restored=latest.encounter();restored.quest=true;
          latest.W.restore(restored,current.battle);
          assert.equal(restored.duel.phase.kind,'reaction');
          assert.equal(restored.duel.rolls.length,1);
        }
      }
      if(label==='preview'||label==='reaction'){
        const cmd=command(prior,'battle',{battle:prior.battle}),candidate=Q.step(prior,cmd);
        const frame=S.load(storage);
        assert.throws(()=>S.save({...storage,setItem(){throw Error('busy')}},frame,candidate),/busy/);
        eq(bytes,original);
        S.save(storage,frame,candidate);
        const current=runtime(storage);current.Bell.boot();
        eq(current.Bell.state,candidate);
        assert.equal(bytes[S.key+'.'+source.revision%2],original[S.key+'.'+source.revision%2]);
      }
    }
    console.log('Archive',v,sha,Object.keys(states).join(', '),'Shield',reaction.battle.duel.pending.attack.total);
  });
}
