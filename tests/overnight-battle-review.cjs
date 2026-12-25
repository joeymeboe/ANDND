'use strict';
// A spell review must only move an intent to the current native decision.
// The native writer owns the only rolls, spending and subsequent combat.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {yard,memory}=require('./spell-house-return.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const E=require('../campaign/dm-house-events43.cjs'),Battle=require('../campaign/dm-house-battle43.cjs');
const {open}=require('../campaign/spell-house.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const play='c'.repeat(32),stamp='yard.combat.1';
const opponent={label:'Practice sentinel',dex:1,ac:13,attack:1,multi:1,damage:[1,2,0],type:'cold',immune:[],resist:[]};
const foe={id:'sentinel',maxHp:60,type:'humanoid',ac:13,reviewed:true,saves:{dex:1}};
const draft=K.party(K.defaults('cleric'),{...K.defaults('wizard'),name:'Echo'});
function fixture(first){
  const dm=yard(h=>{
    const f=h.fight={party:['hero','ally'],place:'yard',hp:[60],origins:[['floor',5,0]]};
    h.members.hero.light={kind:'torch',until:3600};
    Battle.create(h,f,opponent,[]);
    f.order=[first,first==='hero'?'ally':'hero','enemies'];h.actor=first;
  },{
    options:(s,push)=>Battle.options(s,opponent,push),
    status:()=> 'Practice combat.',
    perform(s,c,rows){
      E.effect(rows,'turn',s.actor,s.fight.party,c.label+'.');
      assert.equal(Battle.advance(s,s.fight,opponent,c.key,rows),null);
    }
  });
  const ordinary=dm.start({play,seed:1,partyBuild:draft}),head=dm.head(ordinary);
  const geometryFor=(s,actor)=>{
    const cells=Object.values(s.units).map(u=>u.position);
    return {mode:'room',id:'yard',actor,feet:5,cells,stamp,
      observers:{[actor]:{ids:Object.keys(s.units),cells,names:{sentinel:opponent.label}}},
      permitted:{[actor]:['magic-missile','fire-bolt','sacred-flame']},
      rays:cells.flatMap(from=>cells.map(to=>({from,to,clear:true,visible:true,cover:0})))};
  };
  const store=memory(),options={library,geometryFor,foes:[foe],opponent,play,rules:dm.rules,store,
    house:ordinary.play,place:'Practice yard',stamp,roomRounds:true,roomCombat:true,spellPreviews:true,
    componentsFor:()=>({armorProficient:true,canSpeak:true,freeHands:1,focusTypes:[],items:[]}),
    anchor:(_,p)=>({q:p[1],r:p[2],z:0}),draw:()=>assert.fail('isolated rolls forbidden')};
  const r=open(options),v=r.start();
  const label=first==='hero'?'Sacred Flame':'Magic Missile';
  const button=v.actions.find(a=>a.label.startsWith(label));
  assert(button,JSON.stringify(v.actions));
  assert(v.previews.some(p=>p.button===button.id));
  const review=r.request({op:'choose',play,width:320,stamp:v.stamp,choice:button.id,operation:'1'.repeat(32)});
  assert(review.pending);
  return {dm,ordinary,head,library,reader:open(options)};
}
const {review}=require('../campaign/spell-house-battle-return.cjs');
for(const first of ['hero','ally']){
  const source=fixture(first),{dm,reader}=source;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-room-review-'));
  let session;
  const width=390,operation='a'.repeat(32);
  const reopen=()=>{session?.close();session=desktop.open(dir,dm)};
  const handoff=(opts={})=>review({...source,session,operation,width,...opts});
  try{
    reopen();
    const start=session.handle({op:'new',draft,play,width});
    const before=reader.snapshot();
    for(const mutate of [s=>s.review.choice.targets[0]='other',s=>s.review.ticket.approval.rank++,
        s=>s.roomHost.dice++,s=>s.roomHost.sheets[first].slots[0]--]){
      const copy=structuredClone(before);mutate(copy.state);
      assert.throws(()=>handoff({reader:{snapshot:()=>copy}}));
    }
    assert.equal(session.handle({op:'resume',play,width}).stamp,start.stamp);
    const pending=handoff();
    assert.deepEqual(pending.sheet.slots,start.sheet.slots);
    reopen();assert.deepEqual(handoff(),pending);
    assert.throws(()=>handoff({operation:'b'.repeat(32)}));
    const q={op:'choose',play,width,choice:pending.actions.find(a=>a.verb==='confirm').id,
      stamp:pending.stamp,operation:'c'.repeat(32)};
    const result=session.handle(q);
    assert.equal(result.revision,2);assert(!result.pending);
    assert.equal(result.sheet.slots[0],start.sheet.slots[0]-Number(first==='ally'));
    assert(session.hasReceipt(play,2,q.operation));
    reopen();assert.throws(()=>handoff());
    assert.deepEqual(session.handle({op:'resume',play,width}),result);
    assert.deepEqual(reader.snapshot(),before);
  }finally{session?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
console.log('PASS N1 room review to native payment, both seats, N3 previews, N4 targets, stale/altered refusal, cold recovery and single roll owner.');
