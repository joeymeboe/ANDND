'use strict';
// Child of production-witness39.py. Slots never leave this process.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createInterface}=require('node:readline');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {memory}=require('../campaign/autoplay-linked.cjs');
const {bind}=require('../campaign/intro-witness39.cjs');
const {load}=require('../campaign/production-source/intro-next-handoff.cjs');
const {fixture,branch}=require('./intro-loop36.cjs');
const {route}=require('./production-source/party-decisions31.cjs');
const {tag}=require('./production-source/route-matrix.cjs');

function read(name){
  const root=path.join(__dirname,'../private');
  let file=path.join(root,'campaigns',name);
  const bytes=file;
  for(;file!==path.dirname(root);file=path.dirname(file)){
    const s=fs.lstatSync(file);
    a(s.uid===process.getuid()&&!(s.mode&0o077));
    a(file===bytes?s.isFile()&&s.nlink===1:s.isDirectory());
  }
  return fs.readFileSync(bytes,'utf8');
}

async function main(){
  a(fs.fstatSync(0).isFIFO()&&fs.fstatSync(1).isFIFO());
  const staged=read('production-maps/intro.andnd');
  const raw=read('production-source/optical-v1/intro-witness37.json');
  const area=A.read(staged),metadata=JSON.parse(raw).reader,owner=load(),f=fixture();
  const arrivals=[[],[]],branches=[[],[]];
  for(const index of [0,1]){
    const grant=route(index,(current,p)=>{
      if(!p.receipt)return;
      const mode=p.receipt.segment.mode==='named'?'review-named':'review-approach';
      const {proof,next}=owner.visit(41*index+arrivals[index].length,current,p.action,mode);
      const slot={area,play:next.play,board:null,draft:''};
      arrivals[index].push({slot,head:tag(slot),position:next.position,before:tag(current),proof});
    });
    a.equal(grant,owner.grants[index]);
    for(const fight of [true,false]){
      const snapshots=[];
      branch(f,f.starts[index],fight,slot=>{
        const mode=fight&&[1,2,3].includes(snapshots.length)?'board':'read';
        snapshots.push({slot,head:tag(slot),mode});
      });
      // The existing branch omits a cold snapshot between Cancel and the
      // next review. Reproduce that command through the ordinary app writer.
      const {slot}=snapshots.at(-3),disk=memory(),vault=V.open(disk);
      vault.commit(V.add(vault.data,slot));
      vault.send(P.request(area,slot.play,{verb:'cancel'}));
      const cancelled=V.open(disk).current;
      snapshots.splice(-2,0,{slot:cancelled,head:tag(cancelled),mode:'read'});
      branches[index].push(snapshots);
    }
  }
  let live;
  a.throws(()=>bind('player',staged,raw,()=>live));
  const open=()=>bind('editor',staged,raw,()=>live);
  for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
    const {expected,index,scenario,number,previous,challenge}=JSON.parse(line);
    if(expected===null){
      const {proof,before,slot,position}=arrivals[index][number];
      const play=slot.play,leg=number+1;
      const packet={movement:tag(proof),entry:tag({play,proof,leg}),previous:tag([proof,before,tag({play,position})])};
      process.stdout.write(JSON.stringify(packet)+'\n');
      continue;
    }
    if(scenario===null)live=arrivals[index][number];
    else live={...branches[index][scenario][number],previous};
    const result=open()(expected);
    if(challenge){
      const snapshot=live;
      a.throws(()=>open()({...expected,actor:expected.actor==='hero'?'ally':'hero'}));
      live=arrivals[1-index][number];
      a.throws(()=>open()(expected));
      live={...snapshot,slot:{...snapshot.slot,draft:'edited'}};
      live.head=tag(live.slot);
      a.throws(()=>open()(expected));
      let reads=0;
      a.throws(()=>bind('editor',staged,raw,()=>++reads===1?snapshot:live)(expected));
      live=snapshot;
    }
    // Cross-check authorship against successful rolls and inspections.
    // A report, known fact or party membership never counts on its own.
    const p=live.slot.play;
    const observed=new Set(p.rolls.filter(r=>r.success&&r.actor===p.actor&&metadata[r.event]).map(r=>r.event));
    for(const r of p.history)
      if(r.action.verb==='inspect'&&metadata[r.action.id]&&r.actor===p.actor)observed.add(r.action.id);
    a.equal(result.direct.length,result.paused?0:observed.size);
    if(['review','finished'].includes(expected.kind))a(result.paused);
    process.stdout.write(JSON.stringify(result)+'\n');
  }
}
main().catch(error=>{
  const lines=error.stack.split('\n').flatMap(s=>s.match(/(?:intro-|production-)witness39\.cjs:\d+/g)||[]);
  console.error('HOLD',error.name,lines.slice(0,4).join(' '));process.exitCode=1;
});
