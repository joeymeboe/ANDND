// Working-source boundary check. All inputs are public. Never opens app storage.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,DMTactics:T,DMLink:L}=require('../campaign/game-runtime.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const {memory,session,engage}=require('../campaign/autoplay-linked.cjs');
const area=A.read(readFileSync(require.resolve('../examples/The-Last-Edition.andnd'),'utf8'));
const copy=structuredClone;
const {digest,...plain}=copy(area);
for(const f of plain.encounter.map.floors)delete f.furnishings;
const bare=A.read(A.pack(plain));
assert.notEqual(area.digest,bare.digest);
const map=area.encounter.map;
function initial(a){
  const play=P.create(a,{play:'f'.repeat(24),seed:1234,rng:2});
  return {area:a,play,board:S.create(a.encounter.map,play.seed,'wizard'),draft:''};
}
const offer=(read,text)=>open({read,text,mode:'board'});
function reply({packet:{version,mode,nonce,choices}},label){
  const row=choices.find(x=>x.label===label);
  assert(row,label);
  return JSON.stringify({mode,version,nonce,index:row.index});
}
const raw=initial(bare),furnished=initial(area);
const choices=slot=>offer(()=>slot,'Move').packet.choices;
assert.deepEqual(choices(furnished),choices(raw));
assert(choices(furnished).every(x=>Object.keys(x).join()==='index,label'));
const positions=choices(furnished).filter(x=>x.label.startsWith('Move to '));
const labels=[...choices(furnished).filter(x=>!x.label.startsWith('Move to ')),positions[0]];
assert.equal(labels.length,2);
assert(!choices(furnished).some(x=>x.label==='Go to Office'));
function cleared(a){
  const game=session(a,31);
  game.story('talk','neta');game.begin();
  assert.equal(engage(game),'victory');
  return game.slot;
}
const won=cleared(area),oldWin=cleared(bare);
assert.deepEqual(choices(won),choices(oldWin));
assert(choices(won).some(x=>x.label==='Go to Office'));
let reopens=0,denied=0;
function refuse(fn,reason){assert.throws(fn,reason);denied++}
function reload(disk,slot){
  const records=[0,1].map(i=>disk.read(i)).filter(Boolean).map(JSON.parse);
  const current=records.sort((a,b)=>b.generation-a.generation)[0];
  assert.equal(current.payload.version,5);
  const v=V.open(disk);
  assert(!v.recovered);
  assert.deepEqual(v.current,slot);
  V.inspect(v.current,true);
  reopens++;
  return v;
}
const ctx0={actor:'hero',revision:0,play:furnished.play.play};
const blocked='Go to Office',guided={text:'Move',choice:0,label:blocked};
for(const slot of [furnished,raw]){
  const doc=slot.area.encounter.map;
  const before=A.canonical(slot);
  refuse(()=>S.step(doc,slot.board,{kind:'passage',id:'office-in',revision:0}),/Clear the entrance/);
  for(const input of [{choice:0},{text:blocked},{text:'Can I go to Office?'},{text:'Use door'}]){
    const p=T.propose(doc,slot.board,ctx0,input);
    assert.equal(p.kind,'unavailable');
    refuse(()=>T.resolve(doc,slot.board,ctx0,p,true));
  }
  const disk=memory(),v=V.open(disk);
  const restored={...slot,tacticalDraft:{actor:'hero',revision:0,text:guided.text,pending:true,guided}};
  v.commit(V.add(v.data,restored,'board'));
  assert.deepEqual(V.open(disk).current,restored);
  const p=T.propose(doc,slot.board,ctx0,{guided});
  assert(p.unavailable);
  refuse(()=>T.resolve(doc,slot.board,ctx0,p,true));
  refuse(()=>L.task(slot,blocked,[slot.area.digest],'tactical'));
  assert.equal(A.canonical(slot),before);
}
const cases=labels.map(({label})=>({label,base:furnished,other:raw}));
cases.push({label:blocked,base:won,other:oldWin});
for(const {label,base,other} of cases){
  const disk=memory();
  let v=V.open(disk);
  v.commit(V.add(v.data,base,'board'));
  let source=v.current;
  const issue=()=>offer(()=>source,'Move');
  const stale=issue(),old=reply(stale,label),review=stale.review(old);
  source=other; // valid alternate, same actor, command set, play, seed, revision and position
  refuse(()=>stale.review(old),/unavailable/);
  refuse(()=>review.confirm(),/unavailable/);
  source=v.current;
  refuse(()=>review.confirm(),/unavailable/);
  const fresh=issue(),response=reply(fresh,label),preview=fresh.review(response);
  const b=source.board,ctx={play:source.play.play,actor:T.owner(b),revision:b.revision};
  const choice=T.view(map,b,ctx).choices.find(c=>c.label===label);
  if(label.startsWith('Engage '))assert.equal(choice.choice,1);
  if(label===blocked)assert.equal(choice.choice,0);
  const direct=T.resolve(map,b,ctx,T.propose(map,b,ctx,{choice:choice.choice}),true);
  assert.equal(direct.receipt.cost,preview.preview.cost);
  const guided={choice:choice.choice,text:'Move',label};
  const pending={...source,tacticalDraft:{actor:ctx.actor,revision:ctx.revision,text:guided.text,pending:true,guided}};
  v.commit(V.update(v.data,pending,'board'));
  v=reload(disk,pending);source=v.current;
  refuse(()=>preview.confirm(),/unavailable/);
  refuse(issue,/unavailable/);
  const replay=T.propose(map,source.board,ctx,{guided:source.tacticalDraft.guided});
  assert.equal(replay.preview,preview.preview.detail);
  assert.equal(replay.cost,preview.preview.cost);
  const result=T.resolve(map,source.board,ctx,replay,true);
  assert.deepEqual(result.board,direct.board);
  assert.deepEqual(result.receipt,direct.receipt);
  refuse(()=>V.advanceBoard(other,result.board,result.evidence));
  const completed=V.advanceBoard(source,result.board,result.evidence);
  v.commit(V.update(v.data,completed,'board'));
  v=reload(disk,completed);source=v.current;
  assert.equal(source.tacticalDraft,null);
  assert.deepEqual(source.tacticalLog,[result.evidence]);
  refuse(()=>fresh.review(response),/unavailable/);
  refuse(()=>V.advanceBoard(source,result.board,result.evidence));
  const tampered=copy(source);
  tampered.tacticalLog[0].receipt.before='0'.repeat(64);
  refuse(()=>V.inspect(tampered,true));
  assert.deepEqual(v.current,completed);
}
console.log('PASS current source v5 in memory. Same',choices(furnished).length,'visible actions with and without scenery.');
console.log('PASS entry barred before victory, restored after victory. Old blocked drafts preserved without a dispatch.')
console.log('PASS',cases.length,'guided drafts, matching costs and direct receipts,',reopens,'cold vault reopens and',denied,'refusals including changed map, stale review and altered receipt.');
