'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const assert=require('node:assert/strict');
const S=require('../campaign/dm-spell-special.cjs'),X=require('../campaign/dm-spell-access.cjs');
const Access=require('../campaign/spell-access.cjs'),G=require('../campaign/dm-spell-grants.json');
const {library:lib,scene,pilot}=require('./spell-engine/pilot.cjs'),{known,record}=require('./dm-spell-access.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const seats=['hero','ally'],cold=x=>JSON.parse(JSON.stringify(x));
const groups=G.groups.filter(g=>['EI','ED'].includes(g.feature)||g.id==='subclass-phb-monk-shadow');
const saved=new Map(),subject={verified:true,key:'guardian',type:'fiend',canWrite:true};
function fixture(actor,group,n){
  const g=groups.find(r=>r.id===group),level=n??g.routes[0].min;
  const key=[actor,g.class,level].join();
  if(!saved.has(key))saved.set(key,g.class==='warlock'?known(actor,g.class,level):record(actor,g.class,level));
  const r=cold(saved.get(key)),entry={group,since:g.routes[0].min};
  r.policy.books.push('xge');
  const f=r.features={actor,verified:true,learned:[entry],serial:0,used:[],blocked:[]};
  if(g.class==='monk')Object.assign(f,{path:g.feature==='ED'?'four-elements':'shadow',ki:level});
  if(group.endsWith('chains-of-carceri'))f.pact='Chain';
  if(group.endsWith('far-scribe')||group.endsWith('ancient-secrets')){
    f.pact='Tome';f.book={owner:actor,inHand:true,present:true,instance:'journal',names:['guardian']};
  }
  if(group.endsWith('ancient-secrets'))entry.choices=['alarm','identify'];
  return {r,p:X.rebuild(lib,r),g};
}
function advance(actor,group,level,id){
  const s=fixture(actor,group,level),{r,p}=s;
  return {...s,choices:S.offers(lib,p,r,id,subject)};
}
function test(){
  const rows=[];let deny=0;
  const refuse=fn=>{assert.throws(fn);deny++};
  for(const actor of seats)for(const g of groups){
    const {p,r}=fixture(actor,g.id),first=g.routes[0];
    for(const t of g.routes){
      const spells=g.id.endsWith('ancient-secrets')?['alarm','identify']:t.spells;
      for(const id of spells){
        const before=cold(r),options=S.offers(lib,p,r,id,subject);
        assert(options.length,g.id+' '+id);
        const o=options[0],granted=S.project(lib,p,r,o,subject);
        assert.equal(o.stat,g.class==='monk'?'wis':'cha');
        assert.equal(o.rank,g.gate==='invocation-and-warlock-slot-and-use'?p.pactRank:lib.lookup(id).level);
        assert.equal(o.ki,t.resource?Number(t.usage?.[1]??0):0);
        assert.deepEqual(r,before);
        assert.deepEqual(S.offers(lib,p,cold(r),id,subject),options);
        assert.equal(granted.grants.at(-1).provider,g.id);
        const less=cold(r);less.features.learned[0].since=first.min-1;
        refuse(()=>S.offers(lib,p,less,id,subject));
        const below=fixture(actor,g.id,first.min-1);
        refuse(()=>S.offers(lib,below.p,below.r,id,subject));
        const wrong=cold(r);wrong.features.actor=actor==='hero'?'ally':'hero';
        refuse(()=>S.offers(lib,p,wrong,id,subject));
        refuse(()=>S.project(lib,p,r,{...o,serial:1},subject));
        if(o.mode==='use'&&!o.scribe){
          const q={actor,id,mode:o.mode,provider:o.provider,rank:o.rank,targets:o.target?[o.target]:[]};
          const spec={verbal:true,somatic:true,material:{id:'paid'}};
          const applied=S.bind(granted,granted.grants.at(-1),q,spec);
          assert.equal(!applied.material,o.waive);assert(applied.verbal&&applied.somatic);
          const paid=Access.spend(granted,q);
          const result=S.settle(lib,p,paid,r,o,q,subject);
          assert.equal(result.record.features.serial,1);
          refuse(()=>S.settle(lib,p,paid,result.record,o,q,subject));
          const again=(sub=subject)=>S.offers(lib,result.caster,result.record,id,sub);
          if(o.daily||o.chain)assert.deepEqual(again(),[]);
          if(o.pact)assert.equal(result.caster.pools.pact.remaining,p.pools.pact.remaining-1);
          if(o.ki)assert.equal(result.record.features.ki,p.level-o.ki);
          if(o.target)refuse(()=>S.bind(granted,granted.grants.at(-1),{...q,targets:['unrelated']},spec));
          if(o.chain){
            assert.equal(again({...subject,key:'different'}).length,1);
            assert.deepEqual(again({...subject,key:'other',type:'humanoid'}),[]);
          }
          if(o.daily||o.chain||o.ki){
            const e={actor,edition:lib.edition,featureSerial:1,kind:'short',outcome:'complete',verified:true};
            const short=S.recover(result.record,e);
            assert.equal(short.features.ki,result.record.features.ki);
            if(o.daily||o.chain)assert.deepEqual(S.offers(lib,p,short,id,subject),[]);
            const long=S.recover(short,{...e,featureSerial:2,kind:'long',meditatedMinutes:30});
            assert(S.offers(lib,p,long,id,subject).length);
            refuse(()=>S.recover(long,e));
          }
        }else if(o.scribe||o.mode==='ritual'){
          const lost=cold(r);lost.features.book.inHand=false;
          assert.deepEqual(S.offers(lib,p,lost,id,subject),[]);
        }
        rows.push({actor,group:g.id,id,level:p.level,rank:o.rank,mode:o.mode,ki:o.ki,daily:o.daily,pact:o.pact});
      }
    }
  }
  for(const actor of seats)for(const [n,cap] of [[3,1],[4,1],[5,2],[8,2],[9,3],[12,3],[13,4],[16,4],[17,5]]){
    const {r,p,choices}=advance(actor,'optionalfeature-phb-sweeping-cinder-strike',n,'burning-hands');
    assert.equal(choices.length,cap);
    assert(choices.every((o,i)=>o.rank===i+1&&o.ki===i+2));
    r.features.ki=1;
    assert.deepEqual(S.offers(lib,p,r,'burning-hands'),[]);
  }
  return {groups:groups.length,rows,deny};
}
function joined(){
  const cases=[],never=()=>assert.fail('unexpected roll');
  for(const actor of seats)for(const [group,id,level,handler] of [
    ['optionalfeature-phb-eternal-mountain-defense','stoneskin',17,require('../campaign/spell-levels/4/stoneskin.cjs')],
    ['optionalfeature-phb-eldritch-sight','detect-magic',2,null]
  ]){
    const {r,p,choices:[o]}=advance(actor,group,level,id);
    const {state:s,choice,other}=pilot(actor);
    const q={...choice,id,rank:o.rank,provider:o.provider,mode:o.mode,targets:o.target?[actor]:[]};
    const engine=create(lib,scene,handler?[handler]:[]);
    s.casters[actor]=S.project(lib,p,r,o);
    s.casters[actor].components={items:[],focusTypes:[],canSpeak:true,freeHands:1,armorProficient:true};
    const original=cold(s);
    const plan=engine.plan(s,q);
    assert.equal(plan.debit.feature.ki,o.ki);assert.equal(plan.approval.material,null);
    if(o.target)assert.throws(()=>engine.quote(s,{...q,targets:[other]}));
    const paid=engine.commit(s,q,plan.approval,null,never),out=S.settle(lib,p,paid.casters[actor],r,o,q);
    assert.deepEqual(s,original);assert.deepEqual(paid,engine.commit(cold(s),cold(q),cold(plan.approval),null,never));
    assert(paid.effects.some(e=>e.spell===id&&e.caster===actor));
    if(o.ki)assert.equal(out.record.features.ki,12);
    assert(equal(out.caster.pools,p.pools));
    cases.push({actor,id,ki:o.ki});
  }
  return cases;
}
if(require.main===module){
  if(process.argv.includes('--joined'))console.log(JSON.stringify(joined()));
  else{
    const r=test();
    if(process.argv.includes('--write'))require('node:fs').writeFileSync(
      __dirname+'/../evidence/production/spells/2.6/r10/eligibility.json',JSON.stringify(r)+'\n',{flag:'wx'});
    console.log(JSON.stringify({groups:r.groups,checks:r.rows.length,deny:r.deny}));
  }
}
module.exports={fixture};
