'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {digest,wire}=require('../../campaign/rules-expansion/record.cjs');
const {review}=require('../../campaign/production-source/actor_review31.cjs');
const {bind}=require('../../campaign/production-source/turn-windows38.cjs');

function read(...parts){
  let folder=path.resolve(__dirname,'../../private');
  for(const name of ['campaigns','production-source',...parts]){
    const s=fs.lstatSync(folder);
    assert(s.uid===process.getuid()&&s.isDirectory()&&!(s.mode&0o077));
    folder=path.join(folder,name);
  }
  const s=fs.lstatSync(folder);
  assert(s.uid===process.getuid()&&s.isFile()&&s.nlink===1&&!(s.mode&0o077));
  return fs.readFileSync(folder,'utf8');
}
function run(){
  const actor=read('actor-review31.json'),clocks=read('optical-v1','delayed-context37.json');
  const b=JSON.parse(actor).budget;
  const stats={anchors:2,replays:0,denied:0,interruptions:0};
  const deny=f=>{assert.throws(f);stats.denied++;};
  const order=[
    ['one',true,true], [b.owner,true,true], ['two',null,true], ['one',true,false], ['two',true,true],
    ['one',true,true], [b.owner,true,true], ['two',true,true], ['one',true,true]
  ].map(([actor,mayAct,qualified],i)=>({id:'turn'+i,actor,mayAct,qualified}));
  const scope={play:'offline',source:b.owner,order,members:['one','two']};
  const head=digest(wire(scope)),api=review('editor',actor).turns(scope,head);
  const editor=()=>bind('editor',actor,clocks,scope,head),z=editor();
  deny(()=>bind('player',actor,clocks,scope,head));
  deny(()=>bind('editor',actor,clocks+' ',scope,head));
  deny(()=>bind('editor',actor+' ',clocks,scope,head));
  deny(()=>bind('editor',actor,clocks,{...scope,play:'different'},head));
  let state=api.start(),all=[],fork;
  const cp=()=>api.checkpoint(state),origin=cp();
  const compare=(from,to)=>z.compare(from,to,{from:from.head,to:to.head});
  function step(verb,extra={}){
    const from=cp(),cmd={verb,request:'r'+state.revision,revision:state.revision,turn:order[state.next].id,...extra};
    state=api.send(state,cmd);
    const to=cp(),result=compare(from,to);
    assert.deepEqual(result,editor().compare(from,to,{from:from.head,to:to.head}));stats.replays++;
    assert.deepEqual(compare(to,to).captured,[]);
    assert.deepEqual(api.send(state,cmd),state);
    assert(!result.permissions.length&&!result.audience.length&&result.effect===null&&result.elapsed===null);
    assert.equal(result.pending,verb==='offer');
    assert.equal(result.paused,['pending','choice'].includes(state.phase));
    if(result.paused)stats.interruptions++;
    all.push(...result.captured);
    assert.deepEqual(compare(origin,to).captured,all);
    if(['offer','cancel','confirm','skip'].includes(verb))assert.equal(result.captured.length,0);
    deny(()=>compare(to,from));
    deny(()=>z.compare(from,to,{from:from.head,to:from.head}));
  }
  const choose={owner:b.owner,option:b.option};
  for(let i=0;i<order.length;i++){
    step('start');step('end');
    if([1,6].includes(i))continue;
    if(i===4||i===7){
      step('offer',choose);
      const ticket={owner:b.owner,proposal:state.pending};
      if(i===4){
        const branch=api.send(state,{request:'fork',revision:state.revision,verb:'confirm',turn:order[i].id,...ticket});
        fork=api.checkpoint(branch);
        step('cancel',ticket);step('offer',choose);
        step('confirm',{owner:b.owner,proposal:state.pending});
      }else{step('cancel',ticket);step('skip');}
    }else step('skip');
  }
  assert.deepEqual(all.map(x=>x.observed),['withheld','refresh','withheld','withheld','opportunity',
    'withheld','refresh','opportunity','opportunity']);
  assert.equal(new Set(all.map(x=>x.id)).size,9);
  assert.equal(state.charges.length,1);
  const end=cp();
  deny(()=>compare(fork,end));deny(()=>compare({...origin,head:end.head},end));
  deny(()=>compare({...origin,elapsed:1},end));
  const modified=wire({...state,balance:0});
  deny(()=>compare(origin,{head:digest(modified),text:modified}));
  console.log('PASS',JSON.stringify({...stats,occurrences:all.length,opportunities:3,withheld:4,refreshes:2,charges:1}));
  console.log('HOLD rehearsal only. Two exact turn anchors, no elapsed time, calendar, effects, recipients or production writer.');
}
try{run();}catch{process.exitCode=1;console.log('Turn comparison failed.');}
