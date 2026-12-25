'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {route}=require('./party-decisions31.cjs'),{tag}=require('./route-matrix.cjs');
const {load}=require('../../campaign/production-source/intro-next-handoff.cjs');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {compare}=require('../../campaign/dm-crossing.cjs');
function main(){
  process.umask(0o077);
  const base=path.resolve(__dirname,'../../private/campaigns');
  const id='ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea';
  const receipt=JSON.parse(fs.readFileSync(path.join(base,'production-source/connection-'+id+'.json'),'utf8'));
  const basis=receipt.attachments.basis,owner=load();
  const area=A.read(fs.readFileSync(path.join(base,'production-maps/intro.andnd'),'utf8'));
  let row,reads=0,denied=0,count=0,gates=0,heads=0,named=0,stale;
  const latest=()=>{reads++;return row};
  function deny(f){assert.throws(f,/^Error: Unavailable review(ed crossing)?\.$/);denied++}
  deny(()=>compare('app',latest));
  const api=compare('editor',latest),restored=compare('editor',latest);
  for(const order of [0,1]){
    const trial='ab'[order].repeat(24);
    let cursor=0,previous='opening';
    route(order,(current,p)=>{
      if(!p.receipt)return;
      const mode=p.receipt.segment.mode==='named'?'review-named':'review-approach';
      const {proof,next}=owner.visit(order*41+cursor,current,p.action,mode);
      const checkpoint={cursor,key:tag([basis,trial,cursor,previous])};
      const following=tag([proof,tag(current),tag(next)]);
      const expected={cursor:cursor+1,key:tag([basis,trial,cursor+1,following])};
      const gate=!!area.routes.find(x=>x.id===p.action.route).needs?.length;
      // Check the first, guarded, branch point and final transfer on
      // each trace. Reuse World evidence for ordinary in-between legs.
      if(gate||[0,[7,11][order],40].includes(cursor)){
        const {play,position}=current,slot={area,play,board:null,draft:''},actor=play.actor;
        const head=tag(slot),stamp=tag([head,position,order,cursor,checkpoint]);
        row={slot,head,actor,position,stamp,order,cursor,action:p.action,checkpoint,previous};
        const before=tag(row),n=reads,ticket=api.preview();
        assert.equal(reads,n+1);assert.equal(ticket.chart,null);assert.equal(ticket.mode,mode);
        assert.equal(P.options(area,play)[ticket.index].id,p.action.route);
        const verify={expected,previous:following,play:tag(next.play),position:tag(p.next),chart:null,permissions:[]};
        assert.deepEqual(api.recheck(ticket),verify);assert.equal(reads,n+2);
        assert.deepEqual(restored.recheck(JSON.parse(JSON.stringify(ticket))),verify);
        if(stale)deny(()=>api.recheck(stale));stale=ticket;
        if(!count||gate){
          for(const patch of [{index:-1},{mode:'physical'},{receipt:'bad'},{chart:{}},{permissions:['walk']}]){
            deny(()=>api.recheck({...ticket,...patch}));
          }
          const good=row;
          for(const patch of [{cursor:41},{order:1-order},{stamp:'f'.repeat(64)},{head:'0'.repeat(64)},
            {actor:'observer'},{position:{...position,revision:99}},{action:{...p.action,mode:'aside'}},
            {previous:'e'.repeat(64)},{checkpoint:{cursor,key:'d'.repeat(64)}},{extra:1}]){
              row={...good,...patch};deny(()=>api.preview());
          }
          row=good;
          for(const patch of [{position:{...position,revision:position.revision+1}},{checkpoint:{cursor,key:'b'.repeat(64)}}]){
            row={...good,...patch};row.stamp=tag([row.head,row.position,order,cursor,row.checkpoint]);deny(()=>api.preview());
          }
          row=good;
        }
        assert.equal(before,tag(row));count++;
        if(cursor===[7,11][order])heads++;
        if(gate)gates++;
        if(mode==='review-named')named++;
      }
      previous=following;cursor++;
    });
    assert.equal(cursor,41);
  }
  assert(gates&&heads===2&&named&&count>=8);
  console.log('PASS',count,'local transfer checks and cold reviewer comparisons,',heads,'handoff arrivals,',gates,'guarded,',named,'named,',denied,'refusals.');
  console.log('HOLD fixed-order comparisons only. No new host authority, movement, story, observations, payment, placement or external crossing.');
}
try{main()}catch(e){
  console.error(e.name,(e.stack||'').split('\n').filter(x=>x.startsWith('    at ')).slice(0,6).map(x=>x.match(/[^/ :]+\.(?:c?js):\d+/)?.[0]));
  process.exitCode=1;
}
