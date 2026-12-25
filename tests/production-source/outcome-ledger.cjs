'use strict';
// Private approved rehearsal data, aggregate output only. No live slots.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {load}=require('../../campaign/production-source/outcome-ledger.cjs');
const {prepare}=require('../../campaign/production-source/introductory.cjs');
const {memory}=require('../../campaign/autoplay-linked.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const root=path.resolve(__dirname,'../../private/campaigns');
const read=name=>{
  const target=path.join(root,name);
  for(let p=target;;p=path.dirname(p)){
    const s=fs.lstatSync(p);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(p===target?s.isFile()&&s.nlink===1:s.isDirectory());
    if(p===path.dirname(root))break;
  }
  return fs.readFileSync(target,'utf8');
};
const tag=x=>digest(A.canonical(x)),copy=structuredClone;
const totals={completed:0,stops:0,defeats:0,withdrawals:0,victories:0,shared:0,solo:0,
  inventories:0,conflicts:0,reports:0,replays:0,reopens:0,cancellations:0,refusals:0,commands:0,retries:0,
  interrupted:0,rolls:0,failedChecks:0,reportStops:0,boardTurns:0,forgedReceipts:0,permissions:0};
const deny=fn=>{assert.throws(fn);totals.refusals++};
let stage='preflight';
function run(){
  const staged=read('production-maps/intro.andnd'),review=read('production-source/intro.json');
  const source=JSON.parse(review),area=A.read(staged);
  const code=load({staged,review});
  deny(()=>load({staged,review:review+' '}));deny(()=>load({staged:staged+' ',review}));
  const trials=read('stage7/interior/consequence.json');
  assert.equal(digest(trials),'cd5476f68aacf1fbc47e63b4807fabf470d91eaeb1b5a70789786e0d99dc35bf');
  const tapes=JSON.parse(trials).map(t=>t.snapshot.board);
  const refs=read('production-source/introductory-review.json');
  const defs=JSON.parse(refs),rules=defs.rules;
  const owner=prepare({source:read('stage7/interior/outcome.json'),staged,review:source,
    manifest:JSON.parse(read('production-maps/intro.json'))},JSON.parse(read('production-maps/landmarks.json')),
    '68061f65e1511289e778294969f107cef10eca5248a64634a606b43e8b0a4c2f',refs,
    '96d041ec20bc8c91737a70ecd669a881e2c1a477daa203607ab0a689ec1d2a59',
    read('production-source/introductory-boundaries.json'),
    'ff945bca178d51ab8c131e8e57f47a2c45f81d4ffef304e222a9ec88a2c000b5');
  const trialFact=area.encounter.victoryFact,people=['hero','ally'];
  const creator=f=>source.events.find(x=>x.fact===f);
  const endings=source.events.filter(e=>e.on==='finish');
  const special=source.events.find(e=>e.needs?.includes(trialFact));
  const forced=endings.find(e=>e.needs.includes(special.fact));
  const alternate=endings.find(e=>e!==forced&&e.at===forced.at);
  const rolled=endings.find(e=>e.at!==forced.at);
  const gate=source.routes.find(r=>r.id===rules.concealedRoute);
  const results=new Set(),ownership=new Set();
  const traits=()=>({small:false,trained:false,tools:false});
  let h,s,config;
  const slot=()=>({area,play:s.reader,board:s.board,draft:''});
  const open=()=>code.open(slot(),tag(slot()));
  const who=()=>s.reader.actor;
  const at=()=>s.reader.at[who()];
  const other=()=>people.find(k=>k!==who());
  function use(action,evidence={}){
    const cmd=h.issue(s,action,evidence);
    const next=h.send(s,cmd);
    assert.deepEqual(h.send(next,cmd),next);
    s=next;totals.commands++;totals.retries++;
  }
  const readAction=command=>({type:'reader',command});
  function issue(verb,id){use(readAction(id?{verb,id}:{verb}))}
  function reset(seed,lead){
    config={play:'a'.repeat(24),seed,party:{hero:traits(),ally:traits()}};
    h=owner.open(config);s=h.begin();
    if(lead==='ally')issue('switch');
    issue('group');
  }
  function reach(dest){
    const queue=[[at(),[]]],seen=new Set();
    for(const [from,steps] of queue){
      if(from===dest){for(const id of steps)issue('go',id);return}
      if(seen.has(from))continue;
      seen.add(from);
      for(const r of area.routes)if(!r.needs?.length){
        if(r.from===from)queue.push([r.to,steps.concat(r.id)]);
        if(r.to===from)queue.push([r.from,steps.concat(r.id)]);
      }
    }
    assert.fail();
  }
  function attempt(e){
    reach(e.at);
    issue('check',e.id);
    const pending=s;
    issue('cancel');
    assert.deepEqual(s.reader.rolls,pending.reader.rolls);
    assert.deepEqual(s.reader.known,pending.reader.known);
    issue('check',e.id);issue('confirm');
    const passed=s.reader.rolls.at(-1).success;
    if(!passed)totals.failedChecks++;
    totals.rolls++;
    return passed;
  }
  function prove(e){
    for(const key of e.needs||[]){
      if(s.reader.known[who()].includes(key))continue;
      const step=creator(key);
      assert(step);
      if(step.needs?.length&&!prove(step))return false;
      if(step.on==='talk'){
        reach(area.people.find(p=>p.id===step.person).at);
        issue('talk',step.person);
      }else if(step.on==='inspect'){
        reach(step.at);
        const record=defs.events.find(r=>r.id===step.id);
        assert.equal(record.category,'inspect');
        use({type:'inspect',object:record.target});
      }else if(step.on==='check'){
        if(!attempt(step))return false;
      }else {
        assert.equal(step.on,'reveal');
        reach(step.at);issue(step.on,step.id);
      }
      assert(s.reader.known[who()].includes(key));
    }
    return true;
  }
  function blocked(e){
    reach(e.at);
    assert(!P.options(area,s.reader).some(o=>o.id===e.id));
    deny(()=>h.send(s,h.issue(s,readAction({verb:e.on,id:e.id}))));
  }
  function stash(mask){
    const expected={};
    for(const item of area.items){
      const role=mask%3;mask=Math.floor(mask/3);
      expected[item.id]=role?people[role-1]:item.at;
      if(!role)continue;
      if(item.at===rules.inside){
        reach(gate.from);
        assert(attempt(creator(gate.needs[0])));
        use({type:'door',operation:'pull'});
        use({type:'door',operation:'prop'},{supported:true});
        issue('go',gate.id);use({type:'container'});
      }else reach(item.at);
      issue('take',item.id);
      if(who()!==people[role-1]){issue('give',item.id);issue('confirm')}
      if(item.at===rules.inside)issue('go',gate.id);
    }
    assert.deepEqual(s.reader.owners,expected);
    return tag(expected);
  }
  function board(tape){
    reach(area.encounter.at);
    use({type:'board',operation:'enter'});
    for(const intent of tape.history){
      use({type:'board',operation:'play'},{revision:s.board.revision,intent});
      totals.boardTurns++;
    }
    assert.deepEqual(s.board,tape);
    if(tape.outcome==='defeat'){
      assert.equal(open().phase,'defeat');
      assert(!s.reader.ending&&!s.reader.cleared);
      deny(()=>h.send(s,h.issue(s,{type:'board',operation:'leave'})));
      deny(()=>h.send(s,h.issue(s,readAction({verb:'switch'}))));
      totals.defeats++;return;
    }
    use({type:'board',operation:'leave'});
    if(tape.outcome==='withdrawal'){
      assert.equal(open().phase,'withdrawal');
      assert(!s.reader.cleared&&!s.reader.ending);
      totals.withdrawals++;
    }else{
      assert(s.reader.cleared&&tape.outcome==='victory');
      const r=s.reader.history.filter(e=>e.action.verb==='victory');
      assert.equal(r.length,1);
      for(const k of people)assert.equal(s.reader.known[k].includes(trialFact),r[0].audience.includes(k));
      totals.victories++;
    }
  }
  function forecast(plan,verb,index){
    return plan.command({actor:who(),verb,receipt:plan.receipt,...(index===undefined?{}:{index})},tag(slot()));
  }
  function cold(){
    const api=owner.open(config),mark=h.checkpoint(s);
    const before=open().receipt;
    s=api.restore(mark);h=api;
    assert.equal(open().receipt,before);
    totals.replays++;
  }
  function stop(e,isolated=false){
    assert(prove(e));
    if(isolated&&s.reader.grouped)issue('group');
    reach(e.at);
    const together=s.reader.at[other()]===at();
    const start=open(),index=start.view(who()).choices.find(x=>x.label===e.label).index;
    const choice=forecast(start,'propose',index);
    assert.deepEqual(choice,P.request(area,s.reader,{verb:'finish',id:e.id}));
    assert.deepEqual(start.view(other()).choices,[]);
    if(start.view(who()).choices.length>1)totals.conflicts++;
    const first=slot();
    const all={actor:who(),verb:'propose',index,receipt:start.receipt};
    for(const changed of [{actor:other()},{index:-1},{index:3},{index:1.1},{receipt:'x'},{ended:true}])
      deny(()=>start.command({...all,...changed},tag(first)));
    deny(()=>start.command(all,'f'.repeat(64)));
    issue('finish',e.id);
    const pending=open();
    assert.equal(pending.phase,'decision');
    assert.deepEqual(pending.view(who()).choices,[]);
    deny(()=>forecast(start,'propose',index));
    assert.deepEqual(forecast(pending,'cancel').action,{verb:'cancel'});
    issue('cancel');
    assert.equal(s.reader.ending,null);
    assert.deepEqual(s.reader.owners,first.play.owners);
    assert.deepEqual(s.reader.known,first.play.known);
    assert.deepEqual(s.reader.rolls,first.play.rolls);
    totals.cancellations++;
    issue('finish',e.id);
    const current=open(),cmd=forecast(current,'confirm');
    const save=slot();
    const disk=memory(),v=V.open(disk);
    v.commit(V.add(v.data,copy(save)));
    const reopened=V.open(disk);
    assert.deepEqual(reopened.current,save);
    totals.interrupted++;
    const accepted=reopened.send(cmd),turn=reopened.revision;
    assert.deepEqual(reopened.send(cmd),accepted);
    assert.equal(turn,reopened.revision);
    totals.retries++;
    issue('confirm');
    const after=slot(),closed=open(),restored=V.open(disk);
    assert.deepEqual(after,restored.current);
    totals.reopens++;
    assert.equal(closed.phase,'closed');
    assert.equal(closed.witnesses,together?2:1);
    assert.equal(after.play.ending,e.id);
    assert.deepEqual(after.play.owners,first.play.owners);
    assert.deepEqual(after.play.known,first.play.known);
    assert.deepEqual(after.play.rolls,first.play.rolls);
    assert.equal(code.open(restored.current,tag(restored.current)).receipt,closed.receipt);
    assert.match(closed.view(who()).observed,/^[a-f0-9]{64}$/);
    assert.equal(!!closed.view(other()).observed,together);
    if(together)totals.shared++;else totals.solo++;
    assert(!closed.view(who()).choices.length);
    deny(()=>forecast(closed,'confirm'));
    deny(()=>forecast(closed,'propose',index));
    deny(()=>forecast(current,'confirm'));
    deny(()=>h.send(s,h.issue(s,readAction({verb:'switch'}))));
    deny(()=>code.open(after,tag(save)));
    const tamper=copy(after);
    tamper.play.history.at(-1).audience=[];
    deny(()=>code.open(tamper,tag(tamper)));totals.forgedReceipts++;
    const alien=copy(after);
    alien.play.ending=endings.find(x=>x.id!==e.id).id;
    deny(()=>code.open(alien,tag(alien)));totals.forgedReceipts++;
    results.add(e.id);
    totals.completed++;
  }
  stage='combat';
  for(const tape of tapes)for(const lead of people){
    reset(tape.startSeed,lead);
    assert(prove(alternate));blocked(special);blocked(forced);
    board(tape);cold();
    if(tape.outcome==='defeat')continue;
    if(tape.outcome==='withdrawal'){
      blocked(special);blocked(forced);
      stop(alternate);cold();continue;
    }
    // If one observer missed victory, the other can report the result
    // after the board has actually returned. No direct receipt is forged.
    if(!s.reader.known[who()].includes(trialFact)){
      const b=slot(),recipient=who();
      blocked(special);blocked(forced);
      let p=P.step(area,b.play,P.request(area,b.play,{verb:'switch'}),b.board);
      const sender=p.actor;
      assert(p.known[sender].includes(trialFact));
      p=P.step(area,p,P.request(area,p,{verb:'report',fact:trialFact}),b.board);
      deny(()=>P.step(area,p,P.request(area,p,{verb:'report',fact:trialFact}),b.board));
      p=P.step(area,p,P.request(area,p,{verb:'switch'}),b.board);
      assert.equal(p.actor,recipient);
      const reported={...b,play:p};
      const report=code.open(reported,tag(reported));
      assert.equal(report.view(recipient).known.at(-1).via,'report');
      assert.equal(report.view(sender).known.at(-1).via,'victory');
      totals.reports++;
      // Reports are supported by the reader, but the intro extension
      // has no report verb. Finish that branch separately through V.
      const d=memory(),v=V.open(d);v.commit(V.add(v.data,reported));
      function direct(action){v.send(P.request(area,v.current.play,action))}
      function journey(dest){
        const paths=[[v.current.play.at[recipient],[]]],visited=new Set();
        for(const [from,route] of paths){
          if(from===dest){for(const id of route)direct({verb:'go',id});return}
          if(visited.has(from))continue;
          visited.add(from);
          for(const r of area.routes)if(!r.needs?.length&&(r.from===from||r.to===from))
            paths.push([r.from===from?r.to:r.from,route.concat(r.id)]);
        }
        assert.fail();
      }
      journey(special.at);
      direct({verb:'reveal',id:special.id});
      journey(forced.at);
      const complete=()=>code.open(v.current,tag(v.current));
      const candidates=complete(),row=candidates.view(recipient).choices.find(o=>o.label===forced.label);
      v.send(candidates.command({actor:recipient,verb:'propose',receipt:candidates.receipt,index:row.index},tag(v.current)));
      const ready=complete();
      v.send(ready.command({actor:recipient,verb:'confirm',receipt:ready.receipt},tag(v.current)));
      assert.equal(complete().phase,'closed');
      assert.equal(v.current.play.ending,forced.id);
      totals.reportStops++;
      assert.deepEqual(V.open(d).current,v.current);
      continue;
    }
    stop(forced);cold();
  }
  stage='verdicts';
  for(const lead of people){
    let pass=false,fail=false;
    for(let seed=0;seed<2048&&(!pass||!fail);seed++){
      reset(seed,lead);
      if(!prove(rolled)){
        blocked(rolled);
        assert(prove(alternate));stop(alternate,true);
        fail=true;
      }else{
        stop(rolled,true);
        pass=true;
      }
    }
    assert(pass&&fail);
  }
  stage='items';
  for(const lead of people)for(let digits=0;digits<3**area.items.length;digits++){
    reset(tapes[0].startSeed,lead);
    const bag=stash(digits);
    assert(prove(alternate));board(tapes[0]);
    stop(forced);
    assert.equal(tag(s.reader.owners),bag);
    assert(!ownership.has(lead+bag));ownership.add(lead+bag);
  }
  totals.stops=results.size;
  totals.inventories=ownership.size;
  assert.equal(totals.stops,code.size);
  assert.equal(totals.inventories,162);
  assert(totals.conflicts>=162&&totals.solo&&totals.shared&&totals.reports);
  assert.equal(totals.defeats,2);assert.equal(totals.withdrawals,2);
  console.log(JSON.stringify(totals));
}
try{run()}catch(e){
  const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:outcome-ledger|introductory|area-play|area-store|record)\.(?:cjs|js):\d+/g)||[]);
  console.error('Offline outcome check failed',stage,lines.join(' '));process.exitCode=1;
}
