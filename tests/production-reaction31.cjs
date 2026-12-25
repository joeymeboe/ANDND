// Play both permitted encounter templates from ordinary vault requests.
// No hand-edited actors, enemy profiles or predetermined hit outcomes.
'use strict';
const a=require('node:assert/strict');
const {Area:A,AreaStore:V,Square:S,Characters:C}=require('../campaign/game-runtime.cjs');
const {session,engage,floodgate}=require('../campaign/autoplay-linked.cjs');
function run(){
  const pack=require('../private/player-content/Pugilist-3.5.json');
  const partyBuild=C.defaults(pack.id,pack),area=floodgate(),map=area.encounter.map;
  const sampled=new Set();
  for(const second of [false,true]){
    const r=session(area,second?7:22,{partyBuild});
    r.begin();
    if(second){
      a.equal(engage(r),'victory');
      r.send({kind:'wait'});
      for(const id of ['enter','ascend']){
        r.send({kind:'passage',id});
        if(r.board.walk)r.send({kind:'finish'});
      }
    }
    r.send({kind:'engage'});
    if(r.board.walk)r.send({kind:'finish'});
    let above=0;
    for(let n=0;n<40;n++){
      const b=r.board.battle,actorId=b.pending?.actorId??b.active,h=b.units.hero;
      if(b.pending?.kind==='bloodied')break;
      const intent=b.pending?.kind==='tie'?{kind:'tie',target:'hero'}:
        b.pending?{kind:'react',accept:false}:
        actorId==='guardian'||!b.units[actorId].hp?{kind:'auto'}:
        {kind:'act',aim:{action:actorId==='hero'&&h.bonus&&h.moxie===3?'stick':'end'}};
      r.send({kind:'tactic',actorId,intent});
      const after=r.board.battle.units.hero;
      if(after.hp<h.hp&&after.hp*2>after.maxHp){
        a.notEqual(r.board.battle.pending?.kind,'bloodied');
        above++;
      }
    }
    a(above>0);
    a.equal(r.board.battle.pending.kind,'bloodied');
    r.reload();
    const b=r.board.battle,h=b.units.hero;
    sampled.add(b.units.guardian.cls);
    a.equal(b.pending.actorId,'hero');
    a.equal(h.moxie,2);a.equal(h.bloodied,1);
    a.equal(h.hp,second?14:19);a.equal(h.maxHp,38);
    const decision=accept=>({kind:'tactic',actorId:'hero',intent:{kind:'react',accept}});
    const branch=V.advanceBoard(r.slot,S.step(map,r.board,decision(false)));
    V.inspect(branch,true);
    const read=x=>[x.moxie,x.tempHp,x.bloodied];
    a.deepEqual(read(branch.board.actors.hero),[2,0,1]);
    a.deepEqual(read(r.board.actors.hero),[2,0,1]);
    r.send(decision(true));r.reload();
    a.deepEqual(read(r.board.actors.hero),[3,7,0]);
    a.throws(()=>S.step(map,r.board,decision(true)));
  }
  a.deepEqual(sampled,new Set(['wolf','armor']));
  console.log('PASS two permitted foes. No offer above half HP, one at half and one below. Both restored before choice and after acceptance. Declines preserved the charge. Duplicate acceptance refused.');
}
try{run()}catch(e){
  console.error('Reaction check failed',e.name,e.stack?.split('\n').filter(s=>s.includes('production-reaction31.cjs')).slice(0,3));
  process.exitCode=1;
}
