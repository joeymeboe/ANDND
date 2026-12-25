// Scoped integration cases. All input is disposable and outside the campaign.
'use strict';
const assert=require('node:assert/strict');
const {project,attach}=require('../campaign/magic-session.cjs');
const {valid}=require('../game/magic-draw.js');
const {Characters:C,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const stamp='c'.repeat(64),view={actor:'hero',stamp};
const play={actor:'hero',revision:2};
const offer=(op,key,actor='hero')=>({actor,pending:{op,key},revision:1});
const receipt=(cause,extra={})=>({line:'Public',cause,audience:['hero'],target:'hero',...extra});
const healing=offer('ability',{id:'lay-on-hands',target:'hero',amount:1});
const row=receipt('personal.lay-on-hands');
const first=project(view,play,healing,[row]);
assert(valid(first,stamp)&&first.events[0].kind==='heal');
assert.deepEqual(first,project(view,play,healing,[receipt('turn',{audience:['ally']}),row]));
assert.equal(project(view,play,healing,[{...row,audience:['ally']}]),null);
assert.equal(project(view,play,null,[row]),null);
assert.equal(project(view,play,offer('ability',{id:'second-wind'}),[receipt('personal.second-wind')]),null);
assert(!valid(first,'0'.repeat(64)));
assert(!valid({...first,events:first.events.concat(first.events)},stamp));
for(const bad of [{count:13},{kind:'script'},{target:'ally'},{segments:[]},{from:'unknown'}])
  assert(!valid({...first,events:[{...first.events[0],...bad}]},stamp));
const huge={...view,text:'x'.repeat(191840)};
attach(huge,{play},healing,{head:()=>stamp,resolve:()=>[row]});
assert(!huge.magic);assert.equal(huge.text.length,191840);
const local=(action,line)=>project(view,play,offer('battle',{action}),
  [receipt('turn'),receipt('attack',{data:{amount:0},line})]).events[0];
assert.equal(local('fire-bolt','The attack misses.').phase,'miss');
assert.equal(local('fire-bolt','Zero HP lost.').phase,'hit');
assert.equal(local('missile','Impact.').count,3);
const board=(aim,extras={},result={})=>project(view,{...play,fight:{board:result}},
  {...offer('board',{kind:'act',aim}),fight:{board:{units:{hero:{},...extras}}}},[receipt('turn')]);
assert.equal(board({action:'magic-missile',slot:2,targets:['guardian']}).events[0].count,4);
assert.equal(board({action:'scorching-ray',slot:2,targets:['guardian']}).events[0].count,3);
assert.equal(board({action:'chromatic-orb',element:'cold',target:'guardian'}).events[0].material,'ice');
assert.equal(board({action:'radiance-of-the-dawn'}).events[0].kind,'burst');
assert.equal(board({action:'breath-weapon',cell:{}},{hero:{profile:{breath:{shape:'cone',damage:'fire'}}}}).events[0].kind,'spray');
function react(previous,pending){
  const before=offer('board',{kind:'react',accept:true});
  before.fight={board:{pending:{actorId:'hero',...previous}}};
  return project(view,{...play,fight:{board:{pending}}},before,[receipt('turn')]);
}
const maximize={kind:'destructive-wrath',type:'lightning'};
assert.equal(react({kind:'wrath-type'},maximize),null);
assert.equal(react(maximize,null).events[0].material,'lightning');
// A real board cast must settle to identical state and dice with observation.
const doc={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const K=C.creator2,d=K.defaults('wizard');
d.picks['class-cantrips']=['fire-bolt','ray-of-frost','light'];
const scene=require('./class-board54.cjs').actors(doc,1356,'wizard',K.party(K.adjust(d),{...K.defaults('fighter'),name:'Echo'}));
const map=S.map(doc).adapter(scene),saw=[];
const plain=createTactics(map),decorated=createTactics(map,(...visible)=>saw.push(visible));
const b=plain.create(scene,scene.floor);
const cast={kind:'act',aim:{action:'fire-bolt',target:'guardian',slot:0}};
const settled=plain.step(b,'hero',cast);
assert.deepEqual(decorated.step(b,'hero',cast),settled);
assert.equal(saw.filter(r=>r[0]==='hero'&&r[3]==='fire-bolt').length,1);
console.log('PASS observer isolation, invalid and oversized cues, zero damage, missiles, abilities and identical tactical results.');
