'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('./journey54.cjs');
const {Characters:C}=require('../../../campaign/game-runtime.cjs'),K=C.house43.creator;
const dm=require('../../../campaign/dm-house43.cjs').open();
function setup(){
 const partyBuild=K.party(K.defaults('barbarian'),K.defaults('bard'));
 const f=fixture({partyBuild},dm);
 f.train();
 f.reach('mine-den-patrol-charge');
 const pick=key=>f.offers().find(a=>a.target?.action===key||a.target?.spell===key);
 return {f,pick};
}
module.exports={setup};
if(require.main===module){
 const {f,pick}=setup(),start=f.state,command={head:dm.head(start),id:pick('end').id};
 const prior=dm.withPriorStance(old=>old.choose(start,command));
 assert(!prior.play.history.at(-1).stance);
 assert(!prior.play.fight.effects.hero.engaged);
 const json=state=>JSON.parse(JSON.stringify(state));
 assert.equal(dm.head(dm.restore(json(prior),dm.head(prior))),dm.head(prior));
 f.act(pick('end'));
 assert.equal(f.state.play.history.at(-1).stance,1);
 assert(f.state.play.fight.effects.hero.engaged);
 const fake=json(f.state);delete fake.play.history.at(-1).stance;
 assert.throws(()=>dm.restore(fake,dm.head(f.state)));
 f.resume();
 f.act(pick('end'));assert.equal(f.state.play.actor,'hero');
 f.act(pick('rage'));f.act(pick('end'));
 assert(f.state.play.fight.effects.hero.rageUntil);
 f.resume();
 console.log('Authenticated prior and current commands, mutation rejection, paid Rage and next turn retained');
}
