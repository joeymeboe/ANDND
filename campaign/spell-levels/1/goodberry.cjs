'use strict';
// 2014 PHB pp. 60, 246. The host validates the caster, target and payment.
// Keep the field reader's ten-berry default and preserve each batch's expiry.
const {berries}=require('../../session-powers43.cjs');
module.exports=Object.freeze({
  id:'goodberry',level:1,
  spec(){
    return {target:{kind:'creature',range:0,sight:false},material:{id:'mistletoe'}};
  },
  apply(state,choice){
    const owner=choice.actor, caster=state.casters[owner];
    const until=state.clock+86400;
    if(!Number.isSafeInteger(state.clock)||state.clock<0||!Number.isSafeInteger(until))
      throw Error('Invalid Goodberry clock.');
    // A separate grant can give a Life cleric this spell. Never grant it here.
    const life=caster.cls==='cleric'&&caster.subclass==='life';
    const heal=1+(life?2+choice.rank:0);
    state.berries=berries(state).concat({owner,count:10,heal,until});
  }
});
