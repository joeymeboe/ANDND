'use strict';
// Synthetic offer emitter, real reader/view serializer. Never commit an action.
const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict'),path=require('node:path');
const campaign=n=>require(process.cwd()+'/campaign/'+n+'.cjs');
function mock(name,imports){
 const file=process.cwd()+'/campaign/'+name+'.cjs',mod={},req=require('node:module').createRequire(file);
 vm.compileFunction(fs.readFileSync(file,'utf8'),['module','require','__dirname'])(mod,k=>imports[k]??req(k),path.dirname(file));
 return mod.exports;
}
const rooms={...campaign('dm-house-rooms43'),localOptions(s,x,push){
 const actions=Object.entries(x.rules.actions);
 const find=fn=>{const pair=actions.find(([k,r])=>fn(r));a(pair);return pair[0]};
 const owned=find(r=>r.op==='inspect'&&r.needs.startsWith('owns:'));
 const room=find(r=>r.op==='inspect'&&!r.needs.startsWith('owns:'));
 const take=find(r=>r.op==='take');
 for(const [op,key,verb] of [
  ['give',x.rules.actions[take].grant,'give'],['interact',owned,'inspect'],
  ['illuminate','torch','use'],['illuminate','candle','use'],['illuminate','oil','use'],
  ['illuminate','magic','use'],['interact',take,'take'],['interact',room,'inspect'],
  ['lift',null,'use'],['gate',null,'inspect'],['inspire','hero','use'],['platform',null,'use']
 ])push(op,key,'Same text',verb);
}};
const dm=mock('dm-house43',{'./dm-house-rooms43.cjs':rooms}).open();
const base={play:'a'.repeat(32),width:390};
const K=campaign('game-runtime').Characters.house43.creator;
const draft=K.party(K.defaults('fighter'),K.defaults('wizard'));
const engine=campaign('offline/sync/engine').bind(dm,campaign('offline/pack/read').generation);
const cp=engine.entry(null,{...base,op:'new',seed:2,draft,operation:'0'.repeat(32)}).next;
const before=JSON.stringify(cp),{stamp,view}=engine.inspect(cp);
const store={read:()=>cp,close(){}},prefs={ensure:()=>cp.prefs,close(){}};
const session=mock('session-desktop40',{'./session-journal40.cjs':{open:()=>store},'./session-rule-preferences.cjs':{open:()=>prefs}}).open(null,dm);
const read=orbit=>session.handle({...base,op:'resume'},false,orbit,campaign('reply-limits').zeroTier);
const modern=read(2),legacy=read(true);
const candidates=view.actions.filter(x=>x.label==='Same text');
a.equal(candidates.length,12);
a.deepEqual(modern.inventoryActions,candidates.slice(0,5).map(x=>x.id));
a.deepEqual(legacy.actions,modern.actions);
a(!Object.hasOwn(legacy,'inventoryActions'));
a.equal(stamp,modern.stamp);a.equal(stamp,legacy.stamp);a.equal(JSON.stringify(cp),before);
a.deepEqual(Object.keys(view.actions[0]),['id','verb','label']);
session.close();
console.log('PASS 12 equal labels, transfer, held inspection, 3 held lights, 7 exclusions, legacy, unchanged actions, stamp, and saved state');
