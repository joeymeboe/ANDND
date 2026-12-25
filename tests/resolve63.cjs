'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {spawnSync} = require('node:child_process');
const cli = require.resolve('../campaign/forge63/resolve.cjs');
const {packets,resolve,validate} = require(cli);
const wrap = (job,claims) => ({id:job.id,revision:job.payload.revision,claims});
const claim = (child,kind,value) => ({child:child.id,kind,value,citations:child.ranges});
const answer = (job,kind,value) => wrap(job,[claim(job.payload.children[0],kind,value)]);
const find = (jobs,reason) => jobs.find(j => j.payload.children[0].reason === reason);
const source = 'A1. Pier\nTwo wolves watch\nthe door.\nIf the bell rings, they attack.\n1. Red\n2. Green\n3. Blue';
const jobs = packets(source);
const list = find(jobs,'Identify numbered row');
const rows = ['Red','Green','Blue'].map((outcome,i) => ({lo:i+1,hi:i+1,outcome}));
const grouped = wrap(list,list.payload.children.map((c,i) => claim(c,'outcome',rows[i])));
const fight = find(jobs,'Review encounter or effect');
const encounter = answer(fight,'encounter',{name:'wolves',count:2});
const condition = answer(find(jobs,'Bind conditional outcome'),'condition',{trigger:'If the bell rings',effect:'they attack.'});
const all = [grouped,encounter,condition];
const result = resolve(source,all);
assert.deepEqual(result.holds,[]);
assert.deepEqual(result.claims.map(c=>c.lines),[[5],[6],[7],[2,3],[4]]);
assert.equal(result.claims.length,5);
assert.ok(!result.loadable && result.claims.every(c => !c.executable));
assert.equal(result.automatic[0].kind,'area');
assert.deepEqual(resolve(source,JSON.parse(JSON.stringify(all))).claims,result.claims);
const reduced = resolve(source,[wrap(list,grouped.claims.slice(1)),encounter,condition]);
assert.deepEqual(reduced.holds.map(h=>h.lines),[[5]]);
const invalid = structuredClone(encounter);
invalid.claims[0].citations[0].ref = list.payload.children[0].refs[0];
assert.equal(validate(invalid,fight),false);
assert.equal(validate({...encounter,approve:true},fight),false);
assert.equal(validate(answer(fight,'encounter',{name:'wolves',count:'2'}),fight),false);
assert.equal(validate(answer(fight,'action',{id:'x',effects:[{grant:true}],prerequisites:[]}),fight),false);
const wrong = answer(fight,'encounter',{name:'wolves',count:3});
for(const a of [invalid,wrong,answer(fight,'unsupported',{text:'No known profile'}),
  answer(fight,'requirement',{text:'Two wolves watch the door.'}),
  wrap(fight,[...encounter.claims,...wrong.claims])]) {
  const r = resolve(source,[a,grouped,condition]);
  assert.equal(r.holds.length,1);
  assert.equal(r.claims.length,4);
}
const explicit = 'Room pier: Pier\nTwo chairs.\nDoor to loft.\nRoom loft: Loft\nSearch buoy DC 1 WIS reveals cache.\nRoll 1d2\n1. Red\n2. Green';
const options = {lines:[1,2,3,4,5],ranges:[[6,8]]};
const requests = packets(explicit,options).filter(j=>j.payload.children[0].reason==='Source claim');
const [c1,c2,c3,c4,c5] = requests[0].payload.children;
const declarations = wrap(requests[0],[
  claim(c1,'area',{key:'pier',title:'Pier'}),
  claim(c2,'entity',{name:'chair',count:2}),
  claim(c3,'connection',{from:'pier',to:'loft'}),
  claim(c4,'requirement',{text:'Room loft: Loft'}),
  claim(c5,'action',{id:'buoy',prerequisites:['Search buoy DC 1 WIS'],effects:['reveals cache.']})]);
const table = answer(requests[1],'table',{faces:[1,2],rows:rows.slice(0,2)});
const checked = resolve(explicit,[declarations,table],options);
assert.equal(checked.claims.length,6,JSON.stringify(checked.holds));
assert.deepEqual(checked.claims.at(-1).lines,[6,7,8]);
assert.equal(checked.upstream[0].id,'geometry');
assert.equal(checked.holds.length,0);
const bad = structuredClone(table);
bad.claims[0].value.faces = [1,1];
assert.equal(resolve(explicit,[declarations,bad],options).claims.length,5);
assert.throws(()=>packets(explicit,{ranges:[[2,19]]}));
const native = {pages:[1,2].map(page => ({doc:'paper',page,lines:['Player: Rain.']}))};
const [a,b] = packets(native,{all:true}).filter(j => j.payload.children[0].reason === 'Source claim');
assert.notEqual(a.payload.children[0].refs[0],b.payload.children[0].refs[0]);
const both = [a,b].map(j=>answer(j,'requirement',{text:'Player: Rain.'}));
assert.deepEqual(resolve(native,both,{all:true}).claims.map(c => c.pages[0].page),[1,2]);
native.pages[1].lines[0] = 'Player: Snow.';
assert.equal(resolve(native,both,{all:true}).claims.length,1);
const secret = 'Room den: Den\nGM: Two chairs.';
const hidden = packets(secret,{lines:[2]});
const blocked = resolve(secret,hidden.map(j=>answer(j,'entity',{name:'chair',count:2})),{lines:[2]});
assert.equal(blocked.claims.length,0);
assert.ok(blocked.issues.some(i=>i.role==='protected'));
const check = spawnSync('python3',['-B','-c','import json,sys; from campaign.exceptions71.intake import group; assert list(group(json.loads(sys.argv[1])))',JSON.stringify([...blocked.issues,...reduced.issues])],
  {encoding:'utf8',timeout:10000});
assert.equal(check.status,0,check.stderr);
const dir = fs.mkdtempSync('private/resolve63-');
try {
  function run(mode,out,expected,...files) {
    const p = spawnSync(process.execPath,[cli,mode,path.join(dir,'source.txt'),path.join(dir,out),...files.map(f=>path.join(dir,f))],{encoding:'utf8',timeout:30000});
    assert.equal(p.status,expected,p.stderr);
    return JSON.parse(fs.readFileSync(path.join(dir,out)));
  }
  const input = path.join(dir,'source.txt');
  fs.writeFileSync(input,source);
  fs.writeFileSync(path.join(dir,'answers.json'),JSON.stringify(all));
  assert.deepEqual(run('packets','jobs.json',0),jobs);
  assert.deepEqual(run('resolve','first.json',0,'answers.json').claims,result.claims);
  fs.writeFileSync(input,source.replace('Two','Four'));
  const stale = run('resolve','edited.json',2,'answers.json');
  assert.ok(stale.holds.length && !stale.claims.some(c=>c.kind==='encounter'));
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
console.log('resolve63 passed: grouped rows, wraps, 10 kinds, native scopes, #71, CLI replay and refusal');
