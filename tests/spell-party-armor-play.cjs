'use strict';
// Unmodified starting builds, ordinary host decisions and offline queue.
// No synthetic positioning, advancement, concentration rows or bypasses.
const A=require('node:assert/strict'),{createHash}=require('node:crypto');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const powers=require('../campaign/session-powers43.cjs');
const {generation}=require('../campaign/offline/pack/read.cjs');
const sync=require('../campaign/offline/sync/engine.cjs'),M=require('../campaign/offline/sync/phone.cjs');
const digest=x=>createHash('sha256').update(x).digest('hex');
const play='7'.repeat(32),faith='shield-of-faith';
const target=(id,t)=>a=>a.op==='ability'&&a.target.id===id&&a.target.target===t;
const own=target('guidance','hero'),ward=target(faith,'ally');
function journey(prior=false){
  const draft=K.party(K.defaults('cleric'),{...K.defaults('wizard'),name:'Pip'});
  let dm,phone,engine,cp,raw=null,n=0;
  const store={read:()=>raw,write:(id,old,next)=>{A.equal(id,play);A.equal(old,raw);raw=next}};
  function connect(){
    dm=require('../campaign/dm-house43.cjs').open();
    phone=M.open({dm,generation,store});engine=sync.bind(dm,generation);
  }
  function commit(q){
    const request={play,width:390,operation:(++n).toString(16).padStart(32,'0'),...q};
    cp=phone.commit(request);
    return request;
  }
  const live=()=>cp.snapshot.state.play;
  const scene=()=>dm.scene(engine.inspect(cp).state);
  const ac=()=>powers.armor(live(),'ally',C.profile(live().sheets.ally));
  const proof=()=>({head:cp.snapshot.head,queue:digest(raw),checkpoint:cp.digest,revision:live().revision});
  function reopen(){
    const old=proof();
    connect();cp=phone.checkpoint(play);engine.inspect(cp);
    A.deepEqual(proof(),old);
  }
  function choose(match,auto=true){
    const row=scene().actions.find(typeof match==='string'?a=>a.op===match:match);
    A(row,'Missing legal choice');
    const request=commit({op:'choose',stamp:engine.inspect(cp).stamp,choice:row.id,routine:0});
    if(auto&&live().pending)choose('confirm');
    return request;
  }
  connect();commit({op:'new',seed:7,draft});
  choose('follow');choose('go');choose(a=>a.destination==='street');
  choose(own);
  const start=raw,before=proof(),balance=live().sheets.hero.slots[0],clock=live().clock,base=ac();
  const keep=()=>{
    A.equal(live().sheets.hero.slots[0],balance);A.equal(live().clock,clock);A.equal(ac(),base);
    A(live().checkAids.some(r=>r.id==='guidance'&&r.caster==='hero'&&r.target==='hero'));
    A(!live().concentrations);
  };
  keep();reopen();keep();
  const available=scene().actions.find(ward);
  A.equal(!!available,!prior);
  if(prior)return {result:before};
  A(available.label.includes('Pip')&&available.label.includes('Ends current concentration'));
  choose(ward,false);keep();A(live().pending);choose('cancel');keep();reopen();keep();
  choose(ward,false);reopen();A(live().pending);keep();
  const confirm=choose('confirm'),paid=raw;
  const protectedOnce=()=>{
    A.equal(live().sheets.hero.slots[0],balance-1);
    A.equal(live().clock,clock+6);A.equal(ac(),base+2);
    A(!live().checkAids);
    A.deepEqual(live().concentrations,[{caster:'hero',spell:faith,targets:['ally'],left:99,wardSlot:1}]);
    A(!scene().actions.some(ward));
  };
  protectedOnce();reopen();protectedOnce();
  cp=phone.commit(confirm);A.equal(digest(raw),digest(paid));protectedOnce();
  A.throws(()=>phone.commit({...confirm,operation:'f'.repeat(32)}));A.equal(digest(raw),digest(paid));
  const after=proof();
  choose(own,false);choose('cancel');protectedOnce();reopen();protectedOnce();
  choose(own);A(!live().concentrations);A.equal(ac(),base);
  A.equal(live().sheets.hero.slots[0],balance-1);A.equal(live().clock,clock+12);
  A.equal(live().checkAids[0].id,'guidance');reopen();
  return {start,dm,result:{before,after,reverse:proof(),base,protected:base+2,
    slots:balance,spent:1,seconds:6,left:99,cancelledBothWays:true,duplicateSafe:true,offlineReopen:true}};
}
function main(prior=false){console.log(JSON.stringify(journey(prior).result,null,2))}
module.exports={journey,main};
if(require.main===module)main(process.argv.includes('--prior'));
