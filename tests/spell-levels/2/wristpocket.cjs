'use strict';
const {assert,eq,cold,hash,p,event,change,replay,dismiss,advance}=require('../3/catnap.cjs');
const {fixture,paid,token,deny,suppress,dispel}=require('./immovable-object.cjs');
const h=require('../../../campaign/spell-levels/2/wristpocket.cjs');
function test(actor='hero',rank=2,mode='slot'){
  const f=fixture(actor,h,rank,mode),{s,other}=f;
  deny(f,t=>t.units.token.heldBy=other);deny(f,t=>t.units[actor].held=[]);
  deny(f,t=>t.localChoice.exclusive=false);deny(f,t=>t.casters[actor].components.freeHands=0);
  deny(f,t=>t.units.token.position=p(1,0));deny(f,t=>t.units[actor].items.push('token'));
  if(mode==='ritual'){
    deny(f,t=>t.casters[actor].components.items=[]);
    deny(f,t=>t.context='room');
  }
  const {next:n,receipt}=paid(f),serial=token.objectInstance;
  eq(n.effects[0].until,n.clock+3600);eq(n.effects[0].concentration,true);
  function hidden(t){
    assert(!t.units.token);eq(t.units[actor].held,[]);eq(t.units[actor].items,['pack']);
    eq(t.wristpockets[actor].stored.instance,serial);
  }
  hidden(n);hidden(advance(n,3599));
  const t=change(n,actor),get=event(t,actor,'retrieve',actor,{...token,freeHand:true,handlingApproved:true});
  for(const extra of [{freeHand:false},{handlingApproved:false},{actor:other},{item:'pack'},{objectInstance:'fake'},
    {kind:'return',exclusive:true},{revision:t.revision-1},{instance:0}])
    assert.throws(()=>h.action(t,{...get,...extra}));
  const duplicate=cold(t);duplicate.units.copy=cold(s.units.token);
  assert.throws(()=>h.action(duplicate,get));
  const full=cold(t);full.units[actor].held=['pack','other'];
  assert.throws(()=>h.action(full,get));
  const masked=suppress(t);hidden(masked);
  assert.throws(()=>h.action(masked,{...get,revision:masked.revision}));
  const unmasked=advance(masked,30);hidden(unmasked);
  const inHand=replay(unmasked,x=>h.action(x,{...get,revision:x.revision}));
  eq(inHand.units,s.units);eq(inHand.turn.actions,0);eq(inHand.wristpockets[actor].stored,null);
  eq(dismiss(inHand,actor).units,s.units);eq(advance(inHand,3600).units,s.units);
  const back={...get,kind:'return',exclusive:true,revision:inHand.revision};
  assert.throws(()=>h.action(inHand,back));
  const later=change(inHand,actor);back.revision=later.revision;
  const substituted=cold(later);substituted.units.token.instance='replacement';
  assert.throws(()=>h.action(substituted,back));
  const absent=cold(later);absent.units[actor].held=[];
  assert.throws(()=>h.action(absent,back));
  const again=replay(later,x=>h.action(x,back));hidden(again);eq(again.turn.actions,0);
  const away=cold(again);Object.assign(away.units[actor],{place:'hall',position:p(4,0)});away.revision++;
  function dropped(end){
    assert(!end.wristpockets&&!end.effects.length);
    eq(end.units.token,{...s.units.token,place:'hall',position:p(4,0),heldBy:null,carriedBy:null});
    eq(end.units[actor].held,[]);eq(end.units[actor].items,['pack']);
    eq(advance(end,5).units,end.units);
  }
  const expired=replay(away,x=>advance(x,3570));
  dropped(expired);dropped(dismiss(away,actor));dropped(dispel(away,actor,actor));
  const bad=cold(away);bad.units.token=cold(s.units.token);
  assert.throws(()=>dismiss(bad,actor));eq(bad.wristpockets[actor].stored.instance,serial);
  return {spell:h.id,actor,rank,mode,duration:3600,casting:n.clock-s.clock,
    receipt,retrieved:hash(inHand),returned:hash(again),expired:hash(expired)};
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test(),null,2));
