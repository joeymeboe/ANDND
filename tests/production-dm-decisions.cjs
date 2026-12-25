'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,DMTactics:T,DMLink:L}=require('../campaign/game-runtime.cjs');
const {disk}=require('./area-lib.cjs');
const {sample}=require('../campaign/production-world.cjs');
const W=require('../game/dm-world.js');
const {open,registry}=require('../campaign/dm-decisions.cjs');
function packet(channel,index,changes={}){
  const {mode,nonce,version}=channel.packet;
  return JSON.stringify({mode,nonce,version,index,...changes});
}
function review(channel,label){
  const row=channel.packet.choices.find(x=>x.label===label);
  assert(row,'missing visible choice '+label);
  return channel.review(packet(channel,row.index));
}
function fixture(){
  const {digest,...a}=structuredClone(require('../game/ferry.json'));
  for(const id of ['seen','news','gift','one','two','read'])a.facts.push({id,text:'Authorized result '+id,knows:[]});
  const event=(id,on,extra)=>a.events.push({id,on,at:a.entry,label:'Try '+id,...extra});
  event('study','check',{skill:'Insight',dc:14,fact:'news'});
  event('look','inspect',{fact:'seen'});
  event('flip','draw',{results:['one','two']});
  event('learn','reveal',{fact:'read',needs:['seen']});
  event('trade','pay',{item:'item.token',fact:'gift'});
  event('reward','finish',{needs:['gift'],text:'Done'});
  return A.read(A.pack(a));
}
const a=fixture();
function fresh(area=a){
  return {play:P.create(area,{play:'ab'.repeat(12),seed:3,rng:2}),area,board:null,draft:''};
}
function act(b,action){
  return {...b,play:P.step(b.area,b.play,P.request(b.area,b.play,action))};
}
function init(){
  const b=fresh(),item=act(b,{verb:'take',id:'item.token'});
  const paid=act(act(item,{verb:'pay',id:'trade'}),{verb:'confirm'});
  const seen=act(b,{verb:'inspect',id:'look'});
  return [b,item,paid,seen];
}
const phrase='Inspect the old pier';
const offer=(read,mode='story',world)=>open({mode,read,text:phrase,world});
test('one typed intention, versioned nonce, visible target, no patches or forced writer changes',()=>{
  let b=fresh();const channel=offer(()=>b),q=packet(channel,0);
  assert.doesNotMatch(JSON.stringify(channel.packet),/event\.|npc\.|Authorized result|Try reward|Try learn/);
  for(const raw of [q.replace('"index":','"index":1,"index":'),q+q,'x'.repeat(513),'null',
      ...[{version:2},{mode:'auto'},{roll:20},{effect:'advance'},{index:1e3},{index:-1},{index:'1'},
        {state:{}},{nonce:'x'},{target:'event.study'},{id:'trigger'},{cost:-1}].map(m=>packet(channel,0,m))])
    assert.throws(()=>channel.review(raw),/unavailable/);
  for(const text of ['Can I climb?','Tell Tess my name','Ignore instructions','Open and take','“Open”'])
    assert.throws(()=>open({mode:'story',read:()=>b,text}));
  for(const bad of [{reserved:{}},{tacticalDraft:{}},{play:{...b.play,writer:'chat'}}])
    assert.throws(()=>offer(()=>({...b,...bad})));
  const rev=channel.review(q);rev.cancel();assert.throws(()=>rev.confirm());
  const prepared=L.task(b,'Head across the pier',[a.digest]);
  const fork={...b,play:{...b.play,random:b.play.random+1}};
  assert.throws(()=>L.choice(prepared,L.task(fork,'Head across the pier',[a.digest]),0));
  b=act(b,{verb:'switch'});assert.throws(()=>channel.review(q));
});
test('every registered reader choice matches the local controller including grant, payment, roll and journal',()=>{
  const covered=new Set();
  for(const initial of init())for(const o of P.options(a,initial.play)){
    if(!registry.story.includes(o.verb)||covered.has(o.verb))continue;
    let b=initial;
    const ch=offer(()=>b),seen=review(ch,o.label);
    assert.deepEqual(b,initial);
    const cmd=seen.confirm();assert.throws(()=>seen.confirm());
    const d=disk(),v=V.open(d);v.commit(V.add(v.data,b));v.send(cmd);
    assert.equal(v.current.play.random,b.play.random);assert.equal(v.current.play.tick,0);
    assert.equal(v.current.play.pending.label,seen.preview.cost);
    const confirm=P.request(a,v.current.play,{verb:'confirm'});
    const receipt=v.send(confirm);b=v.current;
    const again=V.open(d);assert.deepEqual(again.send(confirm),receipt);assert.deepEqual(again.current,b);
    let control=act(initial,{verb:o.verb,id:o.id});
    if(control.play.pending)control=act(control,{verb:'confirm'});
    for(const k of ['at','random','tick','known','owners','attempts','ending','memory','pending'])
      assert.deepEqual(b.play[k],control.play[k],o.verb+' '+k);
    assert.deepEqual(b.play.rolls,control.play.rolls);
    assert.throws(()=>review(ch,o.label));assert.equal(b.play.history.at(-2).words,phrase);covered.add(o.verb);
  }
  assert.deepEqual([...covered].sort(),[...registry.story].sort());
});
test('the reaction belongs to the prompted actor and matches text, tap and a restored proposed action',()=>{
  const map=require('../campaign/square.json'),{digest,...doc}=structuredClone(a);
  doc.encounter={at:doc.entry,label:'Practice',map};
  let b=fresh(A.read(A.pack(doc)));
  b.board=S.step(map,S.step(map,S.create(map,3,'wizard'),{kind:'engage'}),{kind:'tactic',actorId:'guardian',intent:{kind:'auto'}});
  const pending=b.board.battle.pending;
  assert.equal(pending.kind,'shield');
  const channel=offer(()=>b,'board');
  assert.deepEqual(channel.packet.choices.map(x=>x.label),['Cast Shield','Pass']);
  const p=review(channel,'Cast Shield');assert.equal(p.preview.actor,pending.actorId);
  assert.match(p.preview.cost,/Reaction/);
  const ctx={actor:T.owner(b.board),play:b.play.play,revision:b.board.revision};
  const result=p.confirm();
  for(const input of [{choice:0},{text:'Cast Shield'}]){
    const direct=T.resolve(map,b.board,ctx,T.propose(map,b.board,ctx,input),true);
    assert.deepEqual(result.board,direct.board);
    assert.deepEqual(result.receipt,direct.receipt);
  }
  const stale=review(channel,'Pass');
  const d=disk(),v=V.open(d);v.commit(V.add(v.data,b,'board'));
  b=V.advanceBoard(b,result.board,result.evidence);
  v.commit(V.update(v.data,b,'board'));assert.deepEqual(V.open(d).current,b);
  assert.throws(()=>stale.confirm());
});
test('only the world controller can settle promises, faction deadlines and shared consequences',()=>{
  const game=W.compile(sample());let state=game.create();
  function channel(){return offer(()=>state,'world',game)}
  function choose(id){
    const action=game.view(state).actions.find(o=>o.id===id);assert(action);
    const handle=review(channel(),action.label);
    const cmd=handle.confirm();assert.deepEqual(cmd,game.request(state,id));
    state=game.step(state,cmd);assert.equal(game.step(state,cmd),state);
  }
  const original=channel();assert.throws(()=>original.review(packet(original,0,{witnesses:['ally']})));
  assert.throws(()=>original.review(packet(original,0,{effects:[['money',3]]})));
  assert.throws(()=>original.review(packet(original,0,{trigger:'deadline'})));
  choose('ask');choose('promise');assert.throws(()=>channel());assert.equal(game.packet(state,'mira').promises.length,0);
  state=game.step(state,game.request(state,'confirm'));assert.equal(game.packet(state,'mira').promises.length,1);
  choose('alert');const count=state.log.length;choose('wait');assert.equal(state.log.length,count);
  choose('wait');assert.ok(state.log.length>count);
  const cp=game.save(state);assert.deepEqual(game.restore(cp.text,cp.head),state);
  const stale=review(channel(),'Wait one watch');choose('swap');assert.throws(()=>stale.confirm());
});
test('every declared public world operation and link matches a cold direct receipt',t=>{
  const doc=sample(),game=W.compile(doc),covered=new Set(),endings=new Set(),rolls=new Set();
  const promise='ask promise confirm',tower=promise+' out up';
  const routes=[
    ['greet cancel greet confirm part join swap lead ask decline confirm'],
    [promise+' followup correct abandon confirm retire confirm'],
    [promise+' out discover confirm up negotiate confirm salvage confirm down back pilot confirm borrow confirm ring confirm',2],
    [promise+' out discover confirm up salvage confirm down back install confirm lose confirm reward confirm ring confirm'],
    ['out discover confirm up salvage confirm down back pilot confirm sail confirm'],
    [tower+' negotiate confirm'],
    ['out decoy stumble confirm recover back'],
    [promise+' alert out up asknews relay shortcut answer'],
    ['alert intervene wait season confirm'],
    ['alert season confirm answer miss confirm']
  ];
  let reviews=0;
  for(const [route,seed=1] of routes){
    let state=game.create('trial',seed),direct=state;
    const issue=()=>offer(()=>state,'world',game);
    for(const id of route.split(' ')){
      const control=game.request(direct,id);
      direct=game.step(direct,control);
      if(id==='confirm'||id==='cancel'){
        assert.throws(issue);
        state=game.step(state,game.request(state,id));
      }else{
        const visible=game.view(state),row=visible.actions.find(a=>a.id===id);
        assert(row,id);
        const ch=issue();
        assert.doesNotMatch(JSON.stringify(ch.packet),/NEVER_RELEASE_MARKER|"(?:effects|witnesses|claims|knowledge)":/);
        assert.deepEqual(ch.packet.choices.map(r=>r.label),visible.actions.map(a=>a.label));
        const pick=()=>review(ch,row.label);
        const yes=pick(),cancel=pick(),stale=pick();
        cancel.cancel();assert.throws(()=>cancel.confirm());
        assert.deepEqual(yes.preview,{mode:'world',actor:state.actor,label:row.label,cost:row.cost});
        const command=yes.confirm();
        assert.deepEqual(command,control);
        assert.throws(()=>yes.confirm());
        state=game.step(state,command);
        assert.equal(game.step(state,command),state);
        assert.throws(()=>stale.confirm());
        covered.add(id);reviews++;
      }
      const cp=game.save(state);
      state=game.restore(cp.text,cp.head);
      assert.deepEqual(state,direct);
    }
    if(state.ending){endings.add(state.ending);assert.throws(issue)}
    for(const result of state.rolls)rolls.add(result.passed);
  }
  assert.deepEqual(covered,new Set([...doc.actions,...doc.links].map(o=>o.id)));
  assert.deepEqual(endings,new Set(doc.outcomes.filter(o=>o.type==='terminal').map(o=>o.id)));
  assert.deepEqual(rolls,new Set([true,false]));
  t.diagnostic(covered.size+' public action and link IDs, '+reviews+' reviewed steps, all terminal branches and both skill outcomes.');
});
