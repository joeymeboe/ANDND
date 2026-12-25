// Public, disposable single-class histories. Match the earlier world tests
// against earned grants. No new source permissions or game grants.
'use strict';
const assert=require('node:assert/strict');
const {library:lib}=require('../spell-engine/pilot.cjs');
const Learn=require('../../campaign/dm-spell-learning.cjs');
const Lists=require('../../campaign/dm-spell-lists.cjs');
const Prep=require('../../campaign/spell-preparation.cjs');
const Access=require('../../campaign/spell-access.cjs');
const {pick}=require('../dm-spell-learning.cjs');
const {one}=require('../spell-levels.cjs');
const {cold,hash}=require('./knowledge.cjs');
const {load}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {contingency}=require('../../campaign/spell-engine/contingency.cjs');
const rule=require('../../campaign/spell-levels/6/contingency.cjs');
const paths={
  wizard:['fireball','counterspell','fly','leomunds-tiny-hut','chain-lightning','circle-of-death',
    'create-homunculus','disintegrate','mass-suggestion','scatter'],
  cleric:['create-food-and-water','mass-healing-word','revivify','sending','speak-with-dead',
    'spirit-guardians','tongues','heal','heroes-feast','true-seeing','word-of-recall'],
  druid:['erupting-earth','transport-via-plants']
};
const grants=(c,id)=>Access.funding(c,id).filter(x=>x.mode==='slot').map(x=>x.rank);
function prepared(actor,cls){
  const host={actor,cls,level:13,books:['xge']},goals=paths[cls],wizard=cls==='wizard';
  let s;
  for(let n=1;n<=host.level;n++){
    const h={...host,level:n},v=Lists.view(lib,h),rows=Lists.lists(lib,h).options;
    const spells=rows.filter(id=>lib.lookup(id).level>0&&lib.lookup(id).level<=Math.ceil(n/2));
    const count=(cls==='druid'?2:3)+Number(n>=4)+Number(n>=10);
    const a={actor,cls,level:n,mods:wizard?{int:4}:{wis:4},
      cantrips:rows.filter(id=>lib.lookup(id).level===0).slice(0,count)};
    assert.equal(a.cantrips.length,count);
    const picks=[...new Set([...goals.filter(id=>spells.includes(id)),...spells])];
    const learned=wizard?picks.filter(id=>!s?.learned.flat().includes(id)).slice(0,n===1?6:2):[];
    s=n===1?Prep.create(v,a,{prepared:picks.slice(0,5),...wizard?{learned}:{}}):
      Prep.advance(v,s,a,learned);
    if(n===10)assert(!s.learned.flat().some(id=>lib.lookup(id).level===6));
  }
  const v=Lists.view(lib,host),window={kind:'long-rest',complete:true,bookAvailable:true,minutes:180};
  if(wizard){
    Lists.wizardCheck(lib,host,s.learned,[]);
    assert.throws(()=>Lists.wizardCheck(lib,{...host,books:[]},s.learned,[]));
    const swapped=cold(s);
    [swapped.learned[0][0],swapped.learned[10][0]]=[swapped.learned[10][0],swapped.learned[0][0]];
    assert.throws(()=>Prep.input(v,swapped));
  }
  const pool=Prep.input(v,s).learned;
  for(const id of goals)assert(pool.includes(id),id);
  const extras=pool.filter(id=>!goals.includes(id));
  const list=goals.concat(extras).slice(0,17);
  const read=t=>Access.derive(lib,Prep.input(v,cold(t)));
  assert.throws(()=>Prep.prepare(v,s,list,{...window,complete:false}));
  if(wizard)assert.throws(()=>Prep.prepare(v,s,list,{...window,bookAvailable:false}));
  const done=Prep.prepare(v,s,list,window);
  assert.throws(()=>Prep.prepare(v,s,list,{...window,minutes:done.minutes-1}));
  const c=read(done.state);assert.deepEqual(read(cold(done.state)),c);
  const removed=read(Prep.prepare(v,done.state,extras.slice(0,17),window).state);
  const ranks={};
  for(const id of goals){
    ranks[id]=grants(c,id);assert.deepEqual(ranks[id],one(id).scope.castRanks);
    assert.deepEqual(grants(removed,id),[]);
  }
  if(wizard)assert.deepEqual(Access.funding(removed,'leomunds-tiny-hut').map(g=>g.mode),['ritual']);
  if(cls==='druid')assert.throws(()=>Prep.input(Lists.view(lib,{...host,books:[]}),done.state));
  return {cls,history:hash(done.state),minutes:done.minutes,ranks};
}
function bard(actor){
  const h={actor,cls:'bard',level:14};
  let a=[];
  while(a.length<h.level){
    const o=Learn.options(lib,h,a),step=pick(o);
    if(o.level===1)step.learn[0]='cure-wounds';
    if(o.level===10){
      assert(!o.secrets.options.includes(rule.id));
      assert.throws(()=>Learn.advance(lib,h,a,{...step,secrets:[rule.id,step.secrets[1]]}));
    }
    if(o.level===14){
      assert(o.secrets.options.includes(rule.id));
      assert(!o.any.includes(rule.id));
      step.secrets[0]=rule.id;
    }
    a=Learn.advance(lib,h,a,step);
  }
  const replay=()=>Learn.replay(lib,h,cold(a),{cha:4}).caster;
  const c=replay();assert.deepEqual(c,replay());
  assert.throws(()=>Learn.replay(lib,{...h,level:13},cold(a),{cha:4}));
  const changed=cold(a);changed[9].secrets[0]=rule.id;
  assert.throws(()=>Learn.replay(lib,h,changed,{cha:4}));
  assert.deepEqual(grants(c,rule.id),[6,7]);
  return {history:hash(a),caster:c};
}
function activate(actor,rank,c){
  const {state:s,choice:q,scene}=load(actor,'field',false);
  s.sceneStamp='field';s.clock=100;
  Object.assign(s.units[actor],{hp:4,maxHp:30});
  const item={id:'ivory',type:'figurine',owner:actor,represents:actor,carried:true,quantity:1,copper:150000};
  s.casters[actor]={...c,components:{freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],items:[item]}};
  const linked={id:'cure-wounds',mode:'slot',provider:'class',rank:2};
  const lookup=state=>({offer:{actor,stamp:state.sceneStamp,condition:'hit',linked}});
  const handlers=[contingency(rule,lookup)],e=create(lib,scene,handlers);
  const journal=segment(lib,scene,s,handlers,{execute(state,cmd,draw){
    if(cmd.kind==='confirm')return e.commit(state,cmd.choice,cmd.quote,null,draw);
    if(cmd.kind==='activate')return e.activate(state,cmd.event,draw);
    assert.equal(cmd.kind,'elapsed');
    return e.progress(state,cmd.revision,cmd.seconds,false,draw);
  }});
  let record=journal.begin();
  const no=()=>assert.fail('unearned draw');
  function append(cmd,draw=no){
    record=cold(journal.append(record,cmd,draw));
    const restored=journal.restore(record);
    assert.deepEqual(restored,record.state);return restored;
  }
  const choice={...q,id:rule.id,rank,decision:'offer',targets:[actor]};
  const pending=append({kind:'confirm',choice,quote:e.quote(s,choice)});
  const last=append({kind:'elapsed',revision:pending.revision,seconds:599});
  assert.deepEqual(last.casters,s.casters);
  const armed=append({kind:'elapsed',revision:last.revision,seconds:1});
  const expected=cold(s.casters);for(const i of [2,rank])expected[actor].pools['slot-'+i].remaining--;
  assert.deepEqual(armed.casters,expected);
  const event={actor,instance:armed.contingencies[actor].instance,stamp:'field',revision:armed.revision,condition:'hit'};
  const out=append({kind:'activate',event},(d,i)=>{assert.equal(d,8);return [3,6][i]});
  assert.equal(out.units[actor].hp,17);assert(!out.contingencies[actor]);
  assert.deepEqual(out.casters,expected);
  assert.throws(()=>e.activate(out,{...event,revision:out.revision},no));
  return {rank,paidAt:armed.clock,hp:out.units[actor].hp,replay:hash(record)};
}
if(require.main===module){
  const rows=['hero','ally'].map(actor=>{
    const lists=Object.keys(paths).map(cls=>prepared(actor,cls));
    const b=bard(actor),casts=[6,7].map(rank=>activate(actor,rank,b.caster));
    return {actor,lists,bard:{history:b.history,casts}};
  });
  console.log(JSON.stringify(rows,null,2));
}
module.exports={paths,bard,prepared};
