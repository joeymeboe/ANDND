'use strict';
// Synthetic gates only. Never read a campaign, production journal or phone.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {Area:A,Characters:C,DMLink:L}=require('../campaign/game-runtime.cjs');
const K=C.creator2,G=C.growth;
const api=require('../campaign/session-desktop40.cjs');
const journal=require('../campaign/session-journal40.cjs');
const token=n=>n.toString(16).padStart(32,'0');
const play=token(1),secret='synthetic-private',ids=['hero','ally'];
const resume={op:'resume',play,width:390};
const draft=K.party(K.defaults('wizard'),K.defaults('warlock'));
draft.picks['note-personality']=[secret+'-one'];
draft.ally.picks['note-bonds']=[secret+'-two'];
const start={op:'new',play,width:320,draft};
const command=(v,verb,advance)=>({op:'choose',play,width:320,stamp:v.stamp,
  choice:v.actions.find(o=>o.verb===verb).id,operation:token(v.revision+10),...(advance?{advance}:{})});

// Mimic the in-app review from the recipient-only projection. There is no
// host command for a preview or for Back. Only the confirmed choices travel.
function review(v){
  assert.ok(!JSON.stringify(v).includes(secret));
  const {draft:d,advances,preparedAt}=v.advance;
  assert.equal(d.name,v.name);
  assert.deepEqual(Object.keys(v.advance).sort(),['advances','draft','preparedAt']);
  assert.deepEqual(Object.keys(d).sort(),['ability','background','cls','creator','name','origin','picks']);
  for(const [key,value] of Object.entries(d.picks))if(key.startsWith('note-'))assert.deepEqual(value,['']);
  assert.equal(preparedAt,1);
  let a=K.actor(d,v.actor);
  for(const step of advances)a=G.apply(a,step);
  assert.equal(a.level,v.sheet.level);
  const level=a.level+1;
  return {level,picks:G.options(a,level).picks};
}

function adapter(fault={}){
  const area=A.read(A.pack({format:1,campaign:'harbor',area:'dock',revision:1,rules:'5e-2014',title:'Harbor',
    startLevel:1,entry:'jetty',places:[{id:'jetty',name:'Jetty',text:'Two sails.'}],
    clock:null,people:[],items:[],routes:[],facts:[],events:[],
    heroes:{creator:2,classes:['wizard','warlock'],packs:[]}}));
  const rules=L.digest('public rules'),revision=area.digest;
  const make=(input,history=[])=>A.freeze({play:{play:input.play,seed:input.seed,partyBuild:input.partyBuild,
    revision:history.length,history}});
  const head=s=>L.digest(s),cache=new WeakMap();
  function replay(state){
    if(cache.has(state))return cache.get(state);
    const {play:p}=state,party=K.members(p.partyBuild);
    for(const id of ids){party[id].hp-=2;party[id].slots[0]--}
    const rows=[],pending={},steps=[];
    let actor='hero',earned=1;
    function available(){
      const actions=['switch'];
      if(earned===1||earned===2&&party.hero.level===2&&actor==='hero')actions.push('earn');
      if(pending[actor])actions.push('advance');
      return actions;
    }
    for(const [i,{verb,advance}] of p.history.entries()){
      assert.ok(available().includes(verb));
      const events=[];
      if(verb==='switch')actor=actor==='hero'?'ally':'hero';
      if(verb==='earn'){
        earned++;
        for(const target of earned===2?ids:['hero']){
          const event={kind:'earn',cause:'sample-'+earned,target,level:earned,audience:[target],line:'Ready.'};
          events.push(event);
          pending[target]=event;
        }
      }
      if(verb==='advance'){
        assert.equal(advance.level,pending[actor].level);
        party[actor]=G.apply(party[actor],advance);
        events.push({...pending[actor],kind:'claim',line:'Advanced.',data:advance});
        delete pending[actor];
      }
      rows.push(events);
      steps.push({revision:i+1,head:head(make(p,p.history.slice(0,i+1)))});
    }
    const result=A.freeze({party,actor,rows,steps,actions:available()});
    cache.set(state,result);
    return result;
  }
  function view(s){
    const {actor,party,actions}=replay(s);
    const offer=verb=>({id:L.digest([head(s),verb]),verb,label:verb,private:secret});
    const list=actions.map(offer);
    if(fault.extra)list.push(offer('advance'));
    return {head:head(s),actor,name:party[actor].name,role:party[actor].cls,place:'Jetty',text:'Ready.',
      pending:!!fault.pending,paused:!!fault.paused,outcome:fault.outcome?'Done':null,
      actions:list,journal:[],people:[],items:[],bag:[],facts:[]};
  }
  return {
    revision,rules,catalog:()=>area,start:q=>make(q),head,view,
    restore(s,expected){
      const state=make(s.play,s.play.history);
      assert.equal(head(state),expected);
      replay(state);
      return state;
    },
    steps(s){
      const steps=structuredClone(replay(s).steps);
      // The preceding switch had no effects. An event-only prefix check
      // would overlook a rewritten decision when confirming the ally.
      if(fault.rewrite&&steps.length===6)steps[4].head=L.digest('different decision');
      return steps;
    },
    resolve(s,h){
      assert.equal(h.play,s.play.play);
      assert.equal(h.edition,revision);
      assert.equal(h.rules,rules);
      return replay(s).rows[h.revision-1];
    },
    member(s,id){
      if(fault.substitute&&id==='hero')return K.actor(K.defaults('warlock'),id);
      const actor=replay(s).party[id];
      return fault.down&&id==='hero'?{...actor,hp:0}:actor;
    },
    choose(s,{head:before,id,advance}){
      assert.equal(head(s),before);
      const {verb}=view(s).actions.find(action=>action.id===id);
      assert.equal(!!advance,verb==='advance');
      const entry={verb,...(advance?{advance}:{})};
      return make(s.play,[...s.play.history,entry]);
    }
  };
}

async function loseReply(host,request){
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:128},false,['encrypt','decrypt']);
  let ask,reply;
  const paired=api.serve({key,session:host,box:{read:()=>ask,write:s=>{reply=s}}});
  async function exchange(msg){
    const id=L.token();
    ask=await L.seal(key,'ask',{...msg,id});reply=null;
    await paired.poll();
    assert.ok(reply);
    const answer=await L.open(key,'reply',reply);
    assert.equal(answer.id,id);
    return answer;
  }
  const {pair}=await exchange({kind:'campaign-pair',version:1});
  // Discard all response bytes after confirming the service sent a page.
  assert.equal((await exchange({kind:'campaign',request,pair,gzip:true})).kind,'page');
}

async function run(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-award43-')),dir=path.join(root,'journal');
  let host;
  try{
    const fault={};
    const open=()=>api.open(dir,adapter(fault));
    const read=()=>{
      const db=journal.open(dir);
      try{return db.read(play)}finally{db.close()}
    };
    const cold=()=>{host.close();host=open();return host.handle(resume)};
    const rejected=(bad,expected)=>{
      const before=read();
      assert.throws(()=>host.handle(bad));
      assert.deepEqual(read(),before);
      assert.deepEqual(host.handle(resume),expected);
    };
    assert.throws(()=>api.open(dir,{...adapter(),resolve:null}));
    assert.throws(()=>api.open(dir,{...adapter(),rules:'missing'}));
    host=open();
    fault.extra=true;
    assert.throws(()=>host.handle(start)); // Offer without evidence.
    delete fault.extra;
    fault.substitute=true;
    assert.throws(()=>host.handle(start)); // Valid actor, different class and draft.
    delete fault.substitute;
    assert.equal(host.bookmarks().length,0);
    let v=host.handle(start);
    const records=[read()];
    const next=(verb,advance)=>{
      const prior=v;
      v=host.handle(command(prior,verb,advance));
      assert.equal(v.revision,prior.revision+1);
      assert.ok(!JSON.stringify(v).includes(secret));
      records.push(read());
    };
    assert.ok(!v.advance);
    rejected(command(v,'earn',{level:2,picks:{}}),v);
    next('earn');
    assert.equal(v.actor,'hero');
    const first=review(v),earned=read();
    assert.deepEqual(cold(),v);
    assert.deepEqual(review(v),first);
    assert.deepEqual(read(),earned);
    for(const flag of ['pending','paused','outcome','down','extra']){
      fault[flag]=true;
      assert.throws(()=>host.handle(resume));
      delete fault[flag];
      assert.deepEqual(read(),earned);
    }
    const claim=command(v,'advance',first);
    for(const invalid of [
      command(v,'advance'),command(v,'switch',first),{...claim,actor:'ally'},{...claim,effects:{}},
      {...claim,advance:{...first,level:3}},{...claim,advance:{...first,hp:99}},
      {...claim,advance:{...first,picks:{...first.picks,extra:['free']}}},
      {...claim,advance:{...first,picks:{...first.picks,'growth-subclass':['unknown']}}},
      {...claim,operation:token(10)},{...claim,stamp:L.digest('stale')}
    ])rejected(invalid,v);
    await loseReply(host,claim);
    v=cold();
    records.push(read());
    assert.equal(v.revision,2);
    assert.equal(v.sheet.level,2);
    assert.equal(v.sheet.hp,v.sheet.max-2);
    assert.deepEqual(v.sheet.slots,[2,0,0]);
    assert.ok(!v.advance);
    rejected(claim,v);
    rejected({...claim,operation:token(25)},v);
    next('earn');
    const third=review(v);
    assert.equal(third.level,3);
    rejected(command(v,'advance',first),v);
    next('advance',third);
    assert.equal(v.sheet.level,3);
    assert.deepEqual(v.sheet.slots,[3,2,0]);
    next('switch');
    assert.equal(v.actor,'ally');
    assert.equal(v.sheet.level,1);
    assert.equal(v.sheet.hp,v.sheet.max-2);
    rejected(command(v,'advance',first),v);
    fault.rewrite=true;
    rejected(command(v,'advance',review(v)),v);
    delete fault.rewrite;
    next('advance',review(v));
    assert.equal(v.actor,'ally');
    assert.equal(v.sheet.level,2);
    assert.deepEqual(v.sheet.slots,[1,0,0]);
    next('switch');
    assert.equal(v.sheet.level,3);
    assert.deepEqual(cold(),v);
    const ledger=read().snapshot.effects;
    assert.deepEqual(ledger.events.filter(e=>e.kind==='claim').map(e=>[e.target,e.level]),
      [['hero',2],['hero',3],['ally',2]]);
    assert.equal(ledger.revision,7);
    host.close();
    // Valid SQLite receipts, invalid private effect ledger. Check the
    // reader's independent replay instead of relying on the storage seal.
    const bad=path.join(root,'altered'),copy=journal.open(bad);
    try{
      records.at(-1).snapshot.effects.actors.hero.level=1;
      copy.create(play,records[0].snapshot);
      for(const {revision,snapshot} of records.slice(1))copy.commit(play,revision-1,token(9+revision),snapshot);
    }finally{copy.close()}
    host=api.open(bad,adapter());
    assert.throws(()=>host.handle(resume));
    console.log('PASS 7 atomic revisions, 3 claims across two actors, private previews, local cancellation, lost encrypted reply, cold resume, spent costs, forged and stale requests, substituted actor, rewritten empty decision and corrupted ledger refusal.');
  }finally{host?.close();fs.rmSync(root,{recursive:true,force:true})}
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
module.exports={adapter,start};
