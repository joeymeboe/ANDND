'use strict';
// N2.5. Only the proposed hooks are patched, in a disposable private copy.
// Synthetic incidents route ordinary choices into the real award and battle
// reducers. The ordinary desktop writer owns review, effects and replay.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os');
const path=require('node:path');
const {compileFunction}=require('node:vm'),{createRequire}=require('node:module');
const {yard}=require('./spell-house-return.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const E=require('../campaign/dm-house-events43.cjs'),A=require('../campaign/dm-house-awards43.cjs');
const Exchange=require('../campaign/spell-build/integration/overnight-exchange.cjs');
const Desktop=require('../campaign/session-desktop40.cjs');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-n25-'));
const file=n=>path.join(temp,'campaign',n);
const mark=x=>['floor',x,0],cell=x=>({at:mark(x),neighbors:[mark(x-1),mark(x+1)]});
const zone={status:'measured',cells:Array.from({length:5},(_,i)=>cell(i))};
zone.cells.push({at:['floor',0,1],neighbors:[mark(0)]});
zone.cells[0].neighbors.push(['floor',0,1]);
const opponent={label:'Practice sentinel',ac:13,dex:1,attack:1,multi:1,damage:[1,2,0],
  type:'cold',immune:[],resist:[]};
const witness={reviewed:true,actor:'hero',from:mark(0),to:mark(4),place:'yard',slot:'trial',
  index:0,visible:true,clear:true,cover:0,canSpeak:true,armorProficient:true,freeHand:true,
  maxHp:60,pin:'public-corridor-v1'};
const adapter=Exchange.create(library,()=>witness);
function patched(){
  fs.mkdirSync(path.dirname(file('x')));
  const files=['session-room-attacks.cjs','dm-house-battle43.cjs'];
  for(const n of files)fs.copyFileSync(require.resolve('../campaign/'+n),file(n));
  const patch=path.resolve(__dirname,'../evidence/production/spells/overnight/exchange/room.patch');
  // Apply only exact unified hunks to the two known disposable sources.
  const parts=fs.readFileSync(patch,'utf8').trimEnd().split(/^--- a\/campaign\//m).slice(1);
  assert.equal(parts.length,files.length);
  for(const [i,part] of parts.entries()){
    const [header,...hunks]=part.split(/^@@ .*@@\n/m);
    assert.equal(header,files[i]+'\n+++ b/campaign/'+files[i]+'\n');
    let body=fs.readFileSync(file(files[i]),'utf8');
    for(const hunk of hunks){
      const block=hunk.replace(/\n$/,'').split('\n');
      const side=drop=>block.filter(line=>line[0]!==drop).map(line=>line.slice(1)).join('\n')+'\n';
      const before=side('+');
      assert.equal(body.split(before).length,2);
      body=body.replace(before,()=>side('-'));
    }
    fs.writeFileSync(file(files[i]),body);
  }
  const overrides={'./room-geometry43.cjs':{full:'trial',load:()=>({places:{yard:zone}})}};
  for(const n of files){
    const load=createRequire(require.resolve('../campaign/'+n)),m={exports:{}};
    compileFunction(fs.readFileSync(file(n),'utf8'),['require','module'],{filename:file(n)})(
      id=>overrides[id]??load(id),m);
    overrides['./'+n]=m.exports;
  }
  return overrides['./dm-house-battle43.cjs'].withExchange(adapter);
}
const play='a'.repeat(32),width=320;
const hero=K.defaults('cleric'),draft=K.party(K.adjust({...hero,picks:{...hero.picks,'gear-guard':['none']}}),
  {...K.defaults('fighter'),name:'Echo'});
const spec={milestones:[2,3].map(level=>({level,when:'search',at:'yard',proof:'trial.'+level,prior:['seen']}))};
let session,latest,view,serial=0;
function reopen(B){
  session?.close();
  const dm=yard(h=>{h.members.ally.position=['floor',0,1]},{
    explore(s,push){push('trial',null,s.awards.stage<2?'Survey yard':'Begin encounter','inspect')},
    status:s=>'Sentinel HP '+s.fight.hp[0]+'.',
    options:(s,push)=>B.options(s,opponent,push),
    perform(s,c,rows){
      if(c.op==='trial'){
        const item=spec.milestones[s.awards.stage];
        if(item){
          const earned=A.qualify(spec,s.awards,{...item,phase:'commit',searched:true,actor:s.actor,
            facts:['seen'],roster:s.members,blocked:false,previous:false});
          assert.equal(earned.length,2);rows.push(...earned);
        }else{
          const f=s.fight={party:['hero','ally'],place:'yard',slot:'trial',hp:[60],origins:[mark(4)]};
          s.members.ally.light={kind:'torch',until:600};
          B.create(s,f,opponent,[]);
          f.order=['hero','ally','enemies'];s.actor='hero';
        }
        return;
      }
      E.effect(rows,'turn',s.actor,s.fight.party,c.label+'.');
      assert.equal(B.advance(s,s.fight,opponent,c.key,rows),null);
    }
  });
  session=Desktop.open(path.join(temp,'play'),{...dm,view(state){
    latest=state.play;return dm.view(state);
  }});
}
function action(re,extra={}){
  const choice=view.actions.find(a=>re.test(a.label));
  assert(choice,'Missing '+re+' among '+view.actions.map(a=>a.label));
  const req={op:'choose',play,width,choice:choice.id,stamp:view.stamp,
    operation:(++serial).toString(16).padStart(32,'0'),...extra};
  view=session.handle(req);
  return req;
}
function confirm(){return action(/^Confirm/)}
function snapshot(){return [latest.dice,latest.sheets.hero.slots,latest.fight.hp,latest.fight.used]}
function lastSlot(B){
  const h=E.start({inventory:{entry:'yard'}},{play,seed:1,partyBuild:draft});
  h.members.hero.position=mark(0);
  h.members.ally.position=['floor',0,1];
  h.members.ally.light={kind:'torch',until:600};
  h.sheets.hero.slots[0]=1; // One previously spent, no refill on projection.
  const f=h.fight={party:['hero','ally'],place:'yard',slot:'trial',hp:[60],origins:[mark(4)]};
  const armored={...opponent,ac:23},rows=[];
  B.create(h,f,armored,[]);
  f.order=['hero','ally','enemies'];
  const keys=()=>{
    const offers=[];
    B.options(h,armored,(_,key)=>{if(key.action===adapter.id)offers.push(key)});
    return offers;
  };
  const offers=keys();
  assert.equal(offers.length,1);
  assert.equal(offers[0].slot,1);
  assert.equal(B.advance(h,f,armored,offers[0],rows),null);
  assert.equal(h.dice,4); // 17 + 5 vs 23. No damage roll.
  assert.deepEqual(h.sheets.hero.slots,[0,0,0]);
  assert(f.used&&!f.guided&&f.hp[0]===60);
  assert.equal(rows[0].line,'Guiding Bolt misses.');
  f.used=false;
  assert.deepEqual(keys(),[]);
  assert.throws(()=>B.advance(h,f,armored,offers[0],rows));
  assert.equal(h.dice,4);
  console.log('PASS N2.5 last slot, one attack die on a miss, no damage, no rider, no refill.');
}
function ordinary(B){
  reopen(B);
  view=session.handle({op:'new',play,draft,width});
  for(const level of [2,3]){
    action(/^Survey/);confirm();
    for(const who of ['hero','ally']){
      if(latest.actor!==who)action(/^Control/);
      const {picks}=C.house43.level(latest.sheets[who],level,{});
      action(/^Advance/,{advance:{level,picks}});
      assert.equal(latest.sheets[who].level,level);
    }
    action(/^Control/);
  }
  action(/^Begin encounter/);confirm();
  const before=structuredClone(latest);
  assert.deepEqual(snapshot(),[3,[4,2,0],[60],false]);
  const rank2=/^Guiding Bolt.*Practice sentinel.*Slot 2/;
  assert.equal(view.actions.filter(a=>/^Guiding Bolt/.test(a.label)).length,2);
  const initial=action(rank2);
  assert(view.pending);
  assert.deepEqual(snapshot(),[3,[4,2,0],[60],false]);
  const key=latest.pending.key;
  action(/^Cancel/);
  assert(!view.pending);
  assert.deepEqual(snapshot(),[3,[4,2,0],[60],false]);
  assert.throws(()=>session.handle(initial));
  function refuse(change){
    const h=structuredClone(before);
    change(h);
    const old=structuredClone(h);
    assert.throws(()=>B.advance(h,h.fight,opponent,key,[]));
    assert.deepEqual(h,old);
  }
  refuse(h=>h.fight.origins[0]=mark(3));
  refuse(h=>h.sheets.hero.slots[1]=0);
  refuse(h=>h.awards.members.hero.level=2);
  zone.cells[2].neighbors=[mark(1)];refuse(()=>{});zone.cells[2]=cell(2);
  witness.visible=false;refuse(()=>{});witness.visible=true;
  action(rank2);
  const paid=confirm();
  // Seed 1, three initiative draws, then 17 + 5 vs 13, 6+3+5+1+3.
  assert.deepEqual(snapshot(),[9,[4,1,0],[42],true]);
  assert.equal(latest.fight.guided.spell,'guiding-bolt');
  assert(!view.pending&&!view.actions.some(a=>rank2.test(a.label)));
  assert(latest.members.hero.lines.some(x=>x.includes('18 HP')));
  const saved=structuredClone(view),state=structuredClone(latest);
  reopen(B);
  view=session.handle({op:'resume',play,width});
  assert.deepEqual(view,saved);assert.deepEqual(latest,state);
  assert(session.hasReceipt(play,view.revision,paid.operation));
  assert.throws(()=>session.handle(paid));
  assert.deepEqual(session.handle({op:'resume',play,width}),saved);
  const expired=structuredClone(latest.fight);
  expired.round++;adapter.expire(expired);assert(expired.guided);
  expired.index++;adapter.expire(expired);assert(!expired.guided);
  action(/^End turn/);confirm();
  assert.equal(latest.actor,'ally');
  action(/^Attack ·/);confirm();
  assert(!latest.fight.guided);
  assert.equal(latest.dice,12); // rolls 9 and 12 with advantage, then one weapon die
  assert(latest.fight.hp[0]<42);
  assert.deepEqual(latest.sheets.hero.slots,[4,1,0]);
  console.log('PASS N2.5 earned Life cleric 3, measured Guiding Bolt 2, cancel, five refusals, ordinary cost, 18 radiant, SQLite cold replay, stale retry, advantage and expiry.');
}
try{
  const B=patched();
  if(!process.argv.includes('--last'))ordinary(B);
  if(!process.argv.includes('--ordinary'))lastSlot(B);
}finally{session?.close();fs.rmSync(temp,{recursive:true,force:true})}
