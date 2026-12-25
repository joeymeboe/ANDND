// Native House tactical field transfer. The map, subject and rolls are
// disposable fixtures. Use the real spells, rules, clock and board writer.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {compileFunction}=require('node:vm'),{createRequire}=require('node:module');
const {Square:S,Characters:C,createTactics,Tactics}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs'),K=C.house43.creator;
const desktop=require('../campaign/session-desktop40.cjs');
const doc=require('../campaign/square.json'),play='d'.repeat(32);
function load(name,stubs){
  const file=require.resolve('../campaign/'+name+'.cjs'),real=createRequire(file),mod={exports:{}};
  compileFunction(fs.readFileSync(file,'utf8'),['require','module'],{filename:file})(
    id=>Object.hasOwn(stubs,id)?stubs[id]:real(id),mod);
  return mod.exports;
}
const board=load('dm-house-board43',{
  './house-board-data.cjs':{map:()=>doc}
}).bind();
function build(name){
  const d=K.defaults('cleric');
  d.picks['class-cantrips']=['guidance','resistance','light'];
  d.picks['class-prepared']=['detect-magic','detect-evil-and-good','detect-poison-and-disease','shield-of-faith'];
  return K.adjust({...d,name});
}
const draft=K.party(build('Robin'),build('Aster'));
const subjects={adjacent:()=>true,targets:()=>[{key:'token',label:'Public token'}],apply:()=>true};
const powers=require('../campaign/session-powers43.cjs').create(E,subjects);
function start(seed){
  const s=E.start({inventory:{entry:'yard'}},{seed,play,partyBuild:draft});
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,0,1];
  return s;
}
function cast(s,k,id,target=k){
  s.actor=k;
  let offer;
  powers.options(s,(op,key,label,verb)=>{
    if(key.id===id&&(id.startsWith('detect-')?key.method==='slot':key.target===target))offer={op,key,label,verb};
  });
  assert(offer,id);powers.perform(s,offer,[]);
}
function enter(s,solo=false){
  const rows=[];
  s.actor='hero';
  if(solo)s.members.ally.place='away';
  s.fight={party:solo?['hero']:['hero','ally'],hp:[37]};
  board.create(s,s.fight,rows);
  return rows;
}
function advance(s,intent){
  const copy=structuredClone(s),rows=[],repeat=[];
  const result=board.advance(s,intent,rows);
  assert.equal(board.advance(copy,intent,repeat),result);
  assert.deepEqual([copy,repeat],[s,rows]);
  if(result)s.fight=null;
  return rows;
}
const act=(s,action,x={})=>advance(s,{kind:'act',aim:{action,...x}});
test('Guidance affects only the correct initiative, validating and replaying its d4 for either seat',()=>{
  for(const target of ['hero','ally']){
    const caster=target==='hero'?'ally':'hero',s=start(11);
    cast(s,caster,'guidance',target);
    const initial=structuredClone(s.sheets);
    const rows=enter(s),{board:b,start:positions,party:members}=s.fight;
    const input={seed:b.initialSeed,actors:Object.fromEntries(Object.entries(initial).map(([k,v])=>[k,{...v,potions:0}])),
      members,fieldFocus:[{id:'guidance',caster,target,seconds:54}]};
    const T=createTactics(S.map(doc).adapter({floor:'yard',positions,foe:{q:3,r:1}}));
    const die=b.rolls.filter(r=>r.kind==='guidance');
    assert.equal(die.length,1);assert.equal(die[0].actorId,target);assert.equal(die[0].sides,4);
    assert.equal(rows.length,1);assert.deepEqual(rows[0].audience,[target]);
    assert.deepEqual(rows[0].data,{bonus:die[0].value});
    assert(!s.checkAids);assert(!b.units[caster].fieldFocus);
    T.validate(b,input);
    assert.deepEqual(T.create(input,'yard',{guardian:37},b.rolls),b);
    const forged=structuredClone(b);
    forged.rolls.find(r=>r.kind==='guidance').actorId=caster;
    assert.throws(()=>T.validate(forged,input));
    assert.throws(()=>T.create(input,'yard',{guardian:37},forged.rolls));
    assert.throws(()=>T.create({...input,fieldFocus:input.fieldFocus.concat(input.fieldFocus)},'yard'));
  }
});
test('both outcomes of a real hit use one Resistance d4, before the next save, with no waiting actor disclosure',()=>{
  for(const [seed,success] of [[3,true],[15,false]]){
    const s=start(seed);
    cast(s,'hero','detect-magic');cast(s,'ally','resistance','hero');
    enter(s,true);
    const rows=advance(s,null),b=s.fight.board;
    assert(!b.units.ally&&!b.waitingAid&&!s.checkAids);
    assert.deepEqual(b.rolls.slice(-3).map(r=>r.kind),['concentration','resistance','knockdown']);
    assert.equal(!!b.units.hero.fieldFocus,success);
    assert.equal(!!s.senses,success);
    assert.equal(rows.length,1);assert.equal(rows[0].cause,'resistance.save');
    assert.deepEqual(rows[0].audience,['hero']);
    assert.doesNotMatch(JSON.stringify(rows),/ally|Aster|away/);
    act(s,'withdraw');
    assert.equal(!!s.senses,success);assert(!s.checkAids);
    if(success)assert.equal(s.senses[0].until,600);
  }
});
test('knockout ends the caster’s sense without a concentration die, leaving the other caster intact',()=>{
  const s=start(9);cast(s,'hero','detect-evil-and-good');cast(s,'ally','detect-poison-and-disease');
  enter(s);advance(s,null);
  const b=s.fight.board;
  assert.equal(b.units.hero.hp,0);assert(!b.units.hero.fieldFocus);
  assert(!b.rolls.some(r=>r.kind==='concentration'));
  assert.equal(b.units.ally.fieldFocus.id,'detect-poison-and-disease');
  assert.deepEqual(s.senses,[{caster:'ally',id:'detect-poison-and-disease',until:606}]);
});
test('a downed recipient spends the other caster’s Resistance on the actual death save',()=>{
  const s=start(7);cast(s,'hero','detect-magic');cast(s,'ally','resistance','hero');
  enter(s);
  const rows=advance(s,null),b=s.fight.board;
  assert.equal(b.units.hero.hp,0);assert(!s.senses&&!s.checkAids);
  assert.deepEqual(b.rolls.slice(-2).map(r=>r.kind),['death','resistance']);
  assert.equal(rows.length,1);assert.deepEqual(rows[0].audience,['hero']);
  assert(!b.units.ally.fieldFocus);
});
test('split parties retain exact time, allow voluntary release, and never restore a spent or expired spell',()=>{
  const s=start(11);cast(s,'hero','guidance','ally');cast(s,'ally','detect-magic');
  E.tick(s,41,[]); // Seven seconds left on Guidance.
  enter(s,true);advance(s,null);
  assert(!s.fight.board.rolls.some(r=>r.kind==='guidance'));
  assert.equal(s.fight.board.units.hero.fieldFocus.id,'guidance');
  const released=structuredClone(s);
  act(released,'end-focus');assert(!released.checkAids);
  act(released,'withdraw');assert(!released.checkAids);
  act(s,'withdraw');assert.equal(s.clock,59);
  assert.equal(s.checkAids[0].until,60);assert.equal(s.senses[0].until,606);
  enter(s,true);assert.equal(s.fight.board.units.hero.fieldFocus.expires,2);
  advance(s,null);
  if(s.fight?.board.units.hero.fieldFocus)act(s,'withdraw');
  assert(!s.checkAids);assert.equal(s.senses[0].until,606);
});
test('a round expires the carried spell for both actors before a new turn can replace it',()=>{
  const s=start(11);cast(s,'hero','resistance');E.tick(s,52,[]);
  enter(s);advance(s,null);
  assert.equal(s.fight.board.units.hero.fieldFocus.expires,2);
  for(const k of ['hero','ally']){assert.equal(s.actor,k);act(s,'end')}
  assert.equal(s.fight.board.round,2);assert(!s.checkAids);
  assert(!s.fight.board.units.hero.fieldFocus);
  assert.equal(Tactics.replacedFocus(s.fight.board.units.hero,'bless'),null);
});
// Enter with two real prepaid spells. Nothing from the confirmation or
// the transfer is simulated. The map binding and entrance are public.
function yard(){
  return load('dm-house43',{
    './dm-house-sources43.cjs':{pins:{test:'yard'},sources:()=>({inventory:{entry:'yard',edition:'test'},rules:{rooms:{yard:{level:'ground'}},actions:{},items:{}}})},
    './shared-world/index.cjs':{extend:(x,geo)=>({x:{...x,content:{nodes:{},links:{},joins:{}}},geo})},
    './room-geometry43.cjs':{full:'yard',load:()=>({})},
    './dm-house-crossings43.cjs':{...require('../campaign/dm-house-crossings43.cjs'),floorPlan:g=>g,bind:()=>({notice(){}})},
    './dm-house-fittings43.cjs':{bind:()=>({revision:'none'})},
    './dm-house-rooms43.cjs':{...require('../campaign/dm-house-rooms43.cjs'),
      brief:()=>({place:'Yard',people:[],items:[],bag:[],facts:[],journal:[]})},
    './dm-house-subjects43.cjs':{bind:()=>subjects},
    './dm-house-events43.cjs':{...E,start(x,q){
      const s=E.start(x,{...q,seed:11});
      cast(s,'hero','detect-magic');cast(s,'ally','resistance');
      enter(s);board.advance(s,null,[]);return s;
    }},
    './dm-house-incidents43.cjs':{bind:()=>({...board,revision:'public-yard',back:{turn:()=>null},status:()=>'Practice round',
      perform(s,c,rows){E.effect(rows,'turn',s.actor,s.fight.party,c.label+'.');board.advance(s,c.key,rows)}})}
  }).open();
}
test('House Keep and Replace for each seat survive cold SQLite replay with no payment until confirmation',()=>{
  process.umask(0o077);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-tactical-'));
  let session,state,v,head,seq=0;
  const base={width:320,play};
  function open(){
    session?.close();
    const dm=yard();
    session=desktop.open(dir,{...dm,view(s){state=s;head=dm.head(s);return dm.view(s)}});
  }
  function cold(){
    const prior=state;
    open();assert.deepEqual(session.handle({...base,op:'resume'}),v);assert.deepEqual(state,prior);
    const forged=structuredClone(state);
    forged.play.fight.board.units.hero.fieldFocus={id:'guidance',caster:'hero',target:'hero',expires:2};
    assert.throws(()=>yard().restore(forged,head));
  }
  function request(label){
    const a=v.actions.find(a=>a.label===label);
    assert(a,label);
    return {...base,op:'choose',stamp:v.stamp,choice:a.id,operation:(++seq).toString(16).padStart(32,'0')};
  }
  const tap=label=>{v=session.handle(request(label))};
  const replace=(id,old,name,next)=>{
    const before=state.play.fight.board,slots=before.units[id].slots[0];
    assert.equal(v.actor,id);
    const confirm='Replace '+old+' · Cast '+name;
    tap(name);assert.deepEqual(v.actions.map(a=>a.label),[confirm,'Keep '+old]);
    assert.deepEqual(state.play.fight.board,before);
    const stale=request(confirm);
    cold();tap('Keep '+old);
    assert.deepEqual(state.play.fight.board,before);
    tap(name);assert.throws(()=>session.handle(stale));tap(confirm);
    const u=state.play.fight.board.units[id];
    assert(!u.fieldFocus);assert.equal(u.focus,next);
    assert.equal(u.slots[0],slots-1);assert.equal(state.play.sheets[id].slots[0],slots-1);
    cold();
  };
  try{
    open();v=session.handle({...base,op:'new',draft});
    replace('hero','Detect Magic','Bless · Both adventurers · Action · Slot 1 · +1d4 to attacks and saves · Concentration up to 10 rounds','bless');
    assert(!state.play.senses);assert.equal(state.play.checkAids.length,1);
    tap('End Turn');tap('Confirm · End Turn');
    replace('ally','Resistance','Shield of Faith · Aster · Bonus action · Slot 1 · +2 AC · Concentration up to 100 rounds','shield-of-faith');
    assert(!state.play.checkAids);assert.equal(state.play.fight.board.units.hero.focus,'bless');
  }finally{session?.close();fs.rmSync(dir,{recursive:true,force:true})}
});
