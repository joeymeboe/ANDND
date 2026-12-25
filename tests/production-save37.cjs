// Bounded public histories. Never read a player profile or start a real draw.
'use strict';
const a=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,disk,area}=require('./area-lib.cjs');
const limit=2*1024*1024;
const {digest,...body}=A.copy(area);
body.campaign='room-for-a-result';
const results=['record.first','record.second'];
for(const id of results)body.facts.push({id,text:'木'.repeat(400),knows:[]});
body.events.push({on:'draw',at:body.entry,id:'pick',label:'Choose a marker',results});
const story=A.read(A.pack(body));
const start=id=>({area:story,board:null,draft:'',play:P.create(story,{play:id.repeat(24),seed:7,rng:2})});
const next=(s,x)=>P.step(story,s,P.request(story,s,x));
const idle=start('a'),draw=start('b');
draw.play=next(draw.play,{verb:'draw',id:'pick'});
const confirm=P.request(story,draw.play,{verb:'confirm'});
const target=P.step(story,draw.play,confirm);
const dense={verb:'consult',text:'木'.repeat(300)};
function book(neighbor){
  const d=disk(),v=V.open(d);
  v.commit(V.add(v.data,draw));
  v.commit(V.add(v.data,neighbor,'read'));
  return {v,d};
}
// Use the stored rows as a measured baseline, then vary only the draft
// and a fixed-size traveler switch. Keep both plays replayable.
for(let i=0;i<800;i++)idle.play=next(idle.play,dense);
const olderWebView={...idle};
for(let i=800;i<1010;i++)idle.play=next(idle.play,dense);
const base=book(idle);
a(JSON.parse(base.d.rows[1]).payload.slots[1].play.history.format===1);
function build(room){
  let p=idle.play;
  // These two commands change only the actor, revision and one packed row.
  // Both actor ids have the same width, and revisions remain four digits.
  let pad=limit-room-base.v.bytes;
  while(pad>1000){
    p=next(p,pad>2100?dense:{verb:'switch'});
    const h=p.history.at(-1);
    const row=[null,h.body,h.action,h.actor,h.audience,h.words===h.action.text?null:h.words,h.line];
    pad-=Buffer.byteLength(JSON.stringify(row))+1;
  }
  a(pad>=0&&pad<=1080);
  const b={...idle,play:p,draft:'木'.repeat(Math.floor(pad/3))+'x'.repeat(pad%3)};
  const {v,d}=book(b);
  a.equal(v.bytes,limit-room);
  // Switch to the pending decision. Both play handles have fixed length.
  v.commit({...v.data,active:draw.play.play});
  a.equal(v.bytes,limit-room);
  return {b,v,d};
}
async function main(){
  const {CompressionStream,DecompressionStream}=globalThis;
  try{
    const {area,...payload}=olderWebView;
    const size=Buffer.byteLength(JSON.stringify({digest:area.digest,...payload}));
    a(size<limit&&size*4/3>limit);
    globalThis.CompressionStream=undefined;globalThis.DecompressionStream=undefined;
    const exported=await V.backup(olderWebView);
    a.equal(JSON.parse(exported).encoding,'base64');
    a.deepEqual(await V.restore(exported,undefined,[story]),olderWebView);
    console.log('PASS no compression streams, 800 receipts,',size,'raw bytes,',Buffer.byteLength(exported),'portable bytes and an identical restore.');
  }finally{Object.assign(globalThis,{CompressionStream,DecompressionStream})}
  const {b,v,d}=build(0),original=d.rows.slice();
  a.equal(v.sizes().length,2);
  a.throws(()=>v.send(confirm),/Save too large/);
  a.deepEqual(d.rows,original);a(!v.current.reserved);
  const large=V.open(d);
  a.deepEqual(large.current,draw);a.deepEqual(large.data.slots[1],b);
  a.throws(()=>large.commit({...large.data,slots:[draw,{...b,draft:b.draft+'x'}]}),/Save too large/);
  a.deepEqual(d.rows,original);
  const exported=await V.backup(large.data.slots[1]);
  a.deepEqual(await V.restore(exported,undefined,[story]),b);
  a.deepEqual(d.rows,original);
  // Simulate the explicit confirmation to remove the *other* disposable play.
  large.commit({...large.data,slots:[large.current]});
  large.send(confirm);a.deepEqual(V.open(d).current.play,target);
  console.log('PASS 2 MiB compact limit, one byte over rejected, pending roll refused before reservation, alternate export restored, unchanged roll after freeing space.');
  const safe=build(12000),before=safe.d.rows.slice();
  safe.v.send(confirm);
  a.deepEqual(safe.v.current.play,target);
  for(const cut of [1,2]){
    const copy=disk();copy.rows.splice(0,2,...before);
    let calls=0;
    const writer=V.open({...copy,write(...args){
      if(calls++===cut)throw Error('Power loss');
      return copy.write(...args);
    }});
    a.throws(()=>writer.send(confirm),/Power loss/);
    const resume=V.open(copy);
    a.equal(!!resume.current.reserved.result,cut===2);resume.resumeDraw();
    const saved=copy.rows.slice();
    resume.send(confirm);a.deepEqual(copy.rows,saved);
    a.deepEqual(resume.current.play,target);a.deepEqual(resume.data.slots[1],safe.b);
  }
  console.log('PASS compact vault, 12,000 bytes free, loss before and after result, confirmed once, adjacent dense history unchanged.');
}
main().catch(e=>{console.error(e.name,e.message.slice(0,140),e.stack.split('\n').filter(x=>x.includes('save37.cjs')).slice(0,2));process.exitCode=1});
