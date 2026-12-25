'use strict';
// No project code is imported. Verify only the static preconditions of old invocations.
// A missing implementation never settles a portable design requirement.
const fs=require('node:fs'),A=require('node:assert/strict'),path=require('node:path');
const root='private/architecture-audit/5.4/inventory/';
const read=f=>{A.equal(path.resolve(f),fs.realpathSync(f));return fs.readFileSync(f,'utf8')};
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const get=n=>JSON.parse(read(root+n+'.json'));
const map=get('consumer-map'),facts=get('consumer-evidence'),summary=get('consumer-summary');
A(!summary.workerDrift&&summary.total===596);A.equal(facts.desktopPin,hash(read(root+'candidate.json')));
const host=read('campaign/game-runtime.cjs'),members=read('game/house-members.js'),client=read('game/build.cjs'),helper=read('tests/area-lib.cjs');
A(host.includes('const Square=Object.freeze({map:SquareMap.compile,connected:SquareMap.connected})'));
A(!/\b(?:AreaStore|DMTactics|AreaDM)\b/.test(host));
A(members.includes('const AreaPlay=Object.freeze('));
A.deepEqual([...members.matchAll(/^  (\w+)\(/gm)].map(m=>m[1]),['canBuild','character']);
A(helper.includes("['AreaPlay','AreaStore','AreaDM','DMTactics']")&&helper.includes("get(){throw Error('Retired fixture dependency: "));
A(client.includes("if(arguments.length)throw Error("));
const absent=['game/area-store.js','game/area-play.js','game/dm-tactics.js','game/bell-quest.js','game/square.js','game/pack-adventure66.js','game/explore.js'];
for(const id of absent)A(!facts.client.includes(id)&&!facts.worker.includes(id)&&!Object.hasOwn(get('candidate').inventory,id),id);
const groups={},unresolved=[],subjects={},proofs={};
const add=(id,kind,owner,line,reason)=>{
 const p=owner+':'+line+':'+kind;
 proofs[p]??={owner,line,reason,sha256:facts.sources[owner]};
 (groups[kind]??={})[id]=p;
};
for(const [id,r]of Object.entries(map)){
 if(!r.pending)continue;
 const src=read(id);A.equal(r.source,hash(src));
 const lines=src.split('\n'),find=re=>lines.findIndex(s=>re.test(s))+1;
 const gate=find(/Retired client cannot establish.*(?:exit 1|Review the shared game fixture)/);
 if(gate)add(id,id==='tests/independent.sh'?'conditional-launcher':'refused-page',id,gate,'Retired browser leg explicitly exits before the historical client. Preserve independent assertions separately.');
 const rejected=find(/serve=.*throw Error\('Injected desktop client retired/);
 if(rejected&&find(/await serve\(/))add(id,'refused-server',id,rejected,'Local injected server factory throws before a client can connect.');
 const imports=find(/(?:AreaPlay|AreaStore|DMTactics|AreaDM).*require\(['"].*area-lib\.cjs/);
 if(imports&&!/\.\.\./.test(lines[imports-1]))add(id,'retired-getter',id,imports,'The selected area-lib property has a throwing getter. Compiler-only Area and Square remain distinct.');
 for(const [owner,a] of [[id,facts.facts[id]],...facts.facts[id].links.map(k=>[k,facts.facts[k]])]){
  if(!a)continue;
  for(const item of a.removed){
   const [call,line]=item.split('@'),[obj,member]=call.split('.');
   if(!line)continue;
   const bad=['AreaStore','DMTactics','AreaDM'].includes(obj)||obj==='Square'&&member&&!['map','connected'].includes(member)||obj==='AreaPlay'&&member&&!['canBuild','character'].includes(member);
   if(bad)add(id,'removed-member-'+obj,owner,+line,'Historical runtime member '+call+' absent. Only this call is unsupported. An optional or guarded branch is not proof that the whole test is dead.');
   if(call==='assemble(options)')add(id,'obsolete-build-option',owner,+line,'Current client assembler accepts no arguments. Preserve any applicable expectations in the shared client.');
  }
 }
 const names=Object.keys(groups).filter(g=>groups[g][id]);
 const guard=r.evidence.impact||r.evidence.selector||r.evidence.operation||r.scope||r.evidence.branch;
 const category=names.some(x=>['refused-page','refused-server'].includes(x))?'launcher-only':
   r.kind==='release'?'release-gate':guard?'preserve-active-or-ambiguous':
   names.length?'no-current-implementation-for-cited-precondition':'unresolved';
 (subjects[category]??=[]).push(id);
 if(category==='unresolved')unresolved.push(id);
}
const data={scope:'Preconditions only. No gameplay test execution, proof approval or release authority. Never drop independent recovery, privacy, interaction, data or rules obligations.',inputs:Object.fromEntries(['campaign/game-runtime.cjs','game/house-members.js','game/build.cjs','tests/area-lib.cjs',root+'consumer-map.json',root+'consumer-evidence.json'].map(f=>[f,hash(read(f))])),absent,groups,subjects,proofs};
fs.writeFileSync(root+'preconditions.json',JSON.stringify(data,null,1)+'\n');
for(const [k,v]of Object.entries({groups,subjects}))console.log(k,Object.fromEntries(Object.entries(v).map(([id,rows])=>[id,Object.keys(rows).length])));
