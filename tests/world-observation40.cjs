'use strict';
// Three independent checks. No private data passes into the browser. No
// persistent journal, profile, network service or real play is used.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {open,opening,connect}=require('../campaign/room-observation40.cjs');
const scope='5'.repeat(64),actor='hero',actionId='d'.repeat(64);
const sample=()=>({scope,actor,viewRevision:4,choices:[
 {index:7,kind:'up',actionId,q:200,r:301},{index:23,kind:'door',q:201,r:301,actionId:'door-test'},
 {index:6,kind:'down',q:199,r:301,actionId:'wall-test'},{index:9,kind:'named',actionId:'word-test'}],
 observation:{scope,actor,name:'Dee',floor:'raw-id',at:{q:200,r:300},facing:112.5,floors:[
   {id:'raw-id',name:'Gallery',cells:[{q:200,r:300},{q:200,r:301},{q:201,r:301,scenic:true,height:.25},{q:199,r:301,wall:true}],
    exits:[{q:200,r:301,index:7,kind:'up',to:'foreign'},
           {q:201,r:301,index:23,kind:'door'},{q:199,r:301,index:6,kind:'down'}]},
   {id:'foreign',name:'Omitted',cells:[],exits:[]},
   {id:'another',name:'Courtyard',cells:[{q:811,r:611}],exits:[]}
 ]}});
function synthetic(){
 let source=sample();
 const mapper=open('editor',()=>source);
 a.throws(()=>open('player',()=>source));
 const first=mapper.packet(),doc=JSON.stringify(first),chart=first.chart;
 a.deepEqual(JSON.parse(doc),first);a.equal(chart.floors.length,2);
 for(const hidden of ['Omitted','raw-id','foreign','another','door-test','wall-test','word-test',scope])a(!doc.includes(hidden));
 a.deepEqual(chart.active,{name:'Dee',q:0,r:0,facing:112.5});
 a.deepEqual(chart.floors[0].links,[{q:0,r:1,id:actionId,kind:'up'}]);
 a.deepEqual(chart.floors[1].cells,[{q:0,r:0,wall:false,height:0}]);
 a.equal(mapper.select(actionId,3),null);
 a.equal(mapper.select('word-test',4),null);
 a.deepEqual(mapper.action(actionId,4),{index:7,actionId});
 a.equal(mapper.action(actionId,4),null);
 a.deepEqual(first,mapper.packet());a.equal(mapper.select(actionId,4),7);
 source=sample();source.observation.floors[1].cells=[{q:123,r:777}];
 a.equal(mapper.capture().floors[0].links[0].to,1);
 source=sample();delete source.choices[0].actionId;
 a.equal(mapper.packet().chart.floors[0].links.length,0);
 a.equal(mapper.capture().floors[0].links[0].id,7);
 a.equal(mapper.select(7,4),7);
 source=sample();source.observation.floors[0].cells=[];
 const solo=mapper.packet();
 a.deepEqual(solo.chart.floors[0].cells,[{q:0,r:0,height:0,wall:false}]);
 a.deepEqual(solo.chart.floors[0].links,[]);
 source.observation.at=null;a.equal(mapper.capture(),null);
 // Stale action with switched traveler, changed binding, revised facing or
 // reopened reader state. No client-supplied screen position is a route.
 const stale=[s=>s.actor='ally',s=>s.scope='0'.repeat(64),s=>s.viewRevision++,
   s=>s.observation.facing=null,s=>s.choices.shift(),s=>s.observation.at.q+=1,
   s=>s.choices[0].index=2,s=>s.observation.floors[0].exits=[],
   s=>s.observation.floors[0].cells[1].wall=true,s=>s.observation.floors[0].cells[1].scenic=true];
 for(const change of stale){
   source=sample();a.deepEqual(mapper.packet(),first);change(source);
   a.equal(mapper.select(actionId,4),null);
 }
 const invalid=[s=>s.observation.scope='bad',s=>s.observation.actor='ally',
   s=>s.observation.floors[0].cells[0].hidden=true,s=>s.observation.floors[0].cells[0].wall=true,
   s=>s.observation.floors[0].cells[0].scenic=true,s=>s.observation.floors[0].id='another',
   s=>s.observation.floors[0].cells.push({q:200,r:300}),s=>s.observation.facing=NaN,
   s=>s.choices[0].index=23,s=>s.choices[1].actionId=actionId,s=>s.choices[0].destination='none',
   s=>s.trail={scope,actor:'ally',visits:['hidden'],exits:[]}];
 for(const change of invalid){
   source=sample();change(source);a.equal(mapper.packet(),null);
 }
 source=sample();a(mapper.capture());mapper.discard();a.equal(mapper.select(actionId,4),null);
 console.log('PASS synthetic witnessed cells and current position only, scenic and wall exclusions, 2 known floors, inert named options, deterministic wire. Refused',stale.length,'stale actions and',invalid.length,'malformed views.');
}
function restricted(){
 const dm=require('../campaign/dm-session40.cjs').open();
 const start=dm.start({play:'c'.repeat(32),seed:37});
 let active=start,reopens=0;
 const choose=(verb,filter=()=>true)=>{
   const v=dm.view(active);
   const action=dm.scene(active).actions.find(x=>x.verb===verb&&filter(x));
   a(action);active=dm.choose(active,{head:v.head,id:action.id});
 };
 const firstHead=dm.head(start),v=dm.view(start);
 const known=dm.scene(active).at[v.actor];
 const outward=dm.scene(active).actions.find(x=>x.verb==='go');
 a(outward);
 const packet=(allowedIds,source=active)=>open('editor',()=>opening(dm,source,dm.head(source),source.play.revision,allowedIds)).packet();
 const observe=expected=>{
   const raw=packet(),visible=dm.view(active);
   a(raw);a.equal(raw.chart,null);
   a.deepEqual(raw.trail.visits,expected.slice(-5));a.equal(expected.at(-1),visible.place);
   a(raw.trail.exits.every(label=>visible.actions.some(o=>o.verb==='go'&&o.label===label)));
   a.deepEqual(Object.keys(raw.trail).sort(),['exits','visits']);
   const clone=JSON.parse(JSON.stringify(active)),restored=dm.restore(clone,dm.head(active));
   a.equal(JSON.stringify(packet(undefined,restored)),JSON.stringify(raw));reopens++;
   for(const value of [dm.head(active),...visible.actions.map(x=>x.id)])a(!JSON.stringify(raw).includes(value));
   a.deepEqual(packet(new Set()).trail.exits,[]);
   return raw;
 };
 const initial=observe([v.place]);
 a(initial.trail.exits.length>0);a.deepEqual(packet(new Set([outward.id])).trail.exits,[outward.label]);
 choose('go',x=>x.id===outward.id);
 const there=dm.view(active).place;
 a.notEqual(there,v.place);observe([v.place,there]);
 a.deepEqual(packet(new Set([outward.id])).trail.exits,[]);
 a.throws(()=>opening(dm,active,firstHead,1),/observations unavailable/);
 choose('switch');observe([v.place]);
 choose('switch');observe([v.place,there]);
 choose('go',x=>x.destination===known);observe([v.place,there,v.place]);
 choose('group');choose('go',x=>x.target===outward.target);
 observe([v.place,there,v.place,there]);
 choose('switch');observe([v.place,there]);
 choose('go',x=>x.destination===known);observe([v.place,there,v.place]);
 choose('go',x=>x.target===outward.target);choose('go',x=>x.destination===known);
 choose('switch');observe([v.place,there,v.place,there,v.place,there,v.place]);
 a.equal(dm.head(start),firstHead);
 console.log('PASS supplied opening, solo and grouped returns, party switches, label filtering, original action IDs withheld from trail,',reopens,'identical cold projections. No witnessed metric cells.');
}
async function browser(){
 const {chromium}=require('playwright');
 const runtime=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--mute-audio','--disable-crash-reporter']});
 try{
   const page=await runtime.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
   page.setDefaultTimeout(3500);
   const errors=[];
   page.on('request',()=>errors.push(1));page.on('pageerror',()=>errors.push(1));
   const code=file=>fs.readFileSync(path.resolve(__dirname,'../game/minimap.'+file),'utf8');
   await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><main></main>');
   await page.addStyleTag({content:code('css')});
   await page.addScriptTag({content:code('js')});
   await page.addScriptTag({content:connect.toString()});
   const view=open('editor',sample).packet();
   const named={revision:5,chart:null,trail:{visits:['Hall','Yard'],exits:['Enter hall','<b>Gate</b>']}};
   await page.evaluate(view=>{
     window.calls=[];
     window.ui=connect(document.querySelector('main'),ContextMap,(id,n)=>calls.push([id,n]));
     ui.update(view);
   },view);
   await page.locator('.cm-trigger').tap();
   await page.locator('button.cm-route').tap();
   a.deepEqual(await page.evaluate(()=>calls),[[actionId,4]]);
   await page.evaluate(named=>ui.update(named),named);
   a.equal(await page.locator('.cm-trigger').isVisible(),false);
   await page.locator('summary').tap();
   a.deepEqual(await page.locator('details li').allTextContents(),['Hall','Yard','Enter hall','<b>Gate</b>']);
   a.equal(await page.locator('details b,details button,details a').count(),0);
   a(await page.evaluate(()=>ui.back()));
   a.equal(await page.evaluate(view=>ui.update(view),view),false);
   a.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   a(await page.evaluate(()=>{ui.clear();return !document.querySelector('details').textContent}));
   a(await page.evaluate(()=>{ui.destroy();return !document.querySelector('main').childElementCount}));
   a.equal(errors.length,0);
   console.log('PASS 320px public ContextMap, one opaque callback, non-interactive visit and exit labels, Back, stale panel, cleanup. Zero requests.');
 }finally{await runtime.close()}
}
(async()=>{
 const test=process.argv[2];
 if(test==='--browser')await browser();
 else if(test==='--opening')restricted();
 else synthetic();
})().catch(e=>{
 const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:world-observation40|room-observation40)\.cjs:\d+/g)||[]);
 console.error('HALT observations',e.name,lines.slice(0,4).join(' '));process.exitCode=1;
});
