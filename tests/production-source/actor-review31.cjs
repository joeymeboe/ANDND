'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {review}=require('../../campaign/production-source/actor_review31.cjs');
const {load}=require('../../campaign/production-source/actor-cast.cjs');
const {digest,wire}=require('../../campaign/rules-expansion/record.cjs');
const counts={refusals:0,retries:0,reopens:0,charges:0,refreshes:0,cancelled:0,
  memberReceipts:0,cohorts:0,collectiveGrants:0,actionsApplied:0};
function refuse(fn){assert.throws(fn);counts.refusals++;}
function read(key){
  const root=path.resolve(__dirname,'../../private/campaigns/production-source'),file=path.join(root,key+'.json');
  for(const f of [path.resolve(root,'../..'),path.dirname(root),root,file]){
    const s=fs.lstatSync(f);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(f===file?s.isFile()&&s.nlink===1:s.isDirectory());
  }
  return fs.readFileSync(file,'utf8');
}
function run(){
  const raw=read('actor-review31'),d=JSON.parse(raw),b=d.budget;
  refuse(()=>review('player',raw));refuse(()=>review('editor',raw+' '));
  const r=review('editor',raw);
  const make=(actor,mayAct=true,qualified=true)=>({actor,mayAct,qualified});
  const sequence=[make('one'),make(b.owner),make('one',null),make('two',false),make('one',true,null),
    make('two',true,false),make('one'),make('two'),make(b.owner),make('two'),make('one'),make(b.owner),make('two')];
  const scope={play:'fixture',source:b.owner,members:['one','two'],order:sequence.map((z,i)=>({id:'t'+i,...z}))};
  const head=digest(wire(scope));
  const api=r.turns(scope,head);
  refuse(()=>r.turns({...scope,source:'another'},head));
  const duplicate={...scope,order:[scope.order[0],scope.order[0]]};
  refuse(()=>r.turns(duplicate,digest(wire(duplicate))));
  let s=api.start();
  const cmd=(verb,x={})=>({request:'c'+s.revision,verb,revision:s.revision,turn:scope.order[s.next]?.id,...x});
  function send(verb,more={}){
    const x=cmd(verb,more),before=wire(s),next=api.send(s,x);
    assert.equal(before,wire(s));assert.deepEqual(api.send(next,x),next);counts.retries++;
    assert.deepEqual(next.entries.at(-1).result.permissions,[]);
    s=next;
  }
  function resume(){
    const cp=api.checkpoint(s);
    s=r.turns(scope,head).restore(cp.text,cp.head);counts.reopens++;
    const fake=wire({...s,balance:b.maximum+1});
    refuse(()=>api.restore(fake,digest(fake)));
  }
  const choose={owner:b.owner,option:b.option};
  for(const [i,turn] of scope.order.entries()){
    assert.equal(s.next,i);
    refuse(()=>api.send(s,cmd('end')));refuse(()=>api.send(s,cmd('offer',choose)));
    send('start');
    if(turn.actor===b.owner)assert.equal(s.balance,b.maximum);
    refuse(()=>api.send(s,cmd('offer',choose)));
    send('end');
    if(turn.actor===b.owner){
      refuse(()=>api.send(s,cmd('offer',{...choose,turn:turn.id})));
      continue;
    }
    if(![6,9,12].includes(i)){
      refuse(()=>api.send(s,cmd('offer',choose)));
      send('skip');continue;
    }
    assert.equal(s.balance,b.maximum);
    for(const z of [b.unpriced[0].digest,b.unpriced[1].digest,'other'])refuse(()=>api.send(s,cmd('offer',{...choose,option:z})));
    refuse(()=>api.send(s,cmd('offer',{...choose,owner:turn.actor})));
    send('offer',choose);resume();
    const ticket={owner:b.owner,proposal:s.pending};
    refuse(()=>api.send(s,cmd('skip')));refuse(()=>api.send(s,cmd('end')));
    send('cancel',ticket);counts.cancelled++;
    assert.equal(s.balance,b.maximum);
    send('offer',choose);
    refuse(()=>api.send(s,cmd('confirm',ticket)));
    const receipt={owner:b.owner,proposal:s.pending},prior=api.checkpoint(s);
    const confirm=cmd('confirm',receipt);send('confirm',receipt);
    assert.deepEqual(api.send(api.restore(prior.text,prior.head),confirm),s);
    assert.equal(s.balance,b.maximum-b.price);assert(s.balance>0&&s.balance<b.price);
    refuse(()=>api.send(s,cmd('offer',{...choose,turn:turn.id})));
    resume();
  }
  assert.equal(s.next,scope.order.length);
  counts.charges=s.charges.length;counts.refreshes=s.refreshes.length;
  assert.equal(counts.charges,3);assert.equal(counts.refreshes,3);
  const files={cast:read('actor-cast-v1'),outcomes:read('outcome-program'),rules:read('rules')};
  const host=load(files),observer=r.observation(files);
  const actor={level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[]};
  const actors=JSON.parse(files.cast);
  const entry=actors.encounters.find(e=>e.id===d.group.together);
  for(const lead of ['one','two']){
    const signal={id:'signal',visit:'here',actor:lead,verb:'encounter',source:entry.id,trigger:entry.trigger};
    const past={id:'sample',party:scope.members.map(id=>({...actor,id})),
      visits:['here','back'].map(id=>({id,place:entry.at,present:[...scope.members]})),signals:[signal]};
    const local=host.create(past);
    let state=local.start();
    function step(verb,values={},attestation=null){
      const cmd={verb,revision:state.revision,request:'r'+state.revision,visit:state.current,...values};
      state=local.send(state,cmd,{revision:cmd.revision,visit:cmd.visit,signal:attestation,play:past.id});
    }
    function compare(){
      const cp=local.checkpoint(state);
      return observer(past,cp,cp.head);
    }
    step('arrive',{visit:'here'});refuse(compare);
    step('offer',{actor:lead,signal:signal.id},signal);refuse(compare);
    step('cancel',{actor:lead,proposal:state.pending.proposal});refuse(compare);
    step('offer',{actor:lead,signal:signal.id},signal);
    step('commit',{actor:lead,proposal:state.pending.proposal},signal);
    const receipt=compare();
    assert.equal(receipt.collective,null);assert.equal(receipt.authority,null);assert.deepEqual(receipt.permissions,[]);
    assert.equal(new Set(receipt.members).size,2);
    counts.memberReceipts+=receipt.members.length;counts.cohorts++;
    const held=local.checkpoint(state);
    refuse(()=>observer(past,held,'f'.repeat(64)));
    const fake=structuredClone(state);
    fake.roles[0].cohort[0]=d.group.service[0];
    const text=wire(fake),bad=digest(text);
    refuse(()=>observer(past,{text,head:bad},bad));
    step('arrive',{visit:'back'});refuse(compare);
    refuse(()=>observer(past,held,local.checkpoint(state).head));
  }
  console.log(wire(counts));
}
try{run()}catch(e){
  const lines=String(e.stack).match(/(?:actor.review31|actor-cast|record)\.cjs:\d+/g)||[];
  console.error('Actor budget comparison failed.',lines.slice(0,6).join(' '));process.exitCode=1;
}
