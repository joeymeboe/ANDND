// Desktop-only replay and response limits. Seed an isolated journal with a
// complete checkpoint so the timing covers one cold resume, not thousands
// of intermediate SQLite commits. Every story and tactical receipt still
// goes through the real DM restore before any response can be returned.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {isDeepStrictEqual:same}=require('node:util');
const {gunzipSync}=require('node:zlib');
const {Area:A,AreaPlay:P,Characters:C,DMLink:L}=require('../campaign/game-runtime.cjs');
const {digest}=require('../campaign/rules-expansion/record.cjs');
const journal=require('../campaign/session-journal40.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const open=()=>require('../campaign/dm-session40.cjs').open();
const start=(dm,id)=>dm.start({play:id.repeat(32),seed:0,partyBuild:C.defaults('wizard')});
const elapsed=t=>Math.ceil(performance.now()-t);
const check=ok=>{if(!ok)throw Error('Capacity check failed')};
const paused=v=>check(v.paused&&!v.pending&&!v.outcome&&!v.actions.length);
let stage='setup';

// Exercise the actual encrypted transport with an in-memory two-file
// equivalent. Capture only timings and counts for the public report.
async function receive(session,request,long){
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:128},false,['encrypt','decrypt']);
  let ask,packets=[],first;
  const box={read:()=>ask,write:data=>{
    check(data.length<=8192);
    if(!packets.length)first=performance.now();
    packets.push(data);
  }};
  const service=desktop.serve({session,key,box});
  async function exchange(message){
    const id=L.token();
    packets=[];
    ask=await L.seal(key,'ask',{...message,id});
    await service.poll();
    const replies=await Promise.all(packets.map(p=>L.open(key,'reply',p)));
    check(replies.length&&replies.every(r=>r.id===id));
    return replies;
  }
  const [ready]=await exchange({kind:'campaign-pair',version:1});
  check(ready.kind==='campaign-ready');
  const pair=ready.pair,t=performance.now();
  const replies=await exchange({kind:'campaign',request,pair,gzip:true});
  const wait=Math.ceil(first-t);
  check(wait<15000);
  if(long)check(replies.shift()?.kind==='replaying');
  check(replies.length===1);
  const [page]=replies;
  check(page.kind==='page'&&page.n===0&&page.count<=52);
  let raw=page.data;
  for(let n=1;n<page.count;n++){
    const [part]=await exchange({kind:'more',pair,n,token:page.token});
    check(part.kind==='page'&&part.token===page.token&&part.n===n&&part.count===page.count);
    raw+=part.data;
  }
  const bytes=Buffer.from(raw,'base64'),body=page.compressed?gunzipSync(bytes):bytes;
  const view=JSON.parse(body.toString('utf8'));
  check(body.length<=192000&&view.actions.length<=512);
  const total=elapsed(t);
  check(total<(long?600000:15000));
  return {view,wait,total,pages:page.count,bytes:body.length};
}

function story(dm,id,rows){
  const area=dm.catalog(),s=start(dm,id);
  let play=s.play;
  for(let i=0;i<rows;i++)play=P.step(area,play,P.request(area,play,{verb:i%2?'group':'switch'}));
  return {revision:s.revision,play};
}

function board(dm,repeats=120){
  const area=dm.catalog(),pick=(s,verb)=>dm.choose(s,{head:dm.head(s),
    id:dm.view(s).actions.find(o=>o.verb===verb).id});
  const queue=[pick(start(dm,'d'),'group')],seen=new Set([area.entry]);
  for(const s of queue){
    if(s.play.at.hero===area.encounter.at){
      const first=pick(s,'encounter'),walk=pick(first,'tactic'),stopped=pick(walk,'stop');
      check(walk.battle.board.walk&&!stopped.battle.board.walk);
      check(!stopped.battle.board.arrivals&&stopped.battle.board.revision===2);
      // Repeat just this legal approach and Stop. No rolls, trips or
      // discoveries are inferred. Reject the fixture if replay differs.
      const result=structuredClone(first),b=result.battle;
      for(let n=0;n<repeats;n++){
        b.commands.push(...structuredClone(stopped.battle.commands.slice(-2)));
        b.board.history.push(...structuredClone(stopped.battle.board.history));
      }
      b.board.revision=b.board.history.length;
      return result;
    }
    for(const o of dm.scene(s).actions)if(o.verb==='go'&&o.mode!=='discovery-required'&&!seen.has(o.destination)){
      queue.push(dm.choose(s,{head:dm.head(s),id:o.id}));
      seen.add(o.destination);
    }
  }
  check(false);
}

async function sample(state,label,width,after){
  stage=label;
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-capacity40-'));
  const {play,partyBuild:draft}=state.play,head=digest(A.canonical(state));
  const request={op:'resume',play,width},long=!!state.battle;
  let session;
  function launch(){
    session?.close();
    const dm=open(),world=require('../campaign/room-session40.cjs').open(dm);
    session=desktop.open(folder,dm,world);
  }
  try{
    const db=journal.open(folder);
    try{db.create(play,{play,adapter:state.revision,state,head,draft})}finally{db.close()}
    launch();
    const {view,wait,total,pages,bytes}=await receive(session,request,long);
    check(view.stamp===L.digest([play,0,head])&&view.revision===0);
    check(!session.longResume(request)&&same(session.handle(request),view));
    function click(v,verb){
      const choice=v.actions.find(o=>o.verb===verb)?.id;
      check(choice);
      return session.handle({op:'choose',play,width,choice,stamp:v.stamp,
        operation:(v.revision+1).toString(16).padStart(32,'0')});
    }
    function cold(v){
      launch();
      const t=performance.now();
      check(same(session.handle(request),v)&&elapsed(t)<15000);
    }
    after(view,click,cold);
    console.log('PASS',label,'·',width,'px ·',bytes,'view bytes ·',pages,'page(s) ·',
      long?'replay notice':'first reply',wait,'ms · complete',total,'ms');
  }finally{session?.close();fs.rmSync(folder,{recursive:true,force:true})}
}

async function run(){
  const dm=open(),last=A.maxHistory;
  if(process.argv.includes('--long-board')){
    await sample(board(dm,640),'1280 board commands',390,(v,click)=>{
      check(v.encounter&&v.chart&&!v.paused);
      const returned=click(v,'leave');
      check(!returned.encounter&&!returned.pending&&returned.frame);
    });
    return;
  }
  await sample(story(dm,'a',120),'120 story receipts',320,v=>check(v.frame&&v.chart&&!v.paused));
  await sample(story(dm,'b',last-2),'5998 story receipts',390,(v,click,cold)=>{
    check(v.frame&&v.chart&&!v.paused);
    const preview=click(v,'talk');
    check(preview.pending&&!preview.paused);
    cold(preview);
    const full=click(preview,'confirm');
    paused(full);cold(full);
  });
  console.log('PASS last pending choice survived restart, confirmed at 6000, then reopened safely paused.');
  await sample(story(dm,'c',last-1),'5999 without a pending choice',320,paused);
  await sample(board(dm),'240 board commands',390,(v,click)=>{
    check(v.encounter&&v.chart&&!v.paused);
    const returned=click(v,'leave');
    check(!returned.encounter&&!returned.pending&&returned.frame);
  });
  console.log('PASS real desktop replay and encrypted pages in temporary journals. No device or folder-sync timing measured.');
}
module.exports={receive};
if(require.main===module)run().catch(error=>{
  const lines=String(error.stack).match(/production-session-capacity40\.cjs:\d+/g)||[];
  console.error('FAIL',stage,lines.slice(0,3).join(' '));process.exitCode=1;
});
