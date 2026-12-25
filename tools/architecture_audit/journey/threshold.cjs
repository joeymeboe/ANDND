'use strict';
// Synthetic topology and normal catalog fixtures. No House journals or GM material.
const fs=require('node:fs'),eq=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../../..'),read=n=>require(path.join(root,n));
const T=read('campaign/dm-house-crossings43.cjs'),{departure}=read('campaign/offline/departure75.cjs');
const pack=read('campaign/catalog66/index.cjs').catalog().find(c=>c.id==='pool-road-preview').pack;
const game=read('game/pack-adventure66.js').create(pack);
const at=[0,0,0],buddy=[0,0,1],floor='f',frame='floor';
const places={portico:{source:'p',floor,frame,status:'measured',cells:[at,buddy].map((at,i)=>({at,neighbors:[i?[0,0,0]:[0,0,1]]}))},
 exterior:{source:'e',floor,frame,status:'named',cells:[]}};
const endpoints={};
for(const [name,origin,destination,start,landing,reverse] of [['out','portico','exterior',at,null,'back'],['back','exterior','portico',null,at,'out']])
 endpoints[name]={origin,destination,route:'r',reverse,status:'named',source:'g',mode:'door',at:start,landing,permissions:[],alternatives:landing?[buddy]:[]};
const geo={unified:1,places,endpoints,floors:{f:{layer:0,anchor:[0,0,0],fit:{extent:[2,2]}}}};
const x={inventory:{places:Object.fromEntries(Object.entries(places).map(([k,v])=>[k,{...v,place:v.source,traversable:true}])),endpoints,routes:{r:{mode:'door'}},entry:'exterior'},
 rules:{gates:{r:{source:'g',mode:'free'}}}};
const world=T.bind(x,geo);
const member=p=>({place:'portico',position:p,status:'alive',visited:[],seen:[],cells:[],known:[],steps:0,discoveries:[]});
const s={actor:'hero',members:{hero:member(at),ally:member(buddy)},grouped:true,following:true,doors:{},crossings:0};
const before=JSON.stringify(s);
eq(world.plan(s,'out'));eq.equal(JSON.stringify(s),before);
for(const field of ['pending','fight','withdrawn','ending'])eq.equal(world.plan({...s,[field]:true},'out'),null);
x.rules.gates.r.mode='lock';eq.equal(world.plan(s,'out'),null);x.rules.gates.r.mode='free';
const out=world.advance(s,{token:'out'},()=>true);
eq.deepEqual(out.seats,[null,null]);eq.equal(s.crossings,1);
eq.equal(departure({}, {inspect:()=>({state:{play:s},view:{},stamp:'test'})},{},'test'),null);
const returned=world.advance(s,{token:'back'},()=>true);
eq.deepEqual(returned.seats,[at,buddy]);eq.equal(s.crossings,2);eq(!s.ending);
const {Characters:C}=read('campaign/game-runtime.cjs'),K=C.house43.creator;
const fixture=fs.readFileSync(path.join(root,'tests/world75-party.cjs'),'utf8');
const body=fixture.slice(fixture.indexOf('function synthetic('),fixture.indexOf('function arrival('));
const make=require('node:vm').runInNewContext(body+'\nsynthetic',{C,K,clone:structuredClone});
const h=make('fighter','wizard');
const unresolved=structuredClone(h);unresolved.resolution=null;unresolved.ending=null;
eq.throws(()=>game.fromHouse(unresolved));
const yes=game.fromHouse(h),back=game.restore(JSON.stringify(game.save(yes)));
eq.deepEqual(back,yes);
const e7=game.view(back).actions.find(a=>a.id==='e7');
eq(e7&&e7.kind!=='link');
const after=game.act(back,'e7');
eq.equal(after.areaId,pack.start);
const solo=structuredClone(h);solo.actor='ally';solo.members.hero.status='lost';solo.ending='One survivor';
eq.equal(game.fromHouse(solo).actors.length,1);
const result={localNamedStep:{seats:out.seats,reverse:returned.seats,commits:s.crossings,ending:false,locks:true,previewUnchanged:true},
 village:{beforeEnding:false,completed:true,afterReload:true,solo:true,houseMarker:e7.kind,afterHouseMarker:after.areaId,reverseHouseLink:pack.links.some(l=>l.to==='death-house')},
 limitations:'Synthetic two-end fixture for House crossings and the public catalog. The local return does not cross to Village. No real play state or prior QA journal.'};
fs.writeFileSync(path.join(root,'private/architecture-audit/3.3/threshold.json'),JSON.stringify(result,null,2),{mode:0o600});console.log(result);
