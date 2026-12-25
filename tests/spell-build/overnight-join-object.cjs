'use strict';
// 6.1. A witnessed object at the capacity limit, held by instance through confirmation.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('../spell-engine/pilot.cjs'),D=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
const {host,wizard}=require('../dm-spell-access.cjs'),{mage}=require('./overnight-dispatch.cjs');
const {restore}=require('../../campaign/dm-spell-funding.cjs'),{connect}=require('../../campaign/spell-reader.cjs');
const journal=require('../../campaign/session-journal40.cjs'),{createHash}=require('node:crypto');
const {s,g}=require('./overnight-join.cjs').fixture('prestidigitation');
const id='prestidigitation',actor='ally',rank=0;
const h=host({hero:wizard('hero'),ally:mage(actor,[id])}),{records,balances}=h;
for(const k of ['hero','ally'])s.casters[k]={...restore(library,h,k),components:s.casters[k].components};
s.turn=require('../../game/spell-timing.js').start(actor);
g.actor=actor;g.permitted={ally:[id],hero:[]};g.observers.ally.ids.push('book');
s.units.book={kind:'object',place:g.id,instance:'book-one',position:{q:2,r:4,z:0},cubicFeet:1,clean:false,destroyed:false};
const record={spell:id,place:g.id,actor,subjects:[],reviewed:true,revision:s.revision,stamp:g.stamp,rank,complete:true,
  object:'book',objectInstance:'book-one',accessible:true,mode:'clean-or-soil',clean:true};
const sources={approvedFor:()=>[{label:'Clean the book',record}]};
const options=D.create(library,()=>g,[id],sources);
const house={actor,revision:1,clock:s.clock,members:{},sheets:{},world:{},awards:{},delays:[]};
for(const k of ['hero','ally']){
  house.members[k]={status:'alive',place:g.id,lines:[],immune:[]};house.sheets[k]={hp:s.units[k].hp};
}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'field-object-'));
let store;
function open(){
  store?.close();store=journal.open(tmp);
  return connect({store,state:s,ledger:{records,balances},options,house,play:'d'.repeat(32),rules:'7'.repeat(64),
    draw:()=>assert.fail('unexpected roll')});
}
function request({actions,actor,revision,stamp},verb){
  const a=actions.filter(x=>x.verb===verb);assert.equal(a.length,1,verb);
  return {actor,revision,stamp,id:a[0].id,operation:String(revision+1).padStart(32,'0')};
}
try{
  const r=open(),view=r.start();
  const before=r.snapshot().state;
  const review=r.choose(request(view,'ability')),confirm=request(review,'confirm'),held=r.snapshot();
  record.objectInstance='different-edition';
  assert.throws(()=>r.choose({...confirm,operation:'b'.repeat(32)}));
  record.objectInstance='book-one';assert.deepEqual(r.snapshot(),held);
  const reply=r.choose(confirm),saved=r.snapshot(),n=saved.state;
  assert(!before.units.book.clean&&n.units.book.clean);assert.equal(n.turn.actions,0);
  assert.deepEqual(n.casters.ally.pools,before.casters.ally.pools);
  assert.deepEqual(n.spellLedger.balances.hero,before.spellLedger.balances.hero);
  assert.equal(n.last.choice.actor,actor);assert.equal(n.last.choice.id,id);
  const cold=open();assert.deepEqual(cold.choose(confirm),reply);assert.deepEqual(cold.snapshot(),saved);
  console.log(JSON.stringify({id,actor,rank,cls:'wizard',mode:'cantrip',provider:n.last.choice.provider,pool:null,
    coldRetry:true,result:{kind:'clean',cubicFeet:1,changedInstanceRejected:true},
    digest:createHash('sha256').update(JSON.stringify(saved)).digest('hex')}));
}finally{store?.close();fs.rmSync(tmp,{force:true,recursive:true})}
