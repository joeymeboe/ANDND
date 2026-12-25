'use strict';
// Test isolated room policies separately from journeys. There is no fixture
// injection seam in open(), and no history edited here can be restored.
const assert=require('node:assert/strict');
const T=require('../campaign/dm-house-crossings43.cjs');
const G=require('../campaign/room-geometry43.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const X=require('../campaign/dm-house-sources43.cjs');
const {Characters:{creator2:K}}=require('../campaign/game-runtime.cjs');
const {bind}=require('../campaign/session-effects43.cjs');
const incidents=require('../campaign/dm-house-incidents43.cjs');
function run(){
 const x=X.sources(),g=G.load(G.full),engine=T.bind(x,g),risk=incidents.bind(x,engine);
 const {inventory:i,rules:r}=x;
 const init=E.start(x,{partyBuild:K.party(K.defaults('rogue'),K.defaults('fighter')),seed:21,play:'2'.repeat(32)});
 const all=[];
 let personal=0,operated=0,skipped=0,negative=0,interruptions=0,swaps=0;
 for(const [id,edge]of Object.entries(i.routes)){
  const gate=r.gates[id];
  for(const k of T.actors)for(const nearby of [false,true]){
    const w=T.other(k),s=structuredClone(init),m=s.members[k],peer=s.members[w];
    const [t,u]=edge.ends,e=g.endpoints[t];
    const actions=(token=t)=>T.operations(s,x,token,E.canSee,()=>true).map(a=>a.op);
    s.actor=k;
    m.place=e.origin;m.position=e.at;
    m.light={kind:'torch',until:3600};
    if(nearby){peer.place=m.place;peer.position=g.endpoints[u].alternatives[0]??null}
    const channels={};
    const op=(verb,token=t)=>{
      assert.ok(actions(token).includes(verb));
      const start=structuredClone(s);
      s.pending={verb,token};
      assert.equal(actions(token).length,0);
      assert.equal(engine.plan(s,token),null);
      s.pending=null;
      assert.deepEqual(start,s);
      interruptions++;
      const out=T.apply(s,x,{op:verb,token},E.canSee,()=>true,()=>true);
      assert.ok(out.success&&out.who.includes(k)&&(!out.who.includes(w)||nearby));
      channels[verb]=out.who;
      operated++;
    };
    const before=structuredClone(peer);
    if(T.hidden(gate.mode)){
      assert.ok(!T.admits(s,x,e,k));
      if(gate.mode==='access'){
        assert.ok(!actions().includes('search'));negative++;
        s.enabled.push(x.conditions.milestones[0].prior[0]);
      }
      op('search');personal++;
      assert.ok(m.discoveries.includes(id)&&!peer.discoveries.includes(id));
      assert.deepEqual(channels.search,[k]);
      assert.equal(engine.plan(s,t),null);
      s.actor=w;
      assert.equal(engine.plan(s,t),null);
      s.actor=k;
      swaps++;
      if(nearby){
        op('show');
        assert.ok(peer.discoveries.includes(id));
      }
      if(gate.mode==='spring'){op('pull');op('support')}
      else op('open');
    }else if(gate.mode==='lock'){
      assert.ok(!actions().includes('key'));
      assert.ok(!T.operations(s,x,t,E.canSee,()=>false).length);
      s.owners.key=w;assert.ok(!actions().includes('key'));
      negative+=3;
      if(nearby){s.owners.key=k;op('key')}else op('pick');
    }else if(gate.mode==='slab'||gate.mode==='lift')op('force');
    else if(['contact','guard'].includes(gate.mode)){
      op(gate.mode);
      assert.ok(!T.admits(s,x,e,k));
      negative++;
      // Encounter success is a separate H.3.2 receipt.
      s.cleared[gate.mode==='contact'?'copy':'spirit']=true;
    }else assert.ok(['trap','free'].includes(gate.mode));
    if(!nearby)assert.deepEqual(peer,before);
    assert.ok(T.admits(s,x,e,k));
    assert.ok(!T.admits(s,x,g.endpoints[u],k));
    if(!nearby){
      const path=engine.plan(s,t);
      assert.ok(path);
      engine.advance(s,{token:t},E.canSee);
      assert.ok(T.admits(s,x,g.endpoints[u],k));
      assert.deepEqual(peer,before);
      if(gate.mode==='lift'){
        op('lower',u);assert.equal(engine.plan(s,u),null);op('raise',u);
      }
      if(gate.mode==='latch'){
        assert.ok(!actions(u).includes('search'));
        const alt=structuredClone(s);
        alt.members[k].discoveries=[];
        assert.deepEqual(T.operations(alt,x,u,E.canSee,()=>true).map(c=>c.op),['observe']);
        assert.equal(engine.plan(alt,u),null);
        T.apply(alt,x,{token:u,op:'observe'},E.canSee,()=>true,()=>true);
        assert.ok(engine.plan(alt,u));
        negative++;
      }
      engine.advance(s,{token:u},E.canSee);
      assert.equal(m.place,edge.a);assert.equal(m.steps,2);
    }
    all.push({edge:id,actor:k,nearby,channels});
  }
 }
 // Positive and negative cell tests for the independently placed hazard.
 const p=G.proximity().records.pit.trigger;
 const site=r.locations.trap;
 for(const k of T.actors){
    const s=structuredClone(init),m=s.members[k],rows=[];
    s.actor=k;m.place=site;m.position=p;m.light={kind:'torch',until:100};
    assert.equal(risk.near(s,site,[p],rows),true);
    assert.equal(m.fallen,'prone');assert.ok(s.world.collapse);
    assert.equal(s.crossings,0);
    if(m.status==='alive')assert.ok(risk.obstacle(s,p));
    else assert.notEqual(s.actor,k);
    const b=bind({play:s.play,edition:X.pins.inventory,rules:X.pins.rules},()=>rows);
    assert.ok(b.rebuild([{revision:1,head:E.tag(rows)}]).events.length);
    skipped++;
 }
 assert.equal(all.length,288);
 assert.ok(!Object.values(i.endpoints).some(e=>!i.places[e.origin].traversable||!i.places[e.destination].traversable));
 console.log('PASS actor permissions | role and separation cases',all.length,'personal checks',personal,
   'operations',operated,'interruptions',interruptions,'switches',swaps,'refusals',negative,'isolated hazards',skipped);
 console.log('matrix',E.tag(all));
}
try{run()}catch(e){console.error('Permission case failed',e.stack.split('\n').filter(l=>/^    at /.test(l)).slice(0,4)
 .map(l=>l.match(/([a-z0-9_-]+\.cjs:\d+)/)?.[1]));process.exitCode=1}
