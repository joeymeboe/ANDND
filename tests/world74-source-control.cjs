'use strict';
// Independent lighthouse keeper's station. Only a signed frontage, stock role
// and narration. No room dimensions, object list or custom render code.
const assert=require('node:assert/strict');
const {pin,verify,sha}=require('../campaign/compiler64/verify.cjs');
const {survey}=require('../campaign/forge63/compile/survey.cjs');
const {compile,plan,verifyFronts}=require('../campaign/interiors74/index.cjs');
const {environment}=require('../campaign/world72/index.cjs');
const source='quay:1';
const rows=Array(6).fill('#######').concat('.......','.......');
const text=JSON.stringify({version:1,feet:5,entry:['jetty',7,0],floors:[{id:'jetty',layer:1,height:0,rows}],
  actions:[{id:'lamp',verb:'inspect',at:['jetty',6,3]}]});
const m=survey('quay',text),fittings=[];
for(let y=0;y<6;y++)for(let x=0;x<7;x++)fittings.push({map:'quay',floor:'jetty',x,y,blocks:true,label:'House'});
const furniture=JSON.stringify(fittings);
const row={source,area:m.entry[0],cost:1,requires:[]};
const base={version:2,id:'foaming-reef',title:'Foaming Reef',start:m.entry[0],
 areas:m.rooms.map(({grid,spawn,id})=>({grid,spawn,id,name:'Wharf',source,text:'The tide is out.'})),
 events:[{...row,id:'lamp',at:[3,6],name:'Check the lantern',text:'The wick is out.'}],
 links:[],items:[],npcs:[],encounters:[],objective:{...row,id:'goal',name:'Sail',at:[6,7],requires:['lamp']},
 sources:[{id:'quay',sha256:sha(text)},{id:'furniture',sha256:sha(furniture)}],
 rules:{facts:{},events:{}},gameplay:{version:1,actions:[{id:'lamp',actor:'active',repeat:'once',effects:[]}]}};
base.revision=pin(base);verify(base);
const world={version:1,revision:base.revision,surveys:[{id:'quay',text,bindings:{lamp:'lamp'}}],furniture};
const site={anchor:'lamp',role:'house',name:'Keeper’s cottage',text:'The brass is green with salt.',
 inspect:{name:'Check the trunk',text:'Inside is an old tide chart.'}};
const pack=compile(base,{version:1,sites:[site]},world),env=environment(pack,world);
verifyFronts(pack,env);
const room=pack.areas.at(-1);
assert.equal(room.interior.dimensions,'estimated from facade');
assert.deepEqual([room.grid[0].length,room.grid.length],[7,6]);
assert.equal(env.areas[room.id].objects.length,4);
assert.equal(plan(site).room.interior.dimensions,'role default');
const resized=plan({...site,role:'tavern',size:[8,7]}).room;
assert(resized.interior.refitted.length);
assert.equal(resized.interior.objects.length,8);
const runtime=require('../game/pack-adventure66.js').create(pack);
let state=runtime.start();
for(const command of ['enter-lamp','inspect-lamp','leave-lamp'])state=runtime.act(state,command);
assert.equal(state.areaId,base.start);
assert(state.done.includes('inspect-lamp'));
console.log('Foaming Reef · 7×6 from signed frontage, 4 clusters, round trip. Alternate 8×7 tavern refitted all 8 clusters.');
