'use strict';
// Compare the static subset with the earlier pilot on the changed paths.
const assert=require('node:assert/strict');
module.exports=local=>{
  const {Characters:C}=local('game-runtime'),K=C.house43.creator;
  const room=local('mystic10/powers-room'),rules=local('mystic10/powers-rules');
  const E=local('dm-house-events43');
  const spec={hp:42,dex:0,label:'Training target',resist:['acid'],immune:['cold']};
  const pilot=require('../campaign/mystic/release-author.cjs').pilot().stage();
  const expected=require('../campaign/mystic/powers-room.cjs');
  const companion=K.defaults('fighter');
  const map={status:'measured',cells:[{at:[1,0,0],neighbors:[[1,1,0]]},{at:[1,1,0],neighbors:[[1,0,0]]}]};
  const api={C,E,feet:local('session-room-attacks').feet,zone:()=>map,
    foeName:()=>spec.label,ward:()=>false,endSanctuary:()=>{},fallenFoe:()=>{}};
  for(const [order,discipline,seat,mode,cost] of [
    ['blade','corrosive-metabolism','ally','corrosive-touch',2],
    ['faceless','psychic-assault','hero','psionic-blast',1],
    ['avatar','psionic-restoration','ally','energy-beam',0]]){
    const draft=rules.starter(C,'June',{order,discipline});
    const pilotDraft=pilot.starter('June',{order,discipline});
    assert.deepEqual(draft,pilotDraft);
    const partyBuild=seat==='hero'?K.party(draft,companion):K.party(companion,draft);
    const s=E.start({inventory:{entry:'lab'}},{play:'b'.repeat(32),seed:7,partyBuild});
    s.actor=seat;s.members[seat].position=[1,0,0];s.members[seat].light={kind:'test',until:600};
    s.fight={place:'lab',slot:'test',party:[seat],hp:[42],origins:[[1,1,0]],effects:{[seat]:{}},order:[seat],index:0};
    const a=s.sheets[seat];
    assert.deepEqual(a,pilot.C.house43.creator.actor(pilotDraft,seat));
    assert.deepEqual(C.profile(a).mystic.learning,pilot.C.profile(a).mystic.learning);
    const offer=[];
    room.options(api,s,spec,(action,key,label,params)=>offer.push({action,key,...params}));
    const cmd=offer.find(c=>c.mode===mode&&c.cost===cost&&(!c.element||c.element==='cold'));
    assert(cmd);
    const expectedState=structuredClone(s),rows=[],ref=[];
    assert.throws(()=>room.advance(api,s,s.fight,spec,{...cmd,cost:4},rows));
    assert.deepEqual(s,expectedState);
    expected.advance({...api,C:pilot.C},expectedState,expectedState.fight,spec,cmd,ref);
    room.advance(api,s,s.fight,spec,cmd,rows);
    assert.deepEqual(rows,ref);assert.deepEqual(s,expectedState);
  }
  console.log('Static host matched three pilot builds, psi, rolls, defenses and effects with no development imports.');
};
