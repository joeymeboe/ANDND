'use strict';
// Both starting points are earned via the desktop reader. The only persisted
// data we open is in a new directory owned by this run.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const C = require('../../release/catalog.cjs');
const P = require('../../review/reconcile/proof.cjs');
const J = require('../journey.cjs');
const load = (root,name) => require(path.join(root,'campaign',name+'.cjs'));
const operation = n => n.toString(16).padStart(32,'0');
const client = 'e'.repeat(32);

function fixture() {
  // Only reuse a fixture verified by the current V2.1 journey program.
  const base = path.join(P.base,'batch');
  if (!fs.existsSync(base)) return null;
  const program = P.sum(require.resolve('../journey.cjs')), pins = new Set();
  for (const name of fs.readdirSync(base).filter(n=>/^progressed-[a-f0-9]{16}$/.test(n))) {
    const q = C.read(path.join(base,name,'queue.json'));
    if (name==='progressed-'+C.hash(q).slice(0,16) && q.program===program) pins.add(q.pin);
  }
  if (pins.size>1) throw Error('Specify the approved test journey');
  return [...pins][0] ?? null;
}

function fresh(previous,folder) {
  const dm = load(previous,'dm-house43').open();
  const policy = load(previous,'game-runtime').Characters.house43, K = policy.creator;
  const draft = K.party(K.adjust({...K.defaults('fighter'),origin:'Elf'}),K.defaults('wizard'));
  const play = 'c'.repeat(32);
  // Fix the test seed at new-game creation, just as for the earned fixture.
  const db = load(previous,'session-desktop40').openCampaigns(folder,
    {...dm,start:params=>dm.start({...params,seed:1})},policy);
  try {
    const reply = load(previous,'session-zero44').playReply(db,client,
      {op:'new',play,draft,width:320,orbit:1,magic:1});
    assert.equal(JSON.parse(reply).view.revision,0);
  } finally { db.close(); }
  return {folder,play,pin:null,n:0};
}

function checkpoint(root,seed) {
  const dm = load(root,'dm-house43').open();
  const j = load(root,'session-journal40').open(seed.folder);
  try {
    const {snapshot,revision} = j.read(seed.play);
    const state = dm.restore(snapshot.state,snapshot.head);
    assert.equal(revision,seed.n);
    assert.equal(dm.head(state),snapshot.head);
    return {...seed,head:snapshot.head,place:dm.scene(state).place};
  } finally { j.close(); }
}

function starts(previous,root,pin=fixture()) {
  const seeds = [checkpoint(previous,fresh(previous,path.join(root,'fresh')))];
  if (pin!==null) {
    const earned = J.seedJournal(previous,pin,path.join(root,'earned'));
    seeds.push(checkpoint(previous,earned));
  }
  return seeds;
}

function session(seed,root,measure) {
  const folder = path.join(root,'saves'), play = seed.play;
  fs.cpSync(seed.folder,folder,{recursive:true});
  let db, journal, wire, dm, state, view, width, host, n = seed.n;
  const close = () => {
    journal?.close(); journal = null;
    db?.close(); db = null;
  };
  function receive(q) {
    const start=measure&&performance.now();
    const raw = wire(db,client,{play,width,...q});
    const ms=measure&&performance.now()-start;
    assert(Buffer.byteLength(raw)<=8*1024*1024);
    const v = JSON.parse(raw).view;
    assert.equal(v.revision,n);
    if(measure)measure({op:q.op,width,ms,bytes:Buffer.byteLength(raw),
      frameBytes:v.frame?Buffer.byteLength(JSON.stringify(v.frame)):0,
      triangles:v.frame?.orbit?.tri?.length??0,pending:!!v.pending,portals:v.frame?.portals?.length??0});
    return v;
  }
  function sync() {
    const {snapshot,revision} = journal.read(play);
    assert.equal(revision,n);
    assert.equal(snapshot.head,dm.head(state));
    assert.deepEqual(snapshot.state,state);
    assert.deepEqual(dm.view(state).actions,view.actions);
  }
  function resume(reader,size) {
    close();
    const expected = state ? dm.head(state) : seed.head;
    host=reader; width=size;
    db = load(host,'session-desktop40').openPlaytest(folder);
    journal = load(host,'session-journal40').open(folder);
    wire = load(host,'session-zero44').playReply;
    dm = load(host,'dm-house43').open();
    const {snapshot} = journal.read(play);
    assert.equal(snapshot.head,expected);
    state = dm.restore(snapshot.state,snapshot.head);
    view = receive({op:'resume',orbit:1,magic:1});
    sync();
    return view;
  }
  function choose(action) {
    assert(action && view.actions.some(a=>a.id===action.id));
    const current = dm.head(state);
    view = receive({op:'choose',stamp:view.stamp,choice:action.id,operation:operation(++n),orbit:1,magic:1});
    // Compare every committed transition to an independent replay. Never
    // substitute the in-memory state for the session's own durable journal.
    state = dm.choose(state,{id:action.id,head:current});
    sync();
    if (view.pending) {
      assert(!view.frame?.orbit && action.verb!=='confirm');
      choose(view.actions.find(a=>a.verb==='confirm'));
    }
  }
  function compatibility() {
    const plain = receive({op:'resume'});
    assert(!plain.frame.orbit);
    assert.deepEqual(plain.frame.views,view.frame.views);
    const legacy = db.handle({op:'resume',play,width});
    for (const v of [plain,legacy]) {
      assert(!v.frame?.orbit && v.stamp===view.stamp);
      assert.deepEqual(v.actions,view.actions);
    }
  }
  return {close,resume,choose,compatibility,scene:()=>dm.scene(state),
    get width(){return width;}, get view(){return view;}, get dm(){return dm;},
    get state(){return state;}, get steps(){return n-seed.n;}};
}
module.exports={load,starts,session,fixture};
