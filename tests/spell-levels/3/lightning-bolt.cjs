'use strict';
const assert=require('node:assert/strict');
const {load}=require('../../spell-world/pilot.cjs');
const {cold,hash}=require('../../spell-world/knowledge.cjs');
const {rail,p}=require('../../spell-world/geometry.cjs');
const {caster}=require('../../dm-spell-mage.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const bolt=require('../../../campaign/spell-levels/3/lightning-bolt.cjs');
const no=()=>assert.fail('unexpected roll');
const rows=[];
function setup(actor,rank,loose){
  const {state:s,other,scene,geometry:g,choice}=load(actor,'room',false);
  const cells=[...rail(22),p(4,1),p(4,0,1)];
  s.casters[actor]=caster(actor,bolt.id);
  Object.assign(s.units[actor],{position:p(0,0),saves:{dex:0}});
  for(const [id,x] of [[other,2],['guardian',20]])
    Object.assign(s.units[id],{position:p(x,0),hp:100,maxHp:100,saves:{dex:0}});
  const extra=position=>({...cold(s.units.guardian),position,hidden:true});
  s.units.extra=extra(p(21,0));
  s.units.above=extra(p(4,0,1));
  s.units.flank=extra(p(4,1));
  const object=(x,carriedBy)=>({kind:'object',position:p(x,0),carriedBy,wornBy:null,burning:false,flammable:true});
  s.units.book=object(5,loose?null:other);
  s.units.pack=object(6,other);
  s.units.guardian.hidden=true;
  const eyes={ids:[actor,other],cells};
  Object.assign(g,{cells,objects:[],actor,observers:{[actor]:eyes},
    rays:cells.map(to=>({from:p(0,0),to,visible:true,clear:true,cover:to.q===2?2:0}))});
  return {s,other,g,scene,q:{...choice,targets:[],point:p(1,0),rank,id:bolt.id}};
}
function check(actor,rank,loose,expectDenial=false){
  const {s,g,other,scene,q}=setup(actor,rank,loose),profile=bolt.spec({rank});
  const frame=scene(s,actor);
  const aim=(scene,point=q.point)=>bolt.bind(scene,actor,profile.target,[],point);
  const b=aim(frame);
  assert.equal(b.result.cells.length,20);
  assert.deepEqual(b.result.cells.map(p=>p.q),Array.from({length:20},(_,i)=>i+1));
  assert.deepEqual(b.result.ids,[other,'guardian']);
  assert.deepEqual(b.result.cover,[2,0]);
  assert.deepEqual(b.result.ignite,loose?['book']:[]);
  assert(aim({...frame,includeBoltOrigin:true}).result.ids.includes(actor));
  const visible=bolt.preview(frame,actor,profile.target,q.point);
  assert.deepEqual(visible.ids,[other]);
  const empty=cold(s);delete empty.units.guardian;
  assert.deepEqual(bolt.preview(scene(empty,actor),actor,profile.target,q.point),visible);
  assert.throws(()=>aim(frame,p(20,0)));assert.throws(()=>aim(frame,p(1,1)));
  assert.throws(()=>aim(frame,{...q.point,includeOrigin:true}));
  const end=g.rays[20];
  g.rays[20]={...end,clear:false,visible:false,cover:null};
  assert.deepEqual(aim(scene(s,actor)).result.ids,[other]);g.rays[20]=end;
  const e=create(library,scene,[bolt]);
  if(expectDenial){
    const before=cold(s);
    assert.throws(()=>e.quote(s,q),/Invalid spell save/);
    assert.deepEqual(s,before);
    rows.push({actor,rank,loose,status:'blocked at quote',spent:0});
    return;
  }
  const price=e.quote(s,q);
  const moved=cold(s);moved.units.guardian.position=p(19,0);
  assert.throws(()=>e.commit(moved,q,price,null,no));
  const journal=segment(library,scene,s,[bolt],{execute:(state,c,draw)=>e.commit(state,c.q,c.price,null,draw)});
  const command={kind:'confirm',q,price};
  const tape=Array(rank+5).fill(3).concat(15,16),raw=3*(rank+5);
  const record=journal.append(journal.begin(),command,d=>{
    assert.equal(d,tape.length>2?6:20);return tape.shift();
  });
  assert.deepEqual(tape,[]);
  const out=journal.restore(cold(record));assert.deepEqual(out,record.state);
  assert.equal(out.units[other].hp,100-Math.floor(raw/2));
  assert.equal(out.units.guardian.hp,100-raw);
  assert.equal(out.units.book.burning,loose);assert.equal(out.units.pack.burning,false);
  for(const id of ['above','flank','extra',actor])assert.equal(out.units[id].hp,s.units[id].hp);
  assert.equal(out.casters[actor].pools['slot-'+rank].remaining,s.casters[actor].pools['slot-'+rank].remaining-1);
  assert.throws(()=>journal.append(record,command,no));
  rows.push({actor,rank,loose,raw,half:Math.floor(raw/2),cells:20,public:hash(visible),restored:hash(record)});
}
for(const actor of ['hero','ally'])for(const rank of [3,4,5,6,7])check(actor,rank,false);
if(!process.argv.includes('--carried-only')){
  // Preserve the negative control only on the known Fireball-only reader.
  // New or patched readers must execute both loose-object casts.
  const data=require('node:fs').readFileSync(require.resolve('../../../campaign/spell-engine/saves.cjs'));
  const old=require('node:crypto').createHash('sha256').update(data).digest('hex')===
    'e59f3ed8f9daa2af48be1bde05f4c91c14cdfa2fb55e0ef909a604014b20350e';
  if(old)console.error('HOLD Lightning Bolt ignition. Checking refusal and no debit on the earlier save reader.');
  for(const actor of ['hero','ally'])check(actor,3,true,old);
}
console.log(JSON.stringify(rows));
