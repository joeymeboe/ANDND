'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {build,tag}=require('./route-matrix.cjs'),{bind}=require('../../campaign/dm-witness.cjs');
function main(){
  process.umask(0o077);
  const read=f=>fs.readFileSync(path.join(__dirname,'../../private/campaigns',f),'utf8');
  const staged=read('production-maps/intro.andnd'),area=A.read(staged);
  const source=read('production-source/optical-v1/intro-witness37.json'),doc=JSON.parse(source);
  const events=area.events.filter(e=>doc.reader[e.id]),plan=build().plans[0].steps;
  let s,denied=0,reopens=0,misses=0,reports=0;
  function deny(fun){assert.throws(fun);denied++}
  const latest=()=>{const slot={area,play:s,board:null,draft:''};return {slot,actor:s.actor,head:tag(slot)}};
  const make=(fn=latest)=>bind('editor',staged,source,fn);
  const local=make();
  deny(()=>bind('player',staged,source,latest));
  deny(()=>bind('editor',staged+' ',source,latest));
  deny(()=>bind('editor',staged,source+' ',latest));
  const step=x=>{s=P.step(area,s,P.request(area,s,x))};
  const snapshot=()=>{
    const data=structuredClone(latest()),v=local.capture();
    assert.deepEqual(v,make(()=>data).capture());assert.equal(latest().head,data.head);
    assert.equal(v.chart,null);assert.deepEqual(v.permissions,[]);reopens++;
    return v;
  };
  const found=new Set();
  for(const e of events){
    const steps=plan.slice(0,plan.findIndex(x=>x.from===e.at));
    assert.equal(steps.at(-1)?.to,e.at);
    let miss=false,pass=false;
    for(let seed=0;seed<128&&(!pass||(!miss&&e.on==='check'));seed++){
      s=P.create(area,{seed,play:'6'.repeat(24),rng:2});
      step({verb:'group'});
      for(const x of steps){
        const k=x.needs.find(q=>!s.known.hero.includes(q));
        if(k){
          const gate=events.find(t=>t.fact===k);step({verb:'check',id:gate.id});step({verb:'confirm'});
          if(!s.known.hero.includes(k))break;
        }
        step({verb:'go',id:x.id});
      }
      if(s.at.hero!==e.at)continue;
      const before=local.capture().receipts.length;
      if(e.on==='check'){
        step({verb:'check',id:e.id});
        if(!miss&&!pass){
          const preview=snapshot();assert(preview.paused&&!preview.receipts.length);
          step({verb:'cancel'});assert.equal(snapshot().receipts.length,before);
          step({verb:'check',id:e.id});
        }
        step({verb:'confirm'});
        if(!s.rolls.at(-1).success){
          if(!miss){assert.equal(snapshot().receipts.length,before);miss=true;misses++}
          continue;
        }
      }else{
        const n=P.options(area,s).findIndex(x=>x.id===e.id);
        step({verb:'consider',text:'Examine it.',n,label:P.options(area,s)[n].label});
        assert(snapshot().paused);step({verb:'confirm'});
      }
      if(pass)continue;
      const after=snapshot();assert.equal(after.receipts.length,before+1);
      const last=after.receipts.at(-1);
      assert.equal(last.turn,s.revision);found.add(last.address);
      assert.equal(local.recheck(last).source,'direct');
      for(const patch of [{turn:0},{address:'foreign'},{receipt:'earlier'},{actor:'ally'}])
        deny(()=>local.recheck({...last,...patch}));
      const changed=structuredClone(latest());
      changed.slot.play.history.at(-1).audience.push('ally');changed.head=tag(changed.slot);
      deny(()=>make(()=>changed).capture());
      assert(!s.known.ally.includes(e.fact));
      step({verb:'report',fact:e.fact});assert(s.known.ally.includes(e.fact));reports++;
      deny(()=>local.recheck(last));step({verb:'switch'});
      assert(!snapshot().receipts.some(x=>x.turn===last.turn));
      deny(()=>local.recheck(last));
      step({verb:'switch'});assert.equal(snapshot().receipts.at(-1).address,last.address);
      pass=true;
    }
    assert(pass&&(miss||e.on==='inspect'));
  }
  assert.equal(found.size,5);assert.equal(misses,4);assert.equal(reports,5);
  console.log('PASS 5 direct proofs, 4 misses, 5 reports distinct from direct observations,',reopens,'restores,',denied,'refusals.');
  console.log('HOLD private, pending and absent observations excluded. No audience expansion, map, campaign activation or dialogue.');
}
try{main()}catch(e){
  console.error(e.name,(e.stack||'').split('\n').filter(x=>x.startsWith('    at ')).slice(0,6).map(x=>x.match(/[^/ :]+\.(?:c?js):\d+/)?.[0]));
  process.exitCode=1;
}
