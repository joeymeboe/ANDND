// Original fixtures and disposable histories only.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:S}=require('../campaign/game-runtime.cjs');
const {compile,regional,anchors}=require('../campaign/room-layout.cjs');
const place=id=>({id,name:'Landing',text:'A stone path.'});
const base={format:1,revision:1,entry:'start',title:'The Post Road',campaign:'post-road',area:'north',clock:null,
 rules:'5e-2014',places:[place('start'),place('loft')],people:[],items:[{id:'ticket',name:'Pass',at:'start'}],
 facts:[{id:'found',text:'A door opens.',knows:[]}],
 events:[{id:'watch',at:'start',on:'inspect',label:'Check the board',fact:'found'}],
 routes:[{id:'climb',from:'start',to:'loft',label:'Stairs up',back:'Stairs down'}]};
const other={...base,area:'south',places:[place('start'),place('porch')],items:[],facts:[],events:[],
 routes:[{id:'path',from:'start',to:'porch',label:'Go outside',back:'Go inside'}]};
const spec={campaign:'post-road',area:'bridge',title:'The Post Road',revision:1,entry:'north',
 bridges:[{from:['north','start'],to:['south','start'],label:'Cross the bridge',back:'Cross back',needs:[['north','found']]},
  {from:['north','loft'],to:['south','porch'],label:'Board the lift',back:null}]};
const layouts={
 north:[{place:'start',level:0,rows:['#.....','......','......','......','......','......','.....#'],
    furnishings:[{kind:'hearth',at:[0,0]},{kind:'table',at:[5,6]},{kind:'rug',at:[2,2]}]},
   {place:'loft',level:1,width:4,height:5}],
 south:[{place:'start',level:0},{place:'porch',level:0,width:7}]};
const journey={legs:[{route:'link.1',amount:2,unit:'minute',mode:'walk',feet:400},
 {route:'link.2',amount:45,unit:'second',mode:'ride',fare:'north.ticket'}],
 events:[{id:'merchant',at:60,text:'A merchant stops the party.',stop:true},
 {id:'bell',at:60,text:'A bell rings.',stop:false},{id:'change',at:120,text:'The shift changes.',stop:false}]};
const inputs={south:A.pack(other),north:A.pack(base)};
const fixture=(j=journey)=>regional(spec,inputs,layouts,j);
const area=fixture();
module.exports={area};
if(require.main===module){
 const {compose}=require('../campaign/regions.cjs');
 const stages=Object.fromEntries(['north','south'].map(region=>{
   const rows=layouts[region].map(row=>({...row,region:'bank'}));
   const route=region==='north'?'climb':'path';
   const {digest,...body}=A.read(inputs[region]);
   body.journey={legs:[{route,mode:'walk',unit:'minute',amount:1}],events:[
     {id:'chime',at:50,stop:false,text:'The water rises.',shut:[route]}]};
   return [region,A.canonical(compile(A.read(A.pack(body)),rows))];
 }));
 const crossing={...spec,timebase:'global-seconds',bridges:[{...spec.bridges[0],
   landings:[{from:[0,2],via:[-1,2]},{from:[0,2],via:[-1,2]}],travel:{mode:'sail',amount:3,unit:'minute'}}]};
 const merged=compose(crossing,stages);
 assert.equal(merged,compose(crossing,{south:stages.south,north:stages.north}));
 const whole=A.read(merged);
 assert.equal(whole.rooms.length,4);assert.equal(whole.journey.legs.length,3);
 assert.deepEqual(whole.journey.events.map(e=>e.id),['north.chime','south.chime']);
 assert.deepEqual(whole.journey.events.map(e=>e.shut[0]),['north.climb','south.path']);
 assert.equal(whole.rooms.filter(x=>x.exits.some(o=>o.route==='link.1')).length,2);
 assert.throws(()=>compose(crossing,{...stages,north:inputs.north}));
 assert.throws(()=>compose(spec,stages));
 assert.throws(()=>compose({...spec,timebase:'global-seconds'},stages));
 assert.throws(()=>compose({...crossing,bridges:[{...crossing.bridges[0],landings:[{from:[0,0],via:[-1,0]},crossing.bridges[0].landings[1]]}]},stages));
 assert.throws(()=>compose(crossing,inputs));
 console.log('PASS qualified pre-staged regions, explicit paired anchors, shared clock, no silent layout loss or conflicting origins');
 const raw=A.canonical(area),a=A.read(raw),socket=anchors(a);
 assert.equal(socket.places.length,4);assert.equal(socket.routes.length,4);
 assert.equal(new Set(socket.places.map(p=>p.id)).size,4);
 assert.equal(A.seconds({unit:'day',amount:1}),86400);
 assert.equal(A.seconds({unit:'hour',amount:1}),3600);
 const bad=fn=>{const {digest,...x}=A.copy(a);fn(x);assert.throws(()=>A.pack(x))};
 bad(x=>x.rooms.pop());
 bad(x=>x.rooms[0].exits[0].route='missing');
 bad(x=>x.rooms[0].exits[0].from=[0,0]);
 bad(x=>x.rooms[0].exits[0].via=[3,0]);
 bad(x=>x.rooms[0].rows[1]='######');
 bad(x=>x.routes[0].to='dangling');
 bad(x=>x.journey.legs[0].amount=0);
 bad(x=>x.journey.events[0].shut=['link.2']);
 bad(x=>{x.events[0].at='south.start';x.items[0].at='south.porch'});
 const compilerOnly=process.argv.includes('--compiler-only');
 if(!compilerOnly){
 const initial=(a)=>P.create(a,{play:'1'.repeat(24),seed:54,rng:2});
 const run=(s,x,area=a)=>P.step(area,s,P.request(area,s,x));
 const go=id=>({verb:'go',id}),confirm={verb:'confirm'};
 const inspect={verb:'inspect',id:'north.watch'};
 const reveal=(s,area=a)=>run(s,inspect,area);
 const cold=s=>{
   const book=S.inspect(JSON.parse(JSON.stringify({area:a,play:s,board:null,draft:''})),true);
   assert.deepEqual(P.view(a,book.play),P.view(a,s));return book.play;
 };
 let s=initial(a);
 assert.doesNotMatch(A.canonical(P.view(a,s)),/south|bridge|link\.1/i);
 assert.equal(P.scene(a,s).links.length,1);
 assert.equal(P.scene(a,s).grid.get().links.length,1);
 assert.doesNotMatch(JSON.stringify(P.scene(a,s)),/link\.1|Cross the bridge/);
 assert.throws(()=>run(s,go('link.1')));
 assert.throws(()=>run(s,{verb:'walk',q:0,r:0}));
 s=run(s,{verb:'walk',q:1,r:1});assert.deepEqual(cold(s).positions.hero,{q:1,r:1});
 s=reveal(s);s=run(s,{verb:'group'});
 assert.equal(P.scene(a,s).links.length,2);
 const preview=run(s,go('link.1'));
 assert.equal(preview.elapsed,0);assert.match(preview.pending.label,/2 minutes.*400 ft/);
 const cancel=run(preview,{verb:'cancel'});
 assert.equal(cancel.elapsed,0);assert.deepEqual(cancel.at,s.at);
 const paused=cold(run(preview,confirm));
 assert.deepEqual(paused.scheduled.map(e=>e.id),['bell','merchant']);
 assert.equal(paused.elapsed,60);assert.equal(paused.trip.left,60);
 assert.throws(()=>run(paused,{verb:'switch'}));
 assert.throws(()=>run(paused,go('link.1')));
 const returned=run(paused,{verb:'return',id:'link.1'});
 assert.equal(returned.elapsed,120);assert.equal(returned.at.hero,'north.start');
 const finish=run(paused,{verb:'resume',id:'link.1'});
 assert.equal(finish.at.hero,'south.start');assert.equal(finish.at.ally,'south.start');
 assert.notDeepEqual(finish.positions.hero,finish.positions.ally);
 assert.equal(finish.elapsed,120);assert.equal(finish.scheduled.length,3);
 const here=cold(run(finish,go('south.path')));
 const back=run(here,go('south.path'));
 const home=cold(run(run(back,go('link.1')),confirm));
 assert.equal(home.at.hero,'north.start');assert.equal(home.elapsed,240);assert.equal(home.scheduled.length,3);
 assert.deepEqual(home.known.hero,['north.found']);assert.deepEqual(home.known.ally,[]);
 const ticket=run(initial(a),{verb:'take',id:'north.ticket'});
 const loft=run(ticket,go('north.climb'));assert.equal(loft.at.ally,'north.start');
 const fare=run(loft,go('link.2'));assert.equal(fare.owners['north.ticket'],'hero');
 const paid=cold(run(fare,confirm));
 assert.equal(paid.owners['north.ticket'],null);assert.equal(paid.elapsed,45);
 assert.equal(paid.at.hero,'south.porch');assert.throws(()=>run(paid,go('link.2')));
 const A2=fixture({...journey,events:[{...journey.events[0],shut:['link.1']}]});
 const halted=run(run(reveal(initial(A2),A2),go('link.1'),A2),confirm,A2);
 assert.deepEqual(P.options(A2,halted).map(o=>o.verb),['return']);
 assert.throws(()=>run(halted,{verb:'resume',id:'link.1'},A2));
 const after=run(halted,{verb:'return',id:'link.1'},A2);
 assert.throws(()=>run(after,go('link.1'),A2));
 const first=P.timeline(journey,0,60),second=P.timeline(journey,60,60);
 assert.deepEqual([...first.due,...second.due].map(e=>e.id),finish.scheduled.map(e=>e.id));
 const d=P.request(a,preview,confirm);
 assert.equal(P.step(a,paused,d),paused);
 assert.throws(()=>P.step(a,paid,{...d,id:'foreign'}));
 const direct=P.options(a,s).findIndex(o=>o.id==='link.1');
 const proposal=run(s,{verb:'consider',text:'Cross the bridge',n:direct,label:P.options(a,s)[direct].label});
 assert.equal(proposal.pending.label,preview.pending.label);
 assert.deepEqual(run(proposal,confirm).trip,paused.trip);
 }
 assert.throws(()=>compile(a,a.rooms.slice(1)));
 const {register}=require('../campaign/room-register.cjs');
 const source={format:1,revision:'sample',regions:[{id:'north',authority:'approved',units:['a'],keys:['b'],bindings:['c'],figures:['primary','map','view']}]};
 const sourceDigest=A.hash(A.canonical(source));
 const staged={figure:'primary',region:'north',source:sourceDigest,state:'staged',reason:'Original room model',raw,place:'north.start'};
 const reviews=[staged,{...staged,state:'duplicate',figure:'view'},{figure:'map',region:'north',source:sourceDigest,state:'reference',reason:'Travel overview'}];
 assert.equal(register(source).summary.pending,3);
 if(!compilerOnly){
 assert.equal(register(source,reviews).summary.packages,1);
 assert.throws(()=>register(source,[reviews[1]]));
 assert.throws(()=>register(source,[staged,staged]));
 }
 assert.throws(()=>register(source,[{...staged,source:'stale'}]));
 const denied=A.copy(source);denied.regions[0].authority='review-only';
 assert.throws(()=>register(denied,[{...staged,source:A.hash(A.canonical(denied))}]));
 if(!compilerOnly)console.log('PASS primary, repeated and reference-only views, stale references, duplicate review and unapproved export refused');
 console.log('PASS two regions, four rooms, seven directed routes, qualified IDs, malformed layouts and unreachable prerequisites');
 if(compilerOnly)console.log('Compiler and invalid source guards only. No scene acceptance, historical movement or journal replay.');else{
 console.log('PASS floor movement, hidden route filter, grouped and solo landings, one-way fare, confirmed previews, cancellation and stale requests');
 console.log('PASS exact time, interruption, equal-time event order, blocked continuation, turn back, cold reload, 240-second return, no duplicate cost');
}
}
