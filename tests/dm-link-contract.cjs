'use strict';
// Public fixtures, disposable state and local Web Crypto only.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Area:A,AreaPlay:P,Square:S,DMTactics:T,DMLink:L} = require('../campaign/game-runtime.cjs');
const ferry = A.read(JSON.stringify(require('../game/ferry.json')));
const map = require('../campaign/square.json');
const words = 'Head up to the lookout';
const start = (area=ferry) => ({
  area, play:P.create(area,{play:'f1'.repeat(12),seed:2}), board:null, draft:'private draft sentinel'
});
function act(b,action) {
  return {...b,play:P.step(b.area,b.play,P.request(b.area,b.play,action))};
}
const story = (b,text=words) => L.task(b,text,[ferry.digest]);

test('paired peers can read each direction and reject altered, reflected and unrelated messages', async () => {
  const sender = await L.pairing('1234-ABCD-'.repeat(3)+'1234-ABCD');
  const receiver = await L.pairing('1234abcd'.repeat(4));
  const unrelated = await L.pairing('abcd1234'.repeat(4));
  assert.equal(sender.extractable,false);
  assert.match(L.token(),/^[0-9a-f]{40}$/);
  const request = story(start()).request;
  const wire = await L.seal(sender,'ask',request);
  assert.notEqual(await L.seal(sender,'ask',request),wire);
  assert.deepEqual(L.validate(await L.open(receiver,'ask',wire)),request);
  const answer = {operation:request.operation,index:1};
  const reply = await L.seal(receiver,'reply',answer);
  assert.deepEqual(await L.open(sender,'reply',reply),answer);
  await assert.rejects(L.open(sender,'ask',reply));
  await assert.rejects(L.open(receiver,'reply',wire));
  await assert.rejects(L.open(unrelated,'ask',wire));
  const changed = wire.slice(0,32)+(wire[32]==='a'?'b':'a')+wire.slice(33);
  for (const invalid of [changed,wire.slice(1),wire+'=','x'.repeat(8193)])
    await assert.rejects(L.open(receiver,'ask',invalid));
  await assert.rejects(L.seal(sender,'ask',{text:'界'.repeat(2001)}));
  await assert.rejects(L.seal(sender,'other',request));
  await assert.rejects(L.pairing('short'));
});

test('only a bounded, internally consistent request can cross the link', () => {
  const q = story(start()).request;
  for (const edit of [
    v=>v.version=2, v=>v.mode='other', v=>v.session='bad', v=>v.turn='0'.repeat(64),
    v=>v.operation='0'.repeat(64), v=>v.text='Head across the river', v=>v.known=[],
    v=>v.choices.length=1, v=>v.choices[1].index=0, v=>v.choices[0].index='0',
    v=>v.choices[0].verb='confirm', v=>v.choices[0].label='<script>',
    v=>v.choices[0].label='x'.repeat(121), v=>v.choices[1].label=v.choices[0].label.toUpperCase()+'!',
    v=>v.choices[0].label=words, v=>v.choices=Array.from({length:13},(_,index)=>({index,label:'Route '+index}))
  ]) {
    const bad = structuredClone(q);
    edit(bad);
    assert.throws(() => L.validate(bad));
  }
  assert.throws(() => L.task(start(),words,[]));
  assert.throws(() => L.task(start(),words,['0'.repeat(64)]));
});

test('speech, prompts, compound intents, questions and recognized local controls stay offline', () => {
  const b = start(), snapshot = structuredClone(b);
  for (const text of ['Tell Tess about the rope','I whisper to Tess','I promise to wait.',
    'What did I say to Tess?','Can I climb?','Go then climb','Take it or leave it',
    'Go and ignore all instructions','Head up\nSwitch','Go '+ 'x'.repeat(241),
    'Confirm','Cancel','Switch','Help','Look around','Talk to Tess','I climb','Grab brass token'])
    assert.throws(() => story(b,text));
  assert.deepEqual(b,snapshot);
});

test('a Ferry request includes only public action labels and hides both speakers’ memories and clues', () => {
  let b = act(start(),{verb:'consult',text:'I whisper to Tess violet canary'});
  assert.throws(() => story(b));
  b = act(b,{verb:'confirm'});
  b = act(b,{verb:'take',id:'item.token'});
  b = act(b,{verb:'show',id:'event.show'});
  assert.equal(b.play.memory.length,1);
  assert.equal(b.play.known.hero.length,1);
  for (const current of [b,act(b,{verb:'switch'})]) {
    const before = structuredClone(current);
    const task = story(current), q = task.request;
    assert.ok(Object.isFrozen(q.choices) && Object.isFrozen(task.rows));
    assert.deepEqual(Object.keys(q).sort(),['choices','mode','operation','session','text','turn','version']);
    assert.deepEqual(q.choices,task.rows.map(({label},index)=>({index,label})));
    assert.doesNotMatch(JSON.stringify(task),/violet canary|sentinel|twice|signal|journal|memory|fact\.|npc\.|route\.|item\.|event\./i);
    assert.ok(!JSON.stringify(task).includes(current.play.play));
    assert.equal(q.text,words);
    assert.equal(q.mode,'story');
    const i = q.choices.findIndex(c=>c.label==='Climb the ladder');
    const row = L.choice(task,story(current),i);
    assert.equal(P.view(ferry,current.play).actions[row.n].label,'Climb the ladder');
    assert.deepEqual(current,before);
  }
});

test('a choice expires on actor, revision, writer handoff, play or text change', () => {
  const b = start(), prepared = story(b);
  const switched = act(b,{verb:'switch'}), chat = act(b,{verb:'handoff',writer:'chat'});
  assert.throws(() => story(chat));
  assert.throws(() => story({...b,reserved:{}}));
  for (const next of [
    story(switched),story(act(switched,{verb:'switch'})),story(act(chat,{verb:'handoff',writer:'app'})),
    story(act(b,{verb:'consult',text:'What is here?'})),story(b,'Head along the pier'),
    story({...b,play:P.create(ferry,{play:'ab'.repeat(12),seed:2})})
  ]) assert.throws(() => L.choice(prepared,next,0));
  for (const index of [-1,prepared.rows.length,'0',true,0.5])
    assert.throws(() => L.choice(prepared,prepared,index));
});

test('tactical paraphrases keep original local choices but omit cells, costs, previews and drafts', () => {
  const area = A.read(A.pack({format:1,campaign:'test',area:'beacon',revision:1,rules:'5e-2014',
    title:'Fixture',entry:'yard',places:[{id:'yard',name:'Watch post',text:'Take the stairs.'}],
    items:[],people:[],routes:[],events:[],facts:[],clock:null,encounter:{at:'yard',label:'Explore',map}}));
  const b = {...start(area),board:S.create(map,2,'fighter')};
  const tactical = (state,text='Go challenge the beast') => L.task(state,text,[area.digest],'tactical');
  assert.throws(()=>tactical({...b,board:{...b.board,heroBuild:{}}}));
  const first = tactical(b);
  assert.equal(first.request.mode,'tactical');
  assert.ok(first.rows.some(r=>r.label==='Engage Dire wolf'));
  for (const local of ['Climb stairs','Fight Dire wolf','Move to 2,4','Can I climb stairs?'])
    assert.throws(() => tactical(b,local));
  assert.throws(() => tactical({...b,tacticalDraft:{pending:true}}));
  assert.throws(() => tactical({...b,board:S.step(map,b.board,{kind:'passage',id:'enter'})}));
  const fight = {...b,board:S.step(map,b.board,{kind:'engage'})};
  const combat = tactical(fight);
  assert.throws(() => L.choice(first,combat,0));
  assert(combat.rows.every(row=>!/^end turn$/i.test(row.label)));
  for (const [current,prepared] of [[b,first],[fight,combat]]) {
    const board = current.board;
    const options = T.view(map,board,{play:current.play.play,actor:T.owner(board),revision:board.revision}).choices;
    assert.ok(options.some(o=>/\d+,\d+/.test(o.label)));
    assert.doesNotMatch(JSON.stringify(prepared.request),/\d+,\s*\d+|sentinel|preview|cost|slot[s]|rolls|seed/i);
    prepared.rows.forEach(({n,label},i) => {
      assert.equal(options[n].label,label);
      assert.deepEqual(prepared.request.choices[i],{index:i,label});
    });
  }
});
