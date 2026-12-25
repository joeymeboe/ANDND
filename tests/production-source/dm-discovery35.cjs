'use strict';
// No active slots, phone or live host. Do not log assertion contents.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {review}=require('../../campaign/dm-discovery.cjs'),{build,tag}=require('./route-matrix.cjs');
const read=f=>fs.readFileSync(path.resolve(__dirname,'../../private/campaigns',f),'utf8');
function main(){
  process.umask(0o077);
  const areaBytes=read('production-maps/intro.andnd'),area=A.read(areaBytes);
  const raw=f=>read('production-source/optical-v1/'+f+'.json');
  const graph=raw('connection-join35'),ref=raw('intro-reference34');
  const m=build(),steps=m.plans[0].steps,stop=steps.findIndex(e=>e.needs.length);
  let s,denied=0,other=0,restores=0;
  const latest=()=>{const slot={area,play:s,board:null,draft:''};return {slot,head:tag(slot),actor:s.actor}};
  const host=(read=latest)=>review('editor',areaBytes,graph,ref,read),r=host();
  const deny=f=>{assert.throws(f);denied++};
  for(const i of [0,1,2,3]){
    const args=['editor',areaBytes,graph,ref,latest];args[i]+=' ';deny(()=>review(...args));
  }
  const observe=()=>{
    const frozen=JSON.parse(JSON.stringify(latest())),head=frozen.head,p=r.capture();
    assert.deepEqual(host(()=>frozen).capture(),p);restores++;
    assert.equal(p.chart,null);assert.deepEqual(p.permissions,[]);
    assert.equal(latest().head,head);
    if(p.paused)assert.equal(p.movements.length+p.contacts.length,0);
    for(const t of p.movements){
      const x=P.options(area,s)[t.index];
      assert.equal(x.verb,'go');
      const source=Object.values(JSON.parse(ref).controls).find(e=>e.control===x.id&&e.origin===s.at[s.actor]);
      assert.equal(t.mode,source.status==='reader-only'?'review-named':'review-approach');
    }
    return p;
  };
  const step=x=>{s=P.step(area,s,P.request(area,s,x))};
  const move=(e,p)=>p.movements.find(t=>P.options(area,s)[t.index].id===e.id);
  const fresh=seed=>P.create(area,{play:'6'.repeat(24),seed,rng:2});
  s=fresh(0);
  const first=observe(),t=move(steps[0],first);
  assert(t&&!t.paired&&first.knownVisits===1&&first.contacts.length>0);
  assert.deepEqual(r.recheck(first,t).permissions,[]);
  for(const change of [{index:-1},{mode:'walk'},{paired:true},{receipt:'expired'},{room:1}])
    deny(()=>r.recheck(first,{...t,...change}));
  deny(()=>r.recheck({...first,chart:{}},t));deny(()=>r.recheck(first,first.contacts[0]));
  deny(()=>host(()=>({...latest(),actor:'ally'})).capture());
  deny(()=>host(()=>({...latest(),head:'0'.repeat(64)})).capture());
  const talk=P.options(area,s)[first.contacts[0].index];
  assert(!first.contacts[0].heard);step({verb:'talk',id:talk.id});
  assert(observe().contacts.find(c=>P.options(area,s)[c.index].id===talk.id).heard);
  deny(()=>r.recheck(first,t));
  for(const corrupt of [p=>p.writer='external',p=>p.history[0].actor='ally',p=>p.history[0].audience.push('ally'),
     p=>p.history[0].line='',p=>p.at.hero=steps[0].to]){
    const v=JSON.parse(JSON.stringify(latest()));corrupt(v.slot.play);v.head=tag(v.slot);
    deny(()=>host(()=>v).capture());
  }
  step({verb:'switch'});assert(!observe().contacts.some(c=>c.heard));
  step({verb:'switch'});step({verb:'go',id:steps[0].id});
  const back=observe();assert(move(steps[0],back).paired&&back.knownVisits===2);
  step({verb:'go',id:steps[0].id});assert(move(steps[0],observe()).paired);
  const e=steps[stop],gate=e.needs[0],test=m.events.find(ev=>ev.fact===gate&&ev.on==='check'&&ev.at===e.from);
  const start=seed=>{
    s=fresh(seed);
    for(const x of steps.slice(0,stop))step({verb:'go',id:x.id});
  };
  start(0);const prior=observe();assert(!move(e,prior));
  step({verb:'check',id:test.id});assert(observe().paused);
  step({verb:'cancel'});assert(!move(e,observe()));
  let pass=false,fail=false;
  for(let seed=0;seed<64&&!(pass&&fail);seed++){
    start(seed);step({verb:'check',id:test.id});step({verb:'confirm'});
    if(!s.known.hero.includes(gate)){
      if(!fail)assert(!move(e,observe()));fail=true;continue;
    }
    if(pass)continue;
    const now=observe(),go=move(e,now);assert(go&&!go.paired);
    assert.equal(r.recheck(now,go).index,go.index);
    step({verb:'go',id:e.id});const arrived=observe();assert(move(e,arrived).paired);
    deny(()=>r.recheck(now,go));
    step({verb:'switch'});
    for(const x of steps.slice(0,stop))step({verb:'go',id:x.id});
    assert(!s.sharedRoutes.includes(e.id)&&!s.known.ally.includes(gate));
    assert(!move(e,observe()));other++;
    step({verb:'switch'});step({verb:'go',id:e.id});step({verb:'group'});
    step({verb:'go',id:e.id});step({verb:'switch'});
    assert(s.sharedRoutes.includes(e.id)&&!s.known.ally.includes(gate));
    const ownReturn=move(e,observe());assert(ownReturn&&ownReturn.paired);
    step({verb:'go',id:e.id});assert(move(e,observe()).paired);
    pass=true;
  }
  assert(pass&&fail&&other===1);
  console.log('PASS',restores,'restores,',denied,'refusals. Contact, swap, return, pending, cancel, pass and miss verified.');
  console.log('HOLD solo discovery isolated and joint return recognized. No chart, movement, permission changes, speaker grant or writes.');
}
try{main()}catch(e){
  console.error(e.name,(e.stack||'').split('\n').filter(x=>x.startsWith('    at ')).slice(0,6).map(x=>x.match(/[^/ :]+\.(?:c?js):\d+/)?.[0]));
  process.exitCode=1;
}
