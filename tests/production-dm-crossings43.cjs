'use strict';
// Resolve only private fixture positions. Never export the chart or a label.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {sources,pins}=require('../campaign/dm-house-sources43.cjs');
const T=require('../campaign/dm-house-crossings43.cjs');
const G=require('../campaign/room-geometry43.cjs');
const {digest}=require('../campaign/rules-expansion/record.cjs');
function run(){
  const x=sources(),g=G.load(G.full),engine=T.bind(x,g);
  const all={},counts={solo:0,pair:0,pairedDenied:0,occupied:0,alternate:0,reversed:0,conditional:0,staged:0};
  const yes=()=>true;
  const record=(k,t)=>{counts[k]++;all[t][k]=(all[t][k]||0)+1};
  const scene=(token,actor,grouped)=>{
    const e=g.endpoints[token],b=g.endpoints[e.reverse];
    const m=(place,position)=>({place,status:'alive',position,facing:null,cells:[],known:[],discoveries:[],prepared:[],
       seen:[],attempts:[],steps:0,visited:[place]});
    return {actor,grouped,doors:{},cleared:{},crossings:0,support:null,enabled:[],owners:{},
      members:{[actor]:m(e.origin,e.at),[T.other(actor)]:grouped?m(e.origin,b.alternatives[0]??null):m(null,null)}};
  };
  const denied=(s,t,extra=[])=>{
    const before=structuredClone(s);
    assert.equal(engine.plan(s,t,extra),null);
    assert.throws(()=>engine.advance(s,{token:t},yes,{occupied:extra}));
    assert.deepEqual(s,before);
  };
  const ops=(s,t)=>T.operations(s,x,t,yes,yes).map(v=>v.op);
  const apply=(s,t,op,test=yes)=>T.apply(s,x,{op,token:t},yes,yes,test);
  const spring=Object.entries(x.rules.gates).find(([,v])=>v.mode==='spring')[0];
  const [out,back]=x.inventory.routes[spring].ends;
  for(const k of T.actors)for(const grouped of [false,true]){
    const s=scene(out,k,grouped);
    denied(s,out);
    const fail=structuredClone(s);
    assert.equal(apply(fail,out,'search',()=>false).success,false);
    assert.ok(!ops(fail,out).includes('search'));
    denied(fail,out);
    assert.throws(()=>apply(s,out,'support'));
    apply(s,out,'search');
    denied(s,out);
    apply(s,out,'pull');
    denied(s,out);
    const cancelled=structuredClone(s);
    T.releaseLever(cancelled);
    assert.throws(()=>apply(cancelled,out,'support'));
    const cold=JSON.parse(JSON.stringify(s));
    assert.deepEqual(ops(s,out),ops(cold,out));
    apply(s,out,'support');
    if(grouped){
      denied(s,out);
      apply(s,out,'show');
    }
    const damaged=structuredClone(s);
    damaged.support=null;
    denied(damaged,out);
    engine.advance(s,{token:out},yes);
    assert.throws(()=>apply(s,back,'release'));
    engine.advance(s,{token:back},yes);
    apply(s,out,'release');
    denied(s,out);
    if(!grouped){
      apply(s,out,'pull');apply(s,out,'support');
      s.members[T.other(k)].place=s.members[k].place;
      engine.advance(s,{token:out},yes);
      s.actor=T.other(k);
      T.discover(s,s.actor,spring);
      assert.ok(!ops(s,out).includes('release'));
      assert.throws(()=>apply(s,out,'release'));
      denied(s,out);
    }
  }
  for(const [token,e] of Object.entries(g.endpoints)){
    all[token]={};
    const rule=x.rules.gates[e.route],b=g.endpoints[e.reverse];
    if(x.inventory.routes[e.route].control)record('staged',token);
    for(const actor of T.actors)for(const grouped of [false,true]){
      const s=scene(token,actor,grouped),idle=T.other(actor);
      const otherBefore=structuredClone(s.members[idle]);
      if(!['free','trap'].includes(rule.mode)){
        denied(s,token);
        record('conditional',token);
        if(rule.mode==='latch'&&e.origin===rule.toSide)assert.deepEqual(ops(s,token),[]);
        if(rule.mode==='access')assert.ok(!ops(s,token).includes('search'));
        if(rule.mode==='lock')assert.ok(!ops(s,token).includes('key'));
      }
      // Distinct from a live discovery. This is the independent truth
      // table after a verified event, including doors opened from below.
      s.enabled.push('receipt');
      s.doors[e.route]={open:true,supported:true,lever:null};
      if(rule.mode==='spring')s.support=e.route;
      if(rule.mode==='contact')s.cleared.copy=true;
      if(rule.mode==='guard')s.cleared.spirit=true;
      if(T.hidden(rule.mode))denied(s,token);
      for(const k of T.movers(s)){
        T.discover(s,k,e.route);
      }
      if(grouped&&(!b.alternatives.length&&b.landing||!e.alternatives.length)){
        if(!e.alternatives.length)denied(s,token);
        record('pairedDenied',token);
        continue;
      }
      for(const mode of ['pending','ending','withdrawn','fight'])denied({...s,[mode]:true},token);
      if(e.landing){
        denied(s,token,[e.landing]);record('occupied',token);
        if(grouped){
          denied(s,token,e.alternatives);
          for(let j=1;j<e.alternatives.length;j++){
            const variant=structuredClone(s);
            engine.advance(variant,{token:token},yes,{occupied:e.alternatives.slice(0,j)});
            assert.deepEqual(variant.members[idle].position,e.alternatives[j]);
            record('alternate',token);
          }
        }
      }
      const snapshot=structuredClone(s);
      const plan=engine.plan(s,token);
      assert.deepEqual(snapshot,s);
      assert.ok(plan);
      engine.advance(s,{token:token},yes);
      record(grouped?'pair':'solo',token);
      assert.equal(s.crossings,1);
      assert.deepEqual(s.members[actor].position,e.landing);
      for(const k of T.movers(s)){
        const m=s.members[k];
        assert.equal(m.place,e.destination);
        assert.equal(m.steps,1);
        assert.ok(m.known.includes(token)&&m.known.includes(e.reverse));
        if(m.position)assert.equal(m.position[0],g.places[e.destination].layer);
      }
      if(!grouped)assert.deepEqual(s.members[idle],otherBefore);
      else assert.deepEqual(s.members[idle].position,e.alternatives[0]);
      denied(s,token);
      if(!grouped||b.alternatives.length){
        engine.advance(s,{token:e.reverse},yes);
        assert.equal(s.crossings,2);
        assert.equal(s.members[actor].place,e.origin);
        assert.deepEqual(s.members[actor].position,e.at);
        record('reversed',token);
      }else denied(s,e.reverse);
    }
    assert.equal(all[token].solo,2);
  }
  const fresh=scene(out,'hero',false);
  denied(fresh,'not-an-interior-side');
  assert.throws(()=>T.bind(x,{...g,edition:pins.rules}));
  assert.throws(()=>T.bind(x,{...g,scene:pins.inventory}));
  assert.throws(()=>G.load(pins.rules));
  assert.equal(counts.staged,32);
  const file=path.resolve(__dirname,'../private/campaigns/production-source/house/permissions43b.json');
  const result=JSON.stringify({edition:g.edition,geometry:G.full,rules:pins.rules,byDirection:all,counts});
  if(!fs.existsSync(file))fs.writeFileSync(file,result,{flag:'wx',mode:0o600});
  assert.ok(fs.readFileSync(file,'utf8')===result);
  console.log('PASS house.1 | '+Object.keys(all).length+' directions | 4 support and return cases | '+digest(result));
  console.log(counts);
}
try{run()}catch(e){console.error('Local traversal failed',e.stack.split('\n').filter(l=>/^    at /.test(l)).slice(0,5));process.exitCode=1}
