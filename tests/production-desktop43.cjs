'use strict';
// Disposable canonical campaign, real paired envelopes and SQLite store.
// Unrecognized edition 0 and 1 records remain held without rewriting.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {gunzipSync}=require('node:zlib');
const {Characters:C,DMLink:L}=require('../campaign/game-runtime.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const journal=require('../campaign/session-journal40.cjs');
const K=C.house43.creator;
const token=n=>n.toString(16).padStart(32,'0');
const secret='story-note-kept-private';
const read=play=>({op:'resume',play,width:390});
const start=(n,draft)=>({op:'new',play:token(n),width:320,draft});
const swap=(n,view)=>({op:'choose',play:token(n),width:320,stamp:view.stamp,
  choice:view.actions.find(a=>a.verb==='switch').id,operation:token(100+n)});

// Two-file mailbox in memory. Dropping an answer never resends the command.
async function paired(session){
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:128},false,['encrypt','decrypt']);
  let ask,reply,seq=0;
  const service=desktop.serve({key,session,box:{read:()=>ask,write:s=>{reply=s}}});
  async function exchange(message){
    const id=(++seq).toString(16).padStart(40,'0');
    ask=await L.seal(key,'ask',{...message,id});reply=null;
    await service.poll();
    assert.ok(ask.length<=8192&&reply&&reply.length<=8192);
    const answer=await L.open(key,'reply',reply);
    assert.equal(answer.id,id);
    return answer;
  }
  const {pair}=await exchange({kind:'campaign-pair',version:1});
  return async(request,drop=false)=>{
    const page=await exchange({kind:'campaign',request,pair,gzip:true});
    assert.equal(page.kind,'page');
    if(drop)return;
    let data=page.data;
    for(let n=1;n<page.count;n++){
      const part=await exchange({kind:'more',pair,n,token:page.token});
      assert.equal(part.n,n);
      data+=part.data;
    }
    const packed=Buffer.from(data,'base64'),raw=page.compressed?gunzipSync(packed):packed;
    assert.ok(!raw.includes(secret));
    const view=JSON.parse(raw);
    // Only a level review needs the five empty builder fields. Keep the
    // previous transport check for any other field or a populated note.
    const checked=structuredClone(view);
    if(checked.advance){
      const picks=checked.advance.draft.picks;
      for(const id of ['alignment','personality','ideals','bonds','flaws']){
        const value=picks['note-'+id];
        assert.ok(value?.length===1&&Array.isArray(value)&&value[0]==='');
        delete picks['note-'+id];
      }
    }
    assert.ok(!JSON.stringify(checked).includes('note-'));
    return view;
  };
}

function compare(view,draft,id){
  const actor=K.members(draft)[id],p=C.profile(actor);
  assert.equal(view.actor,id);
  assert.equal(view.name,actor.name);
  assert.equal(view.role,actor.cls);
  assert.deepEqual(view.sheet.scores,actor.scores);
  assert.equal(view.sheet.hp,p.maxHp);
  assert.equal(view.sheet.ac,p.ac);
  assert.equal(view.sheet.speed,p.speed*5);
  assert.deepEqual(view.sheet.slots,p.maxSlots);
  assert.deepEqual(view.sheet.languages,p.languages);
  assert.deepEqual(view.sheet.tools,p.toolNames.map((x,i)=>x+(actor.expertise.includes(p.tools[i])?' · Expertise':'')));
  assert.deepEqual(view.sheet.equipment,actor.inventory.filter(x=>x.equipped).map(x=>x.name));
  assert.deepEqual(view.sheet.prepared,actor.prepared.map(x=>x.replaceAll('-',' ')));
  assert.ok(!JSON.stringify(view).includes(secret));
}

async function run(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-desktop43-'));
  let host;
  try{
    const open=()=>desktop.openPlaytest(dir);
    const next=require('../campaign/dm-house43.cjs').open();
    const party=C.creator.party(C.creator.defaults('rogue'),C.creator.defaults('wizard'));
    const hero=K.adjust({...K.defaults('bard'),origin:'Elf'});
    hero.picks['note-personality']=[secret];
    const ally=K.adjust({...K.defaults('wizard'),origin:'Gnome',ability:K.rollAbilities(()=>5)});
    ally.picks['note-bonds']=[secret];
    const draft=K.party(hero,ally);
    const fresh=start(3,draft),retry=read(fresh.play);
    // These deliberately unavailable editions carry no invented actions.
    // Verify refusal before and after newer saves, without installing a second reader.
    const old=[C.defaults('fighter'),party,null];
    const seeds=journal.open(dir);
    try{
      for(const [i,d] of old.entries()){
        const play=token(10+i);
        seeds.create(play,{play,adapter:L.digest(['unknown',i]),head:L.digest([play,i]),draft:d,state:{edition:i}});
      }
    }finally{seeds.close()}
    host=open();
    const checkOld=()=>old.forEach((_,i)=>{
      const q=read(token(10+i));assert.throws(()=>host.handle(q));assert.throws(()=>host.longResume(q));
    });
    checkOld();
    const bookmarks=()=>host.bookmarks().map(row=>({...row}));
    const original=bookmarks();
    host.close();
    const records=()=>{
      const db=journal.open(dir);
      try{return original.map(({id})=>db.read(id))}finally{db.close()}
    };
    const unchanged=records();
    host=open();
    for(const damage of [
      d=>d.creator='2',d=>d.creator=0,d=>d.creator=null,d=>d.creator=3,d=>delete d.creator,
      d=>d.ally.creator=1,d=>d.ally.hp=99,d=>d.scores={},d=>d.ally.name=d.name,
      d=>d.picks['note-bonds']=['a'.repeat(81)]
    ]){
      const bad=structuredClone(fresh);
      damage(bad.draft);
      assert.throws(()=>host.handle(bad));
    }
    assert.deepEqual(bookmarks(),original);
    const pairedStart=await paired(host);
    await pairedStart(fresh,true);
    assert.deepEqual(bookmarks(),[...original,{id:fresh.play,revision:0}]);
    host.close();
    host=open();
    const live=await paired(host);
    const initial=await live(retry);
    compare(initial,draft,'hero');
    const command=swap(3,initial);
    await live(command,true);
    const accepted=host.handle(retry);
    compare(accepted,draft,'ally');
    assert.equal(accepted.revision,1);
    assert.throws(()=>host.handle(command));
    assert.throws(()=>host.handle({...retry,adapter:L.digest(["unknown",1])}));
    assert.throws(()=>host.handle({...retry,draft:party}));
    host.close();
    host=open();checkOld();
    const recovered=await (await paired(host))(retry);
    assert.deepEqual(recovered,accepted);
    assert.deepEqual(bookmarks(),[...original,{id:fresh.play,revision:1}]);
    checkOld();
    const two=K.party(K.defaults('wizard'),{...ally,name:'River'});
    const lead=host.handle(start(5,two));
    compare(lead,two,'hero');
    compare(host.handle(swap(5,lead)),two,'ally');
    host.close();
    assert.deepEqual(records(),unchanged);
    const db=journal.open(dir);
    try{
      const {snapshot}=db.read(fresh.play);
      assert.equal(snapshot.adapter,next.revision);
      assert.equal(db.read(token(5)).snapshot.adapter,next.revision);
      assert.deepEqual(snapshot.draft,draft);
      assert.deepEqual(snapshot.state.play.partyBuild,draft);
    }finally{db.close()}
    host=open();
    assert.throws(()=>host.handle(start(6,{...draft,cls:'unsupported'})));
    assert.throws(()=>host.handle(start(7,party)));
    assert.throws(()=>host.handle(start(8,null)));
    assert.equal(host.bookmarks().length,5);
    host.close();
    // A valid journal record with a different, otherwise valid shadow draft
    // cannot change the actors authenticated by the saved reader.
    const altered=journal.open(dir);
    try{
      const play=token(9),state=next.start({play,seed:1,partyBuild:draft});
      altered.create(play,{play,adapter:next.revision,head:next.head(state),state,draft:two});
    }finally{altered.close()}
    host=open();
    assert.throws(()=>host.handle(read(token(9))));
    console.log('PASS legacy holds and canonical desktop reader. Two dropped encrypted replies, one committed switch, unchanged older saves, private notes omitted, crossed drafts, duplicate and missing readers refused.');
  }finally{host?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={paired};
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1});
