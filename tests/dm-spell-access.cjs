'use strict';
const assert=require('node:assert/strict');
const {pilot,library:lib}=require('./spell-engine/pilot.cjs');
const X=require('../campaign/dm-spell-access.cjs');
const L=require('../campaign/dm-spell-lists.cjs'),P=require('../campaign/spell-preparation.cjs');
const A=require('../campaign/dm-spell-awards.cjs'),K=require('../campaign/dm-spell-learning.cjs');
const {pick}=require('./dm-spell-learning.cjs');
const seat=['hero','ally'],cold=x=>JSON.parse(JSON.stringify(x));
const stop=()=>assert.fail('unexpected roll');
const mods={int:3,wis:3,cha:2,con:2};
function record(actor,cls,level,subclass=null){
  return {edition:lib.edition,revision:L.digest,mods,policy:{actor,cls,level,subclass,books:['tce']}};
}
function cleric(actor){
  const r=record(actor,'cleric',1,'subclass-phb-cleric-life');
  const a={actor,cls:'cleric',level:1,subclass:r.policy.subclass,mods,always:['bless','cure-wounds'],
    cantrips:['guidance','light','resistance']};
  r.book=P.create(L.view(lib,r.policy),a,{prepared:['bane','command','healing-word','detect-magic']});
  r.feats=[{group:'feat-tce-fey-touched',actor,verified:true,since:1,ability:'cha',selected:'bless'}];
  return r;
}
function wizard(actor){
  const r=record(actor,'wizard',1);
  const learned=['identify','alarm','magic-missile','shield','charm-person','feather-fall'];
  r.book=P.create(L.view(lib,r.policy),{actor,cls:'wizard',level:1,mods,
    cantrips:['light','fire-bolt','message']},{learned,prepared:learned.slice(2)});
  return r;
}
function known(actor,cls,n,subclass=null){
  const r=record(actor,cls,n,subclass);
  r.steps=[];
  for(let level=1;level<=n;level++)r.steps.push(pick(K.options(lib,r.policy,r.steps)));
  return r;
}
function host(records){
  return {revision:1,records,balances:X.start(lib,records),spellItems:[],spellAwards:[],awardsActive:true};
}
function control(actor){
  const other=seat.find(k=>k!==actor);
  const h=host({[actor]:cleric(actor),[other]:wizard(other)});
  const proof={actor,group:'dmg-reward-481',instance:'recovery',revision:L.digest,verified:true};
  h.spellAwards.push({proof,state:A.issued(proof)});
  h.spellItems=[
    {instance:'recovery',group:'dmg-item-236',remaining:8,held:true,holder:actor,attunedTo:actor,
      propertiesActive:true,attunementVerified:true},
    {instance:'detect',group:'dmg-item-281',remaining:1,held:true,holder:actor},
    {instance:'scroll',group:'item-spell-scroll',quantity:1,identified:true,held:true,owner:other,
      ref:lib.reference('magic-missile')}];
  return h;
}
function exercise(){
  const rows=[];let denials=0;
  const deny=f=>{assert.throws(f);denials++};
  for(const actor of seat){
    const {other}=pilot(actor),h=control(actor);
    const menu=(host,id,k=actor)=>X.query(lib,host,k,id).routes;
    const blessing=menu(h,'bless');
    assert.deepEqual(blessing.map(t=>[t.provider,t.mode,t.stat,t.count]),[
      ['class','slot','wis',2],['feat-tce-fey-touched','use','cha',1],['feat-tce-fey-touched','slot','cha',2]]);
    assert.deepEqual(menu(h,'identify',other).map(t=>t.mode),['ritual']);
    assert.equal(X.query(lib,h,other,'magic-missile').external.length,1);
    assert.equal(X.query(lib,h,actor,'magic-missile').external.length,0);
    assert.equal(menu(h,'greater-restoration').length,1);
    const offers=menu(h,'lesser-restoration');
    assert.deepEqual(offers.map(x=>[x.kind,x.cost]),[['staff',2],['award',2]]);
    for(const change of [
      r=>r.book.actor.always.pop(),r=>r.book.actor.always.push('shield'),r=>r.book.actor.cantrips.pop(),
      r=>r.book.actor.mods.int++,r=>r.revision='expired',r=>r.grants=[],r=>r.feats[0].actor=other,
      r=>r.feats[0].since++,r=>r.feats[0].verified=false,r=>r.policy.optional=true,
      r=>r.book.actor.subclass=null,r=>r.book.actor.actor=other,r=>r.steps=[]
    ]){
      const test=cold(h);change(test.records[actor]);deny(()=>menu(test,'bless'));
    }
    const lost=cold(h);lost.spellItems[0].holder=other;
    assert.deepEqual(menu(lost,'lesser-restoration').map(x=>x.kind),['award']);
    deny(()=>X.project(lib,lost,offers[0]));
    const double=cold(h);double.spellItems.push(double.spellItems[0]);deny(()=>menu(double,'identify'));
    const unverified=cold(h);unverified.spellItems[0].attunementVerified=false;
    assert.equal(menu(unverified,'lesser-restoration').length,1);
    const stale=cold(h);stale.spellAwards[0].state.remaining=4;
    deny(()=>X.project(lib,stale,offers[1]));
    const wrong=cold(h);wrong.balances[actor]=wrong.balances[other];deny(()=>menu(wrong,'bless'));
    const wand=menu(h,'detect-magic').find(x=>x.kind==='wand');
    assert.equal(wand.count,1);
    for(const route of [...blessing,...offers,wand]){
      const {state:s,choice,engine}=pilot(actor),components=s.casters[actor].components;
      const {id,mode,rank,provider,kind}=route;
      Object.assign(s,{spellItems:h.spellItems,spellAwards:h.spellAwards,awardsActive:true});
      s.casters[actor]={...X.project(lib,h,route),components};
      const q={...choice,id,mode,rank,provider};
      if(id==='detect-magic')q.targets=[];
      if(id==='lesser-restoration'){
        q.condition='toxin';q.targets=[other];
        s.units[other].position={q:1,r:0};s.units[other].conditions=[{id:'toxin',kind:'poisoned'}];
      }
      const plan=engine.plan(s,q),paid=engine.commit(s,q,plan.approval,null,stop);
      const result=X.settle(lib,h,route,s,paid,stop),current=result.host;
      assert.deepEqual(result,X.settle(lib,cold(h),cold(route),cold(s),cold(paid),stop));
      assert.deepEqual(current.balances[other],h.balances[other]);
      assert.deepEqual(X.restore(lib,current,actor).pools,result.state.casters[actor].pools);
      assert.equal(current.spellItems[0].remaining,kind==='staff'?6:8);
      assert.equal(current.spellAwards[0].state.remaining,kind==='award'?4:6);
      if(kind==='wand'){
        assert.equal(current.spellItems[1].remaining,0);
        assert.deepEqual(menu(current,id).map(x=>x.mode),['slot','ritual']);
      }
      const beforeSlots=X.restore(lib,current,actor).pools['slot-1'].remaining;
      assert.equal(beforeSlots,mode==='slot'?1:2);
      deny(()=>X.settle(lib,current,route,s,paid,stop));
      const changed=cold(paid);changed.casters[actor].pools['slot-1'].remaining++;
      deny(()=>X.settle(lib,h,route,s,changed,stop));
      deny(()=>X.project(lib,h,{...route,cost:0}));
      rows.push({actor,id,provider,mode,kind,slots:beforeSlots,staff:current.spellItems[0].remaining,
        award:current.spellAwards[0].state.remaining});
      if(kind==='personal'&&mode==='use'){
        const advanced=cold(current),rec=advanced.records[actor];
        rec.policy.level=2;rec.book=P.advance(L.view(lib,rec.policy),rec.book,{...rec.book.actor,level:2});
        const removed=rec.feats.pop();advanced.revision++;
        assert.deepEqual(menu(advanced,'bless').map(g=>g.provider),['class']);
        rec.feats.push(removed);advanced.revision++;
        assert.deepEqual(menu(advanced,'bless').map(g=>g.mode),['slot','slot']);
        const rest={actor,revision:advanced.revision,id:'break',verified:true,edition:lib.edition,serial:1,
          kind:'long',outcome:'cancel'};
        const aborted=X.recover(advanced,rest);assert.equal(menu(aborted,'bless').length,2);
        const done={...rest,revision:aborted.revision,serial:2,id:'rest',outcome:'complete'};
        deny(()=>X.recover(aborted,{...done,verified:false}));
        const restored=X.recover(aborted,done);assert.equal(menu(restored,'bless').length,3);
        assert.deepEqual(X.recover(restored,cold(done)),restored);
        deny(()=>X.recover(restored,{...done,kind:'short'}));
        assert.deepEqual(restored.balances[other],h.balances[other]);
        rows.push({actor,kind:'recovery',afterLoss:1,afterReturn:2,aborted:2,completed:3,replayed:3});
      }
    }
    const knownPath=known(actor,'warlock',3);
    const pact=X.rebuild(lib,knownPath);
    assert.equal(pact.pactRank,2);
    assert(pact.grants.every(g=>!g.pool||g.pool==='pact'&&g.rank===2));
    const forged=cold(knownPath);forged.steps[0].learn[0]='fireball';deny(()=>X.rebuild(lib,forged));
    const missing=cold(knownPath);missing.steps.pop();deny(()=>X.rebuild(lib,missing));
    const changed=cold(h);changed.records[other].book.learned[0][0]='counterspell';
    deny(()=>menu(changed,'identify',other));
  }
  return {rows,denials};
}
if(require.main===module){
  const result=exercise(),data=JSON.stringify(result)+'\n';
  if(process.argv.includes('--write')){
    const fs=require('node:fs'),dir=__dirname+'/../evidence/production/spells/2/r9';
    fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(dir+'/access.json',data,{flag:'wx'});
  }
  console.log(JSON.stringify({records:result.rows.length,refused:result.denials}));
}
module.exports={record,cleric,wizard,known,control,host};
