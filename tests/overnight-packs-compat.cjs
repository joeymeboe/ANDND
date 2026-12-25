'use strict';
// All approvals and bytes are synthetic. Do not sign, browse or publish.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {Area:A,Characters:C}=require('../campaign/game-runtime.cjs');
const host=require('../campaign/content-packs/compat.cjs');
const shared=require('../game/content-packs/compat.js')(A);
const {make,build}=require('./overnight-packs-compat-fixture.cjs');
const read=name=>fs.readFileSync(require.resolve('../game/'+name+'.js'),'utf8');
const phoneArea=read('area').replace(/\/\* outside-client \*\/[\s\S]*?\/\* end-outside-client \*\//g,'');
const phone=vm.runInNewContext(phoneArea+'\n;'+read('content-packs/compat')+'\n;ContentPackCompat(Area)',{TextEncoder});
const raw=A.canonical,hash=A.hash;
const fixture=make(),{bundle,policy,ticket}=fixture;
const value=host.resolve(bundle,policy),index=raw(value.index),active=value.digest;
assert(host.isResolved(value));assert(!host.isResolved(structuredClone(value)));
assert(Object.isFrozen(value.definitions[fixture.ids.class].data.levels[0]));
assert.deepEqual(make(),fixture);
const other=make(2);
assert(Object.values(other.ids).every(id=>!Object.hasOwn(value.definitions,id)));
for(const text of [index,...Object.values(bundle.manifests),...Object.values(bundle.objects)])
  assert.equal(hash(text),crypto.createHash('sha256').update(text,'utf8').digest('hex'));
const verdicts={};
function refusal(name,code,fn){
  assert.throws(fn,e=>e?.code===code,name);
  assert.equal(value.digest,active);
  verdicts[name]=code;
}
function same(name,code,fn){
  for(const reader of [shared,phone])refusal(name,code,()=>fn(reader));
}
const mtext=bundle.manifests[bundle.roots[0]],m=JSON.parse(mtext);
for(const reader of [shared,phone]){
  assert.equal(raw(reader.verifyManifest(mtext,hash(mtext),policy)),mtext);
  const result=reader.verify(index,value.publicObjects,ticket);
  assert.equal(result.digest,active);
  assert.deepEqual(Object.keys(result.definitions).sort(),Object.values(fixture.ids).sort());
  assert.doesNotMatch(raw(result),/"(?:anchor|cells|entry|exit|classes|template|hit|dependencies|publisher)"/);
  assert.equal(raw(result.definitions[fixture.ids.map].data),raw({palette:value.definitions[fixture.ids.map].data.palette}));
}
const reapproved=(text,p=policy)=>({...p,approved:{...p.approved,[hash(text)]:m.publisher}});
same('unapproved','unapproved',r=>r.verifyManifest(mtext,hash(mtext),{...policy,approved:{}}));
same('withdrawn','unapproved',r=>r.verifyManifest(mtext,hash(mtext),{...policy,revoked:[hash(mtext)]}));
same('altered','digest',r=>r.verifyManifest(mtext+' ',hash(mtext),policy));
for(const [name,code,text] of [
  ['oversize','size',' '.repeat(shared.limits.manifest+1)],
  ['duplicate','json',mtext.replace('{','{"fo\\u0072mat":1,')],
  ['reserved','json',mtext.replace('{','{"__proto__":{},')],
  ['noncanonical','canonical',' '+mtext],
  ['too-new','version',raw({...m,format:2})],
  ['capability','capability',raw({...m,host:[...m.host,'unknown-v2']})],
  ['unknown-key','schema',raw({...m,url:'unused'})],
  ['executable','schema',raw({...m,files:[{...m.files[0],kind:'script'}]})],
  ['publisher','unapproved',raw({...m,publisher:'someone-else'})],
  ['campaign','campaign',raw({...m,campaigns:['other']})],
  ['declared-size','length',raw({...m,limits:{...m.limits,bytes:1}})]
])same(name,code,r=>r.verifyManifest(text,hash(text),reapproved(text)));
same('old-peer','capability',r=>r.verify(index,value.publicObjects,{...ticket,client:[]}));
same('index-withdrawn','unapproved',r=>r.verify(index,value.publicObjects,{...ticket,revoked:true}));
same('index-binding','binding',r=>r.verify(index,value.publicObjects,{...ticket,set:'f'.repeat(64)}));
same('index-forgery','digest',r=>r.verifyIndex(index+' ',ticket));
same('forged-entry','unapproved',r=>r.verifyObject('',value.index.entries[0]));
same('missing-object','objects',r=>r.verify(index,{},ticket));
same('withdrawn-midstage','unapproved',r=>{
  const t={...ticket},e=r.verifyIndex(index,t).entries[0];t.revoked=true;
  r.verifyObject(value.publicObjects[e.sha256],e);
});
same('public-private-field','schema',r=>{
  const metadata=structuredClone(value.index),e=metadata.entries.find(e=>e.kind==='map');
  const leaked=raw(value.definitions[e.id]);
  e.sha256=hash(leaked);e.bytes=A.size(leaked);
  const rebound=r.verifyIndex(raw(metadata),{...ticket,indexDigest:hash(raw(metadata))});
  r.verifyObject(leaked,rebound.entries.find(e=>e.kind==='map'));
});
const reversed=o=>Object.fromEntries(Object.entries(o).reverse());
const shuffled={...bundle,roots:bundle.roots.slice().reverse(),objects:reversed(bundle.objects),manifests:reversed(bundle.manifests)};
assert.deepEqual(host.resolve(shuffled,policy),value);
assert.deepEqual(host.resolve({...bundle,roots:bundle.roots.slice(-1)},policy),value);
refusal('cycle','cycle',()=>host.orderFor(['a'],k=>k==='a'?['b']:['a']));
const missing=structuredClone(bundle);
delete missing.manifests[missing.roots.shift()];
refusal('dependency','missing',()=>host.resolve(missing,policy));
refusal('permission','permission',()=>host.resolve(bundle,{...policy,allowed:[]}));
refusal('host','capability',()=>host.resolve(bundle,{...policy,host:[]}));
refusal('changed-policy','campaign',()=>host.resolve(bundle,{...policy,campaign:'other'}));
refusal('no-pins','revision',()=>host.resolve(bundle,{...policy,pins:null}));
const executable=structuredClone(bundle);
let called=false;
Object.defineProperty(executable.objects,m.files[0].sha256,{get(){called=true}});
refusal('accessor','schema',()=>host.resolve(executable,policy));assert(!called);
function rewrite(kind,mutate,collision=false){
  const {bundle:b,policy:p}=build();
  const initial=b.roots.find(key=>JSON.parse(b.manifests[key]).files[0].kind===kind);
  const row=JSON.parse(b.manifests[initial]),f=row.files[0],d=JSON.parse(b.objects[f.sha256]);
  mutate(d);
  const text=raw(d);
  delete b.objects[f.sha256];
  f.sha256=hash(text);row.limits.bytes=f.bytes=A.size(text);
  b.objects[f.sha256]=text;
  const docs=Object.fromEntries(Object.entries(b.manifests).map(([key,text])=>[key,JSON.parse(text)]));
  docs[initial]=row;
  const next=new Map();
  for(const old of b.roots){
    const doc=docs[old];
    doc.dependencies=doc.dependencies.map(x=>next.get(x)).sort();
    const rawDoc=raw(doc),key=hash(rawDoc);
    next.set(old,key);delete b.manifests[old];b.manifests[key]=rawDoc;p.approved[key]=doc.publisher;
  }
  b.roots=b.roots.map(x=>next.get(x));
  if(collision){
    const duplicate=raw({...row,id:'collision'}),key=hash(duplicate);
    b.manifests[key]=duplicate;b.roots.push(key);p.approved[key]=row.publisher;
  }
  return [b,p];
}
for(const [name,code,kind,mutate] of [
  ['program','schema','spell',d=>d.data.script='return 1'],
  ['path','schema','map',d=>d.data.path='../secret'],
  ['bad-template','template','spell',d=>d.data.template='import'],
  ['grant','grant','spell',d=>d.data.classes=['fighter']],
  ['level','level','class',d=>d.levels[1]=3],
  ['progression','schema','class',d=>d.data.levels[1].hp=999],
  ['renamed-class','schema','class',d=>d.data.base='fighter'],
  ['unmapped-feature','template','class',d=>d.data.feature.template='custom'],
  ['landing','geometry','map',d=>d.data.entry=[8,0]],
  ['disconnected','geometry','map',d=>d.data.cells.pop()],
  ['isolated','geometry','map',d=>d.data.cells.push([9,9])],
  ['duplicate-skill','schema','background',d=>d.data.skills=['Arcana','Arcana']],
  ['html','schema','background',d=>d.name='<script>'],
  ['collision','collision','spell',()=>{}]
])refusal(name,code,()=>host.resolve(...rewrite(kind,mutate,name==='collision')));
const [changed,approved]=rewrite('spell',d=>d.data.range=30);
refusal('revision','revision',()=>host.resolve(changed,{...approved,pins:value.pins}));
const later=build(1,{revision:2});
assert.notEqual(host.resolve(later.bundle,{...later.policy,pins:value.pins}).digest,active);
const stages=[1,2,3,4].map(stage=>{const f=build(1,{stage});return host.resolve(f.bundle,f.policy).digest});
assert.equal(new Set(stages).size,4);
const schemaDigest=hash(raw({format:1,shared:hash(read('content-packs/compat')),
  host:hash(fs.readFileSync(require.resolve('../campaign/content-packs/compat.cjs'),'utf8'))}));
const backgrounds=value.definitions[fixture.ids.background].data.skills;
assert(backgrounds.every(k=>Object.hasOwn(C.skillAbilities,k)));
const player=vm.runInNewContext(read('player-content')+'\n;PlayerContent',{Area:A,Characters:C});
const lantern=player.read(fs.readFileSync(require.resolve('../examples/lantern-player.json'),'utf8'));
const bg=player.get(lantern,'background');
player.validate({...lantern,options:[{...bg,skills:backgrounds}]});
console.log(JSON.stringify({format:1,schemaDigest,capabilities:shared.capabilities,limits:shared.limits,
  stages,indexBytes:A.size(index),publicBytes:Object.values(value.publicObjects).reduce((n,v)=>n+A.size(v),0),
  verdicts,approved:active,indexDigest:ticket.indexDigest,
  unchanged:active===value.digest&&host.isResolved(value),seedChangesAllIDs:true},null,2));
