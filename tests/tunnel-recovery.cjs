'use strict';
// Disposable start fixture in both readers. No player file or shipped source is modified.
const base=process.cwd()+'/campaign/',E=require(base+'dm-house-events43.cjs'),G=require(base+'room-geometry43.cjs'),old=E.start;
E.start=(x,input)=>setup(old(x,input),x,G);
function setup(s,x,G){
const p=G.proximity().records.pit.trigger,id=x.rules.locations.trap;

for(const a of Object.values(s.members)){a.place=id;a.position=[p[0],p[1],p[2]+1];a.seen.push(id);a.light={kind:'torch',until:100};a.cells.push(p,a.position)}
s.grouped=s.following=true;
return s};

const assert=require('node:assert/strict');
const K=require(process.cwd()+'/campaign/game-runtime.cjs').Characters.house43.creator;
const create=()=>require(process.cwd()+'/campaign/offline/sync/engine.cjs').bind(require(process.cwd()+'/campaign/dm-house43.cjs').open(),'1'.repeat(64));
const engine=create(),play='a'.repeat(32),width=390;
let i=0;
const run=(cp,input)=>engine.entry(cp,{play,width,operation:(++i).toString(16).padStart(32,'0'),...input}).next;
let cp=run(null,{op:'new',draft:K.party(K.adjust({...K.defaults('mystic'),origin:'Half-Orc'}),{...K.defaults('pugilist'),name:'Vale'}),seed:1});
const pack=require(base+'offline/pack/index.cjs'),{bytes,manifest}=pack.compile();
const source=require(base+'offline/runtime/bundle.cjs').build(),start='const s=E.start(x,input);';
assert(source.includes(start));
require('node:vm').runInThisContext(source.replace(start,start+'('+setup.toString()+')(s,x,G);'));
const phone=HouseRuntime.install(bytes,manifest);
const synced=require(base+'offline/sync/engine.cjs').bind(phone.dm,pack.generation);
function render(cp){
const ready=synced.wrap(cp.play,{revision:cp.revision,snapshot:cp.snapshot},cp.prefs);
return phone.resume(ready,390,{graphics:true,orbit:2,routine:true})}
for(const verb of ['step','stand','climb','go']){
const v=render(cp);if(verb==='stand'||verb==='climb')assert(v.frame?.floor);
const c=v.actions.find(a=>a.verb===verb);assert(c);
if(verb==='go')break;
const submit=(a,routine=1)=>run(cp,{op:'choose',choice:a.id,stamp:engine.inspect(cp).stamp,routine});
if(verb==='stand')assert(render(submit(c,0)).pending);
cp=submit(c);
}
assert(!create().inspect(structuredClone(cp)).state.play.members.hero.fallen);

console.log('PASS tunnel recovery, pending decision and cold replay');
