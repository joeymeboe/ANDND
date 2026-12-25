// New temporary plays only. Do not log game data, packets, rolls or claims.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {isDeepStrictEqual:equal}=require('node:util');
const assert=require('node:assert/strict');
const previousRoot=path.resolve(__dirname,'../private/zerotier44/release60a/campaign');
const earlier=require(path.join(previousRoot,'dm-house43.cjs'));
assert(!earlier.open().routine,'Expected prior reader');
require('./overnight-routine-host-stage.cjs')();
const House=require('../campaign/dm-house43.cjs');
const {play,id,label,token,seed}=require('./overnight-routine-host-seed.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const {playReply}=require('../campaign/session-zero44.cjs');
const journal=require('../campaign/session-journal40.cjs');
const x=require('../campaign/dm-house-sources43.cjs').sources();
const R=require('../campaign/routine-actions.cjs');
const {tag}=require('../campaign/dm-house-events43.cjs');
const ask=require('../campaign/ask-dm47.cjs');
const pickup=Object.values(x.rules.actions).find(a=>a.label===label);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'routine-host-'));
const dir=name=>path.join(root,name);
function clone(from,to){fs.cpSync(dir(from),dir(to),{recursive:true,errorOnExist:true,force:false});fs.chmodSync(dir(to),0o700)}
function use(name,run,house=House,prior){
  const dm=house.open();
  const db=prior?desktop.openPlaytest(dir(name)):desktop.openCampaigns(dir(name),dm);
  const store=journal.open(dir(name));
  const send=(q,enhanced=true)=>JSON.parse(playReply(db,id,{play,width:320,...q,...(enhanced?{routine:1}:{})})).view;
  const resume=enhanced=>send({op:'resume'},enhanced);
  const read=()=>store.read(play);
  try{return run({dm,db,send,resume,read})}finally{store.close();db.close()}
}
const choose=(v,choice,n=100)=>({op:'choose',operation:token(n),stamp:v.stamp,choice});
const same=(a,b)=>assert(equal(a,b));
function matrix(dm,row){
  const {state,head}=row.snapshot,s=state.play;
  const raw=dm.scene(dm.restore(state,head)).actions.find(a=>a.label===label);
  const {target:key,id,op,verb,mode}=raw;
  const c={key,id,op,verb,mode,label};
  const test=(a=c,rules=x,shown=[a],state=s)=>R.ids(state,rules,head,[a],shown).includes(a.id);
  assert(test());
  const cases=[{cost:1},{minutes:1},{target:'ally'},{concentration:true},{on:'trigger'},{person:'unknown'},{skill:'check'},{grant:'changed'}];
  for(const patch of cases){
    const changed={rules:{...x.rules,actions:{...x.rules.actions,[key]:{...pickup,...patch}}}};
    assert(!test(c,changed));
  }
  assert(!test({...c,mode:'replace'}));
  assert(!test(c,x,[c,{...c,id:'other'}]));
  assert(!test(c,x,[{...c,label:label+' · 1 min'}]));
  assert(!test(c,x,[]));
  for(const action of ['ability','go','unknown','platform','give','gate']){
    const terms={key,op:action,verb,mode,label};
    const forged={...terms,id:tag([head,terms])};
    assert(!test(forged));
    assert.throws(()=>dm.choose(state,{id:forged.id,head,routine:1}));
  }
  for(const patch of [{fight:{}},{pending:{}},{world:{returning:true}},{doors:{test:{lever:s.actor}}}])
    assert(!test(c,x,[c],{...s,...patch}));
  const different=dm.choose(state,{head,id:dm.view(dm.restore(state,head)).actions.find(a=>a.verb==='switch').id});
  assert.throws(()=>dm.choose(different,{head:dm.head(different),id,routine:1}));
  const exit=dm.view(dm.restore(state,head)).actions.find(a=>a.verb==='go');
  assert(exit);assert.throws(()=>dm.choose(state,{head,id:exit.id,routine:1}));
  assert(dm.choose(state,{head,id:exit.id}).play.pending);
}
function proof(db,view){
  let dispatch=0;
  const adapter={status:()=>({state:'ready',binding:'offline-fixture'}),
    send({packet,current}){
      assert(current());dispatch++;
      const index=packet.actions.indexOf(label);assert(index>=0);
      return {state:'complete',used:true,result:{kind:'action',index}};
    }};
  const a=ask.create(db,adapter);
  const request=q=>a.handle('synthetic',{play,actor:view.actor,stamp:view.stamp,...q});
  const question='Can I take the wine glasses?';
  const spec={op:'dm-review',question,typed:true,reasoning:1};
  const old=request(spec);
  assert(!old.packet?.actions.includes(label));
  const edit=request({...spec,routine:1});
  assert.equal(edit.state,'reviewed');assert.equal(dispatch,0);
  const review=request({...spec,routine:1}),ref={review:review.review,operation:review.operation};
  assert.equal(dispatch,0);
  const reply=request({op:'dm-send',...ref});
  assert.equal(reply.state,'complete');
  assert(reply.result.choice===view.actions.find(a=>a.label===label).id&&reply.result.label===label);
  same(request({op:'dm-send',...ref}),reply);
  assert.equal(dispatch,1);
  const status=()=>request({op:'dm-status',...ref});
  same(status(),reply);
  return {choice:reply.result.choice,status,close:a.close};
}
function exercise(){
  if(process.argv[2]==='--prior-only')return priorPending();
  fs.mkdirSync(dir('seed'),{mode:0o700});
  const old=seed(dir('seed'));
  for(const name of ['direct','ask','legacy'])clone('seed',name);
  let retry,base,after;
  use('direct',({dm,db,resume,read,send})=>{
    const v=resume(),a=v.actions.find(a=>a.label===label);
    assert(a.routine===true&&v.actor===old.actor&&v.stamp===old.stamp);
    same(v.actions.map(({routine,...a})=>a),old.actions);
    base=read();matrix(dm,base);
    retry=choose(v,a.id);
    assert.throws(()=>send({...retry,direct:true}));
    assert.throws(()=>send({...retry,routine:2},false));
    same(read(),base);
    send(retry); // Response lost.
    after=read();
    assert.equal(after.revision,base.revision+1);
    assert(db.hasReceipt(play,after.revision,retry.operation));
    const p=after.snapshot.state.play;
    same(p.history.at(-1),{id:a.id,routine:1});
    assert(!p.pending&&p.owners[pickup.grant]===v.actor&&p.counts[pickup.grant]===x.rules.items[pickup.grant].units);
  });
  use('direct',({read,resume,send})=>{
    const v=resume();
    assert(!v.pending&&!v.actions.some(a=>a.label===label));
    assert.throws(()=>send(retry));
    assert.throws(()=>send({...retry,operation:token(101)}));
    assert.throws(()=>send({...retry,stamp:v.stamp,operation:token(102)}));
    same(read(),after);
  });
  use('ask',({db,resume,send,read})=>{
    const v=resume(),p=proof(db,v);
    try{
      same(read(),base); // No selection or declined reply.
      send(choose(v,p.choice));
      same(read(),after);
      assert.equal(p.status().state,'stale');
      same(read(),after);
    }finally{p.close()}
  });
  use('ask',({resume,read})=>{assert(!resume().pending);same(read(),after)});
  use('legacy',({send})=>assert(send(retry,false).pending));
  clone('legacy','cancel');
  function settle(name,verb,prior){
    return use(name,({resume,send,read})=>{
      const v=resume();assert(v.pending&&!v.actions.some(a=>a.routine));
      const result=send(choose(v,v.actions.find(a=>a.verb===verb).id,101));
      assert(!result.pending);
      return read();
    },House,prior);
  }
  const normal=settle('legacy','confirm');
  const body=({history,revision,...rest})=>rest;
  same(body(normal.snapshot.state.play),body(after.snapshot.state.play));
  assert.equal(normal.revision,after.revision+1);
  assert(!settle('cancel','cancel').snapshot.state.play.owners[pickup.grant]);
  function priorPending(){
    assert.notEqual(earlier.open().revision,House.open().revision);
    let priorCopies=0;
    fs.mkdirSync(dir('before'),{mode:0o700});
    const v=seed(dir('before'),earlier);
    use('before',({send})=>assert(send(choose(v,v.actions.find(a=>a.label===label).id),false).pending),earlier);
    clone('before','beforeCancel');
    for(const [name,verb] of [['before','confirm'],['beforeCancel','cancel']]){
      const saved=settle(name,verb,true);
      assert.equal(!!saved.snapshot.state.play.owners[pickup.grant],verb==='confirm');
      priorCopies++;
    }
    assert.equal(priorCopies,2);
    return priorCopies;
  }
  const priorCopies=priorPending();
  console.log(JSON.stringify({direct:after.revision-base.revision,ordinary:normal.revision-base.revision,
    sameGameplay:true,sendDispatches:1,replyWrites:0,matchingSuggestion:true,staleRefused:true,priorCopies}));
}
try{const count=exercise();if(count)console.log(JSON.stringify({priorCopies:count}))}finally{fs.rmSync(root,{recursive:true,force:true})}
