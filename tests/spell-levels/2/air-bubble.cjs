'use strict';
const {assert,point,view,setup,cold}=require('../../dm-spell-instant.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {advance,event}=require('../../../campaign/spell-engine/links.cjs');
const h=require('../../../campaign/spell-levels/2/air-bubble.cjs');
const none=()=>assert.fail('Unexpected die');
function fixture(actor='hero',rank=2){
  const f=setup(h,actor,rank),{s,q,other}=f;
  s.casters[actor].components.canSpeak=false;
  s.casters[actor].components.items=[];
  s.units[other].position=point(12);
  for(const k of [actor,other])Object.assign(s.units[k],{willing:true,respiration:{
    form:'current',heads:{left:'lungs',right:'lungs',center:'gills'}}});
  const globes=[{target:other,head:'left'}];
  if(rank>2){
    q.targets.push(actor);
    globes.push({target:actor,head:'left'},{target:other,head:'center'});
    for(let i=3;i<1+2*(rank-2);i++){
      const head='spare-'+i;
      s.units[actor].respiration.heads[head]=head;
      globes.push({target:actor,head});
    }
  }
  q.decision=s.localChoice.token;
  Object.assign(s.localChoice,{place:'room',subjects:[...q.targets],globes});
  return f;
}
function cast(f){
  const {s,q,engine,actor,other}=f,start=cold(s),quote=engine.quote(s,q);
  const book=segment(library,view,s,[h]),cmd={kind:'confirm',choice:q,quote,replace:quote.replace};
  const rec=book.append(book.begin(),cmd,none),n=book.restore(cold(rec));
  assert.deepEqual(n,rec.state);assert.deepEqual(s,start);assert.equal(n.turn.actions,0);
  const pool='slot-'+q.rank;
  assert.equal(n.casters[actor].pools[pool].remaining,s.casters[actor].pools[pool].remaining-1);
  assert.deepEqual(n.units,s.units);assert.deepEqual(n.last.rolls,[]);assert.equal(n.last.local.id,h.id);
  assert.equal(n.effects.filter(e=>e.spell===h.id).length,q.targets.length);
  assert.throws(()=>book.append(rec,cmd,none));
  assert.equal(h.freshAir(n,other,'left'),true);assert.equal(h.freshAir(n,other,'right'),true);
  assert.equal(h.freshAir(n,other,'center'),q.rank>2);assert.equal(h.freshAir(n,actor,'left'),q.rank>2);
  for(const {target,head} of s.localChoice.globes)assert(h.freshAir(n,target,head));
  const end=advance(n,86399);
  assert(h.freshAir(end,other,'right'));assert(!h.freshAir(advance(end,1),other,'left'));
  const source=n.effects.find(e=>e.target===other&&e.spell===h.id);
  const off=event(n,{kind:'suppress',by:'field',until:6,revision:n.revision,reviewed:true,source},none);
  assert(!h.freshAir(off,other,'left'));assert(h.freshAir(advance(off,6),other,'left'));
  const removed=event(n,{kind:'dispel',revision:n.revision,reviewed:true,actor,target:other,rank:7,mod:4},none);
  assert(!h.freshAir(removed,other,'left'));assert.equal(h.freshAir(removed,actor,'left'),q.rank>2);
  const changed=cold(n);
  changed.units[other].respiration.form='replacement';
  assert(!h.freshAir(changed,other,'right'));
  return {actor,rank:q.rank,globes:s.localChoice.globes.length,receipt:hash(rec)};
}
function check(){
  const rows=[];
  for(const k of ['hero','ally'])for(let rank=2;rank<=7;rank++)rows.push(cast(fixture(k,rank)));
  const f=fixture(),{s,q,engine,actor,other}=f;
  const old=engine.quote(s,q);
  for(const edit of [
    x=>x.units[other].willing=false,x=>x.units[other].hidden=true,x=>x.units[other].dead=true,
    x=>x.blocked=true,x=>x.units[other].position=point(13),x=>x.units[other].place='elsewhere',
    x=>x.casters[actor].components.freeHands=0,x=>x.localChoice.reviewed=false,
    x=>x.localChoice.subjects=[actor],x=>x.localChoice.globes[0].head='none',
    x=>x.localChoice.globes.push({target:other,head:'center'}),x=>x.localChoice.stamp='stale'
  ]){
    const stale=cold(s);edit(stale);assert.throws(()=>engine.quote(stale,q));
  }
  assert.throws(()=>engine.quote(s,{...q,targets:[actor]}));
  const changed=cold(s);changed.units[other].respiration.heads.left='new';
  assert.throws(()=>engine.commit(changed,q,old,old.replace,none));
  const up=fixture('ally',3);up.s.localChoice.globes[2].head='left';
  assert.throws(()=>up.engine.quote(up.s,up.q));
  return {id:h.id,rows};
}
if(require.main===module)console.log(JSON.stringify(check(),null,2));
module.exports={fixture,cast};
