'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {compile,survey}=require('../campaign/forge63/compile.cjs');
const {sha,verify}=require('../campaign/compiler64/verify.cjs');
const {create}=require('../game/pack-adventure66.js');
const example=require('../campaign/forge63/compile/example.json');
const source=(id,text)=>({id,text,sha256:sha(text)});
function good(spec){
  const result=compile(spec);
  assert.deepEqual(result.holds,[]);
  return verify(result.pack);
}
let refusals=0;
function bad(spec,mutate,reason){
  const copy=structuredClone(spec);
  mutate(copy);
  const result=compile(copy);
  assert.equal(result.pack,null);
  assert.match(result.holds[0].reason,reason);
  refusals++;
}
const p=good(example);
assert.deepEqual(p,compile(example).pack);
assert(!JSON.stringify(p).includes(example.sources[0].text.split('\n')[0]));
const reader=create(p);
let s=reader.start();
assert.throws(()=>reader.act(s,'enter'),/Unavailable/);
assert.throws(()=>reader.act(s,'token'),/Unavailable/);
for(const cmd of ['ask','token','enter','return','enter','guard'])s=reader.act(s,cmd);
assert.equal(s.mode,'combat');
assert.deepEqual(reader.view(s).inventory,['Copper token']);
assert.equal(s.world.knowledge.guide.offered,true);
const attack=reader.view(s).actions.find(a=>/^(attack|missile):/.test(a.id));
s=reader.act(s,attack.id);
s=reader.act(s,'ring');
s=reader.restore(reader.save(s));
assert.equal(s.world.facts.earned,true);
assert(reader.view(reader.act(s,'goal')).complete);

bad(example,s=>s.actions[0].kind='cast',/unsupported/);
bad(example,s=>s.actions[3].effects=[{grant:'gold'}],/consequence/);
bad(example,s=>s.links[0].to[1]=42,/arrival/);
bad(example,s=>s.links[0].requires=['guard'],/unreachable/);
bad(example,s=>s.links[0].reverse=undefined,/record/);
bad(example,s=>s.sources[0].text+='!',/pin/);
bad(example,s=>s.requirements[0].records=['ghost'],/missing required/);
bad(example,s=>s.requirements.pop(),/unmapped/);
bad(example,s=>s.rooms[0].source='raw:8',/citation/);
bad(example,s=>s.rooms[0].grid.push('###.'),/disconnected/);
bad(example,s=>s.rooms[0].text=s.sources[0].text.split('\n')[1],/copied/);
bad(example,s=>{s.exclude=['sunless'];s.actors.guide.note='Sunless';},/excluded/);
bad(example,s=>s.rooms[0].privateNotes='secret',/unsupported/);
bad(example,s=>s.actions[2].id='ask',/duplicate/);
bad(example,s=>s.links[0].from=['pier',3,1],/blocked/);

const plan={version:1,feet:5,entry:['road',0,0],floors:[{id:'road',layer:1,height:0,rows:['....']}],
  doors:[{id:'door',a:['road',0,1],b:['road',0,2]}],actions:[{id:'pier',verb:'inspect',at:['road',0,1]}]};
const measured=source('chart',JSON.stringify(plan));
const map=survey('chart',measured.text);
assert.equal(map.rooms.length,2);
assert.equal(map.links.length,2);
const harbor={version:1,id:'harbor',title:'Last crossing',start:map.entry[0],
  sources:[measured,source('raw','Pass the gate, then descend to the river and escape.')],
  surveys:[{id:'chart',bindings:{pier:'look'}}],
  rooms:[...map.rooms.map(r=>({...r,source:'raw:1',name:'Quay',text:'A gate stands ahead.'})),
    {id:'bank',source:'raw:1',grid:['..'],spawn:[0,0],name:'River',text:'A boat waits.'}],
  links:[...map.links.map(l=>({...l,name:'Gate',source:'raw:1'})),{id:'down',name:'Drop',from:map.locate(['road',0,3]),
    to:['bank',0,0],reverse:false,source:'raw:1'}],
  actions:[{kind:'inspect',id:'look',name:'Quay',text:'Water laps at the gate.',at:map.actions[0].at,source:'raw:1'},
    {kind:'goal',id:'goal',name:'Make your escape',at:['bank',1,0],source:'raw:1'}],
  requirements:[{id:'escape',source:'raw:1',records:[...map.links.map(l=>l.id),'look','down','goal']}]};
const r=create(good(harbor));
let h=r.start();
for(const id of [map.links.find(l=>l.from[0]===h.areaId).id,'down'])h=r.act(h,id);
assert(!r.view(h).actions.some(a=>a.kind==='link'));
assert(r.view(r.act(h,'goal')).complete);
bad(harbor,s=>s.actions[0].at[1]=0,/displaced/);
bad(harbor,s=>s.surveys[0].bindings={},/displaced/);
bad(harbor,s=>s.rooms[0].grid=['....'],/modified/);
bad(harbor,s=>s.links[0].to[1]=0,/crossing/);
bad(harbor,s=>s.links[2].to=s.links[0].from,/unmeasured/);

if(process.argv.includes('--surveys')){
  for(const [id,count] of [['village',711],['church',172],['camp',100]]){
    const text=fs.readFileSync('private/mapmaking/autonomous63/campaign3/'+id+'/survey.json','utf8');
    const m=survey(id,text);
    assert.equal(m.rooms.reduce((n,a)=>n+a.grid.join('').split('.').length-1,0),count);
    for(const f of JSON.parse(text).floors)f.rows.forEach((row,y)=>[...row].forEach((cell,x)=>{
      if(cell==='#')return;
      const [area,u,v]=m.locate([f.id,y,x]);
      assert.equal(m.rooms.find(a=>a.id===area).grid[y][x],'.');
      assert.deepEqual([u,v],[x,y]);
    }));
    assert.equal(m.links.length,id==='church'?10:0);
    console.log(id,count,'cells',m.actions.length,'markers',m.links.length,'directed crossings');
  }
}
console.log('build63: two playable journeys, '+refusals+' refusals');
