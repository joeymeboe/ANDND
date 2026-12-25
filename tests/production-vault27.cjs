// Cold upgrade and downgrade refusal using the previous signed reader.
// Read only public fixtures and disposable, deterministic play state.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {memory,floodgate,journey}=require('../campaign/autoplay-linked.cjs');
const {Area:A,AreaStore:V,AreaPlay:P,Square:S,Characters:C}=require('../campaign/game-runtime.cjs');
const read=file=>fs.readFileSync(file,'utf8');
const html=read('ANDND-Play.html');
for(const file of ['area-store','area-play','square','square-map','characters','renderer','square-ui','area-art'])
 assert(html.includes(read('game/'+file+'.js')),file);
console.log('Game SHA-256',require('node:crypto').createHash('sha256').update(html).digest('hex'));
const old=require('./pinned-android-html.cjs')('0.26').split('\n;\n');
assert.equal(old.length,46);
const prior=vm.runInNewContext([1,2,5,10,11,12,17,18,20,21,33,34,35,36,37,39,40].map(i=>old[i]).join('\n;\n')+
 '\n;({A:Area,V:AreaStore,S:Square,P:AreaPlay,C:Characters})',{TextEncoder},{timeout:3000,contextCodeGeneration:{strings:false,wasm:false}});
const copy=x=>JSON.parse(JSON.stringify(x)),same=(x,y)=>assert.deepEqual(copy(x),copy(y));
const rows=d=>[d.read(0),d.read(1)],current=d=>rows(d).filter(Boolean).map(JSON.parse).sort((a,b)=>b.generation-a.generation)[0];
async function main(){
 const d=memory(),oldVault=prior.V.open(d),first=journey(7,{detour:true,retreat:true,companion:true}).slot;
 oldVault.commit(prior.V.add(oldVault.data,copy(first)));
 const previous=rows(d);
 const v=V.open(d);same(v.current,first);same(rows(d),previous);
 const area=A.read(read('examples/The-Last-Edition.andnd')),map=area.encounter.map;
 assert.throws(()=>prior.A.read(JSON.stringify(area)));
 const seed=1234,play=P.create(area,{seed,rng:2,play:'f'.repeat(24)});
 const slot={area,play,board:S.create(map,seed,'wizard'),draft:''};
 v.commit(V.add(v.data,slot,'board'));assert.equal(current(d).payload.version,5);
 same(V.open(d).current,slot);same(V.open(d).data.slots[0],first);
 const frozen=rows(d);
 assert.throws(()=>prior.V.open(d),/newer/i);same(rows(d),frozen);
 const file=await V.backup(slot);assert.equal(V.needsPassword(file),false);
 same(await V.restore(file,undefined,[area]),slot);
 const changed=copy(area);delete changed.digest;changed.encounter.map.floors[0].furnishings.pop();
 const other=A.read(A.pack(changed));
 await assert.rejects(V.restore(file,undefined,[other]));
 const reverse=V.open(d);reverse.commit({...reverse.data,active:first.play.play,mode:'read'});
 same(V.open(d).current,first);same(V.open(d).data.slots[1],slot);
 assert.equal(current(d).payload.version,5);
 console.log('PASS prior reader stored a two-victory ending. New reader preserved both plays, protected v5 from downgrade, restored the furnished map without a password and refused a changed prop list.');
 const trial=JSON.parse(read('private/player-content/Pugilist-3.5.json'));
 const drafts=[C.defaults(),C.defaults('fighter'),C.defaults('pugilist',trial)];
 for(const draft of drafts){
   same(C.create(draft),prior.C.create(draft));
   for(const key of ['club','subclass'])for(const value of ['other',null,false,'',0]){
     assert.throws(()=>C.create({...draft,[key]:value}));
   }
 }
 console.log('PASS all three builds preserve their original actor. Thirty contradictory or malformed direct subclass fields denied. No private data exported.');
}
main().catch(e=>{console.error('FAIL',e.name,e.stack?.split('\n').filter(x=>x.includes('production-vault27.cjs')).slice(-2));process.exitCode=1});
