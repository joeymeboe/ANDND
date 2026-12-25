'use strict';
// Two isolated synthetic reader circuits. Only aggregate output unless the
// disposable host explicitly requests a private local restore on its pipe.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {named,declarations}=require('../../campaign/production-source/intro-next-named.cjs');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const {build}=require('./route-matrix.cjs');
function read(leaf){
  const p=path.join(__dirname,'../../private/campaigns',leaf);
  const st=fs.lstatSync(p);
  assert(st.isFile()&&st.nlink===1&&st.uid===process.getuid()&&!(st.mode&0o077)&&fs.realpathSync(p)===p);
  return fs.readFileSync(p,'utf8');
}
function run(){
const files={area:read('production-maps/intro.andnd'),geometry:read('production-maps/survey/geometry.json'),
  landmarks:read('production-maps/landmarks.json'),records:read('production-source/connection-'+declarations.records+'.json')};
const reader=named(files),area=A.read(files.area),matrix=build();
const controls=read('production-maps/survey/controls.json');
assert.equal(digest(controls),'1978051b3d721fbd799640752afa1ca35bf32a88cd6e8e09bb17011072c9974a');
const {ledger}=JSON.parse(controls);
const counts={crossings:0,named:0,keyed:0,acquired:0,gates:0,stops:0,refused:0,restarts:0};
function deny(f){assert.throws(f);counts.refused++}
function initial(idx){
  let play=P.create(area,{play:'ab'[idx].repeat(24),seed:[0,19][idx],rng:2});
  if(idx)play=P.step(area,play,P.request(area,play,{verb:'switch'}));
  return reader.begin(play);
}
function progress(idx,start,amount,verify){
  let slot=start;
  const update=cmd=>{slot=reader.act(slot.state,slot.head,cmd)};
  const fail=cmd=>deny(()=>reader.act(slot.state,slot.head,cmd));
  for(let i=0;i<amount;i++){
    const before=reader.restore(slot.state,slot.head);
    const edge=matrix.plans[idx].steps[before.revision];
    assert(edge&&edge.from===before.place);
    const origin=ledger.find(r=>r.idx===idx&&r.position.revision===before.revision);
    assert.deepEqual(before,origin.position);
    const actor=before.actor;
    const approach={verb:'approach',id:edge.id};
    if(!slot.state.pending){
      for(const item of matrix.items.filter(t=>t.at===edge.from)){
        if(slot.state.play.owners[item.id]===actor)continue;
        update({verb:'take',id:item.id});counts.acquired++;
        assert.equal(slot.state.play.owners[item.id],actor);
      }
      const gate=edge.needs.find(f=>!slot.state.play.known[actor].includes(f));
      if(gate){
        const event=matrix.events.find(e=>e.at===edge.from&&e.fact===gate&&e.on==='check');
        fail(approach);
        update({verb:'check',id:event.id});fail(approach);
        update({verb:'cancel'});fail(approach);
        update({verb:'check',id:event.id});update({verb:'confirm'});
        assert(slot.state.play.known[actor].includes(gate));counts.gates++;
      }
      if(verify){
        fail({verb:'go',id:edge.id});
        const prior=slot;
        update(approach);
        fail(approach);fail({verb:'confirm'});
        const stopped=slot.head;
        update({verb:'stop',receipt:stopped});
        assert.deepEqual(prior.state.play,slot.state.play);
        assert.notEqual(prior.head,slot.head);
        update(approach);
        fail({verb:'arrive',receipt:stopped});
        counts.stops++;
      }
      if(!slot.state.pending)update(approach);
    }
    const previous=slot;
    const {segment,...path}=slot.state.pending.path;
    assert.deepEqual(path,origin.req);
    assert.equal(segment.crossingFeet,null);
    assert.equal(segment.tactical,false);
    if(segment.mode==='named')counts.named++;
    if(verify){
      const changed=structuredClone(slot);
      changed.state.pending.path.segment.crossingFeet=0;
      deny(()=>reader.restore(changed.state,slot.head));
      deny(()=>reader.restore(changed.state,digest(A.canonical(changed.state))));
      const restored=named(files);
      const snap=JSON.parse(JSON.stringify(slot));
      assert.deepEqual(restored.restore(snap.state,snap.head),before);
      counts.restarts++;
    }
    update({verb:'arrive',receipt:slot.head});
    assert.deepEqual(reader.restore(slot.state,slot.head),origin.n);
    if(verify){
      fail({verb:'arrive'});
      deny(()=>reader.act(slot.state,previous.head,approach));
    }
    counts.crossings++;
  }
  return slot;
}
function host(){
  const {play,action,checkpoint}=JSON.parse(fs.readFileSync(0,'utf8'));
  const idx=['a'.repeat(24),'b'.repeat(24)].indexOf(play);
  assert(idx!==-1);
  let point=checkpoint||initial(idx);
  const pos=reader.restore(point.state,point.head);
  assert.equal(point.state.play.play,play);
  assert.equal(pos.actor,idx?'ally':'hero');
  if(action!==null){
    assert(checkpoint);
    if(action==='preview'){
      const edge=matrix.plans[idx].steps[pos.revision];
      point=reader.act(point.state,point.head,{verb:'approach',id:edge.id});
    }else if(action==='cancel'){
      point=reader.act(point.state,point.head,{verb:'stop',receipt:point.head});
    }else if(action==='half'){
      assert(pos.revision===0&&point.state.pending);
      point=progress(idx,point,16,false);
    }else{
      assert(action==='finish'&&pos.revision===16);
      point=progress(idx,point,16,false);
    }
  }
  const state=reader.restore(point.state,point.head);
  const view={play,actor:state.actor,crossings:state.revision,pending:point.state.pending!==null,
    returned:state.revision===32&&state.place===area.entry};
  process.stdout.write(JSON.stringify({basis:reader.basis,view,events:[],checkpoint:point}));
}
function test(){
  for(const k of Object.keys(files))deny(()=>named({...files,[k]:files[k]+' '}));
  const records=JSON.parse(files.records);
  for(const excluded of records.held){
    const start=initial(0);
    deny(()=>reader.act(start.state,start.head,{verb:'approach',id:excluded}));
  }
  for(const idx of [0,1]){
    const slot=progress(idx,initial(idx),32,true);
    const s=slot.state.play;
    assert.equal(s.at[s.actor],area.entry);
    assert.equal(s.rolls.length,1);
    assert(matrix.items.every(it=>s.owners[it.id]===s.actor));
    assert(!slot.state.pending&&!s.pending);
  }
  counts.keyed=Object.values(records.places).filter(p=>p.staged&&p.assignment).length;
  assert.equal(counts.named,8);
  assert.equal(counts.keyed,14);
  console.log('PASS',counts.crossings,'continuous staged crossings across 2 reader orders,',counts.named,'named only,',counts.keyed,'keyed rooms. No tactical crossing or invented price.');
  console.log('PASS',counts.acquired,'reader acquisitions,',counts.gates,'confirmed gates,',counts.stops,'stops,',counts.restarts,'reconstructed approaches and',counts.refused,'denials.');
  console.log('LIMIT One traveler at a time. Both unmeasured openings stay named only, both source boundary candidates are withheld and no real placements or movement approved.');
}
if(process.argv[2]==='--reader')host();else test();
}
try{run()}catch(e){
  console.error('STOP',String(e.stack).match(/intro-next-named\.cjs:\d+:/g)?.join(' '));process.exitCode=1;
}
