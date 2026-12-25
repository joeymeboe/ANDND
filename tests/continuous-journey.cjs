'use strict';
// One in-memory save created on the prior reader. Resume before and after the
// stair, compare the two writers and verify the return waypoint public IDs.
const assert=require('node:assert/strict'),path=require('node:path');
const pack=require('../campaign/offline/pack/index.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const sync=require('../campaign/offline/sync/engine.cjs');
module.exports=function journey(phone){
  const play='d'.repeat(32),width=390;
  assert(!process.env.PRIOR_RULES&&!process.env.STAGED_RULES,'Use a verified data-only prior checkpoint');
  const load=(dir,name)=>require((dir?path.resolve(dir):path.resolve(__dirname,'..'))+'/campaign/'+name+'.cjs');
  const rooms=load(null,'dm-house-sources43').sources().rules.rooms;
  const desk=load(process.env.STAGED_RULES,'dm-house43').open();
  const host=load(process.env.STAGED_RULES,'offline/sync/engine').bind(desk,pack.generation);
  const queued=[];let preUpgrade=true;
  let n=0,last,cp,mobile=sync.bind(phone.dm,pack.generation);
  const q=fields=>({play,width,operation:(++n).toString(16).padStart(32,'0'),...fields});
  function commit(e,ask){
    const {next,row}=e.entry(cp,ask);
    if(preUpgrade){queued.push({ask,after:row.after});cp=next;return}
    const synced=host.entry(last,ask,row.after).next;
    assert.equal(synced.digest,next.digest);
    last=synced;cp=next;
  }
  function choose(e,dm,label){
    const {state,stamp}=e.inspect(cp);
    const action=dm.scene(state).actions.find(a=>a.verb===label||a.verb==='go'&&rooms[a.destination].name===label);
    assert(action,'Missing offer for '+label);
    commit(e,q({op:'choose',stamp,choice:action.id,routine:1}));
    if(cp.snapshot.state.play.pending)choose(e,dm,'confirm');
    return action.id;
  }
  desk.withPriorContent(reader=>reader.withPreviousSurvey(dm=>{
    assert.equal(dm.surveyVersion,4);
    const prior=sync.bind(dm,pack.generation);
    const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
    const draft=K.party(elf('ranger'),elf('paladin'));
    commit(prior,q({op:'new',draft,seed:1}));
    for(const step of ['follow','Portico','Foyer','Main hall'])choose(prior,dm,step);
    const pre=load(null,'dm-house43').open();
    assert.equal(pre.head(pre.restore(structuredClone(cp.snapshot.state),cp.snapshot.head)),cp.snapshot.head);
  }));
  preUpgrade=false;
  for(const {ask,after} of queued){
    const result=host.entry(last,ask,after);
    assert.equal(result.next.digest,after);
    last=result.next;
  }
  const snap=()=>phone.resume(structuredClone(cp),width,{graphics:true,orbit:2}).frame;
  const before=snap();
  assert(before?.floor?.world&&before.walk&&before.floor.crossings?.length,'first stair view');
  assert(!before.floor.waypoints?.some(r=>r.deck),'unused landing cannot become a destination');
  const start=structuredClone(cp);
  const ask=choose(mobile,phone.dm,'Upper hall');
  assert(before.floor.crossings.some(c=>c.id===ask));
  assert.equal(cp.snapshot.state.play.history[start.revision].survey,5);
  const now=snap(),back=now.floor.waypoints?.find(t=>t.deck===before.floor.key&&t.room===before.walk.key);
  assert(back&&now.floor.crossings.some(c=>c.id===back.via),'known return on remembered level');
  assert.notEqual(now.floor.key,before.floor.key);
  const expected=structuredClone(cp),m=cp.snapshot.state.play.members;
  assert.notDeepEqual(m.hero.position,m.ally.position);
  // A discarded head cannot spend the same crossing a second time.
  assert.throws(()=>mobile.entry(cp,q({op:'choose',choice:ask,stamp:mobile.inspect(start).stamp})));
  cp=structuredClone(start);last=structuredClone(start);mobile=sync.bind(phone.dm,pack.generation);
  assert.equal(choose(mobile,phone.dm,'Upper hall'),ask);
  assert.equal(cp.digest,expected.digest);
  assert.equal(choose(mobile,phone.dm,'Main hall'),back.via);
  const restored=snap();
  assert.equal(restored.floor.key,before.floor.key);
  assert(restored.floor.waypoints?.some(t=>t.deck===now.floor.key&&t.room===now.walk.key));
  assert.deepEqual(host.inspect(last).state.play.members,cp.snapshot.state.play.members);
  console.log('PASS offline stair, old queued approach, first look, paired landing, waypoint return, interrupted resume and staged sync');
};
