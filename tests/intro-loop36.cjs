// Two divergent continuations from each of the two disposable introductory
// starts. Only the common arrival prefix is sealed by the movement reviewer.
// The four continuations run in the app writer, never on a campaign host.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {Area:A,AreaPlay:P,Square:S,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {memory,resolveBattle}=require('../campaign/autoplay-linked.cjs');
const {route}=require('./production-source/party-decisions31.cjs');
const {build,tag}=require('./production-source/route-matrix.cjs');
const {load}=require('../campaign/production-source/intro-next-handoff.cjs');
const {compile,writer}=require('../game/dm-world.js');

// The quest writer observes a verified decision only. No private names,
// locations or text enter its definition. It cannot spend story resources.
function objective(start,end){
  const owner=start.play.actor,other=owner==='hero'?'ally':'hero';
  const status=s=>['quest','visit',s];
  const game=compile({
    version:1,id:'decision',revision:1,social:false,entry:'review',
    actors:[owner,other].map(id=>({id,name:id,charisma:10})),
    regions:[{id:'review',name:'Review',entry:'review.entry',approved:true,revision:1}],
    roles:[{id:'reader',motive:'Check the record',bias:0,traits:['Careful']}],
    people:[],claims:[],links:[],items:[],flags:[],factions:[],events:[],outcomes:[],
    quests:[{id:'visit',revision:1,giver:null,title:'Return',goal:'Confirm a decision.'}],
    actions:[
      {id:'start',label:'Begin',cost:0,when:[status('unknown')],effects:[status('active')]},
      {id:'return',label:'Finish',cost:0,when:[['actor',owner],status('active')],effects:[status('completed')],confirm:true},
      {id:'other',label:'Change traveler',cost:0,when:[['actor',owner]],effects:[['switch',other]]},
      {id:'owner',label:'Resume',cost:0,when:[['actor',other]],effects:[['switch',owner]]}
    ]
  });
  let stored=null;
  const w=writer(game,{read:()=>stored,commit(prior,next){
    if(prior!==(stored?.head??null))return false;
    stored=structuredClone(next);return true;
  }},'visit-'+tag(start).slice(0,32));
  const send=id=>w.send(game.request(w.state,id));
  const view=()=>game.view(w.state);
  send('start');
  return slot=>{
    V.inspect(slot,true);
    const p=slot.play;
    a.equal(p.actor,owner);a.equal(p.play,start.play.play);
    a.deepEqual(p.history.slice(0,start.play.history.length),start.play.history);
    const event=p.history.at(-1);
    a(event.audience.includes(owner));
    if(p.pending){
      a.equal(p.pending.action.verb,'finish');a.equal(p.pending.action.id,end.id);
      a(!p.ending);send('return');w.reopen();a.equal(view().pending,'return');
    }else{
      a.equal(w.state.pending,'return');
      if(event.action.verb==='cancel'){
        a(!p.ending);send('cancel');w.reopen();
      }else{
        a.equal(event.action.verb,'confirm');a.equal(p.ending,end.id);
        const command=game.request(w.state,'confirm');
        w.send(command);const saved=stored.head;w.reopen();w.send(command);
        a.equal(stored.head,saved);a.throws(()=>game.request(w.state,'return'));
      }
      send('other');w.reopen();a.deepEqual(view().goals,[]);a.deepEqual(view().journal,[]);
      send('owner');w.reopen();
    }
    a.equal(view().goals.length,p.ending?0:1);
    a.equal(view().journal.filter(j=>j.text==='Return · completed').length,p.ending?1:0);
    a.equal(view().money,0);
  };
}

const hash=data=>createHash('sha256').update(data).digest('hex');
function restricted(name,pin){
  const file=path.resolve(__dirname,'../private/campaigns',name);
  const st=fs.lstatSync(file);
  a(st.isFile()&&st.uid===process.getuid()&&!(st.mode&0o077)&&st.nlink===1&&fs.realpathSync(file)===file);
  const data=fs.readFileSync(file);
  a.equal(hash(data),pin);
  return JSON.parse(data);
}
function accepted(pin){
  const receipt=restricted('production-source/connection-'+pin+'.json',pin);
  a.equal(receipt.authority,'authoring-only');a.deepEqual(receipt.permissions,[]);
  for(const [name,digest] of Object.entries(receipt.code))
    a.equal(hash(fs.readFileSync(path.resolve(__dirname,'..',name))),digest);
  return receipt;
}
function fixture(){
  const procedure=accepted('15d0bebb1c35adff0e99e1873a2ea96588d13314bc29ee88e69493ae7ffe309b');
  const population=accepted('ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea');
  a.equal(procedure.inventory,'ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea');
  a.equal(procedure.reader,population.attachments.basis);
  a.equal(hash(fs.readFileSync(path.resolve(__dirname,'../game/dm-world.js'))),
    '5273562dfa669c94dd46c151b45df830698ced4b870b5bccccffe479b3f08487');
  const tape=restricted('stage7/interior/consequence.json',
    'cd5476f68aacf1fbc47e63b4807fabf470d91eaeb1b5a70789786e0d99dc35bf')[0].snapshot;
  const area=A.read(JSON.stringify(require('../private/campaigns/production-maps/access31.cjs').access().area));
  const matrix=build();
  a.equal(tag(matrix),'444b61984d9affe8a8c151891765365ca1641d58255187b747af95e42af84c62');
  a.deepEqual(area.encounter,tape.area.encounter);
  const moves=tape.board.history.filter(c=>c.kind!=='tactic');
  a.deepEqual(moves.map(c=>c.kind),['passage','stop','passage','finish',...Array(5).fill('passage')]);
  const loader=load();
  a.deepEqual(loader.controls,population.attachments.controls);
  a.deepEqual(loader.restrict,{authority:'review-only',permissions:[],assignments:[],physical:false,tactical:false});
  const starts=[];
  let ordinal=0;
  for(let idx=0;idx<2;idx++){
    const seal=route(idx,(current,p)=>{
      if(!p.receipt)return;
      const mode=p.receipt.segment.mode==='named'?'review-named':'review-approach';
      const grant=loader.visit(ordinal++,current,p.action,mode);
      a.equal(tag(grant.proof),population.attachments.chains[idx][ordinal-idx*41-1]);
      a.deepEqual(grant.next.position,p.next);
      const play=grant.next.play,view=P.view(area,play);
      if(!starts[idx]&&view.encounter&&view.together)
        starts[idx]={play,proof:grant.proof,leg:ordinal-idx*41};
    });
    a.equal(seal,loader.grants[idx]);
    a.equal(starts[idx].leg,[8,12][idx]);
    a.equal(starts[idx].play.actor,['hero','ally'][idx]);
  }
  a.equal(ordinal,82);
  return {area,matrix,moves,starts,basis:loader.basis};
}

function branch({area,matrix,moves},start,fight,observe=()=>{}){
  const map=area.encounter.map,disk=memory(),prior=tag(start);
  let vault=V.open(disk),reopens=0;
  const play=structuredClone(start.play);
  vault.commit(V.add(vault.data,{area,play,board:null,draft:''}));
  const run={
    get slot(){return vault.current}, get board(){return vault.current.board},
    send(action){
      const next=S.step(map,this.board,{...action,revision:this.board.revision});
      vault.commit(V.update(vault.data,V.advanceBoard(this.slot,next),'board'));
    }
  };
  function reopen(){
    const saved=tag(vault.data),view=tag(P.view(area,run.slot.play));
    vault=V.open(disk);
    a(!vault.recovered);a.equal(tag(vault.data),saved);
    a.equal(tag(P.view(area,run.slot.play)),view);
    V.inspect(run.slot,true);reopens++;
    observe(structuredClone(run.slot));
  }
  function send(verb,id){
    const request=P.request(area,run.slot.play,id?{verb,id}:{verb});
    vault.send(request);
    const written=tag(vault.data);
    vault.send(request);a.equal(tag(vault.data),written);
  }
  reopen();
  if(fight){
    const board=S.create(map,play.seed,'wizard');
    vault.commit(V.update(vault.data,{...run.slot,board},'board'));
    run.send(moves[0]);a(run.board.walk);reopen();
    run.send(moves[1]);a(!run.board.walk);a.equal(run.board.arrivals,0);
    run.send(moves[2]);run.send(moves[3]);a(run.board.battle);reopen();
    let choices=0;
    const outcome=resolveBattle(run,{chooseAction(actor,unit){
      if(play.seed!==0||actor!=='ally'||!unit.action)return;
      if(++choices===2)return {action:'dodge'};
      if(choices===4)return {action:'wind'};
    }});
    a.equal(outcome,'victory');
    const witnesses=run.board.members.filter(k=>run.board.actors[k].hp>0);
    reopen();
    for(const action of moves.slice(4))run.send(action);
    a(!V.readerLocked(run.slot));vault.commit({...vault.data,mode:'read'});
    const awards=run.slot.play.history.filter(h=>h.action.verb==='victory');
    a.equal(awards.length,1);a.deepEqual(awards[0].audience,witnesses);
    for(const k of ['hero','ally'])
      a.equal(run.slot.play.known[k].includes(area.encounter.victoryFact),witnesses.includes(k));
    reopen();
  }
  a.equal(run.slot.play.cleared,fight);
  const ends=matrix.events.filter(e=>e.on==='finish'&&e.at===area.entry);
  const end=ends.find(e=>e.needs.length===(fight?1:2));
  const state=()=>run.slot.play;
  const lead=state().actor;
  function go(target){
    const queue=[[state().at[lead],[]]],seen=new Set();
    while(queue.length){
      const [at,steps]=queue.shift();
      if(at===target){for(const id of steps)send('go',id);return}
      if(seen.has(at))continue;
      seen.add(at);
      for(const edge of matrix.plans[0].steps)
        if(edge.from===at&&edge.needs.every(f=>state().known[lead].includes(f)))
          queue.push([edge.to,[...steps,edge.id]]);
    }
    a.fail('No witnessed route');
  }
  function learn(fact,depth=0){
    if(state().known[lead].includes(fact))return;
    a(depth<4);
    const source=matrix.events.find(e=>e.fact===fact);
    a(['reveal','talk','inspect'].includes(source.on));
    for(const f of source.needs||[])learn(f,depth+1);
    go(source.at);send(source.on,source.id);
    a(state().known[lead].includes(fact));
  }
  for(const fact of end.needs)learn(fact);
  go(end.at);
  const costs=()=>tag([state().owners,state().rolls,state().random,state().known,run.board]);
  const before=costs();
  const project=objective(start,end);
  a.throws(()=>project({...run.slot,play:{...state(),ending:end.id}}));
  send('finish',end.id);a(state().pending);reopen();
  project(run.slot);
  send('cancel');a(!state().ending);a.equal(costs(),before);
  project(run.slot);
  send('finish',end.id);reopen();project(run.slot);
  send('confirm');reopen();project(run.slot);
  a.equal(state().ending,end.id);a.equal(costs(),before);
  a.equal(state().history.filter(h=>h.action.verb==='victory').length,Number(fight));
  if(!fight)a.equal(run.board,null);
  a.equal(tag(start),prior);
  return {result:tag(run.slot),ending:tag(end.id),reopens};
}

module.exports={fixture,branch};
if(require.main===module)try{
  const f=fixture();
  a.equal(f.basis,'df7c34a784511687c24abf659196afc8c26e755bc2886ee1c8c4e0e4596d7916');
  const expected=[
    ['384591002d92605d6c325529b54c6ff64bd88d1aac367bb9f7763480e3567568',
     'e067a167fd5da48a6e987d47b2508ca4e25d38f0a8218fff387a7b845993feb0'],
    ['b80787cf3d8eec95ced96746d36b9c198faf39d8b8923ed14c4401cb5c6acaf9',
     '32d6065ef10a5e54baec31a7a531fe46a953a06a3e6cd23f477b3594e69ffbe7']
  ];
  console.log('Review basis',f.basis);
  for(const [index,start] of f.starts.entries()){
    const rows=[true,false].map(fight=>branch(f,start,fight));
    a.notEqual(rows[0].ending,rows[1].ending);
    a.deepEqual(rows.map(row=>row.result),expected[index]);
    console.log('PASS opening',index+1,'entry',tag(start),'combat',rows[0].result,
      'alternate',rows[1].result,'reopens',rows[0].reopens+rows[1].reopens);
  }
  console.log('PASS v1 objectives, owner-only journal, cancel, retry and single completion across four endings.');
  console.log('PASS 82 checked transfers, 4 isolated paths. Continuations use the local reader only. No physical, tactical or production host approvals.');
}catch(e){
  const loc=e.stack.split('\n').flatMap(s=>s.match(/(?:intro-loop36\.cjs|autoplay-linked\.cjs|area-play\.js|area-store\.js):\d+/g)||[]);
  console.error('HALT',e.name,loc.slice(0,6).join(' '));process.exitCode=1;
}
