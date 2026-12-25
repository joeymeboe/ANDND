// Optional public scenario. Build a separate import so existing Floodgate
// play IDs and its content fingerprint can always be reopened.
'use strict';
const {Area}=require('./game-runtime.cjs');
const {bind}=require('./autoplay-linked.cjs');
const {compile}=require('./room-layout.cjs');
function highWater(){
 const story=structuredClone(require('./lockhouse-story.json'));
 story.campaign='high-water';
 story.title='High Water';
 story.people[0].text='The crank is inside. If we can’t get to it, find out how many people can sleep in the loft above the stables.';
 const responses=story.people[0].reactions;
 responses.unshift({ending:'evacuate',line:'That was the last cart. My daughter counted everyone in, twice. I can start again with that.'});
 // Keep reports and completed rescues ahead of the repeat-visit hint.
 responses.find(r=>r.met).line='The loft above the stables is on dry ground. The steps are behind you. Or try the lockhouse and we might save the harvest.';
 story.places.push({id:'hayloft',name:'Stable loft',text:'Blankets hang from a beam. A woman with a slate is counting empty beds.'});
 story.people.push({id:'bea',at:'hayloft',name:'Bea',text:'Leave the carts outside and there’s room for every family on the quay. Tell my father to ring the bell.',
   reactions:[{ending:'evacuate',line:'My father keeps asking me to count the beds. Everyone is here.'}]});
 story.routes.push({id:'refuge',from:'quay',to:'hayloft',label:'Climb to the stable loft',back:'Return to the quay',needs:['briefed']});
 story.facts.push({id:'shelter',knows:['bea'],text:'Bea has beds for every family. Ivo can call an evacuation instead of opening the gate.'});
 story.events.push({id:'beds',on:'talk',person:'bea',fact:'shelter'},
   {id:'evacuate',on:'finish',at:'quay',label:'Ring the bell and evacuate both banks',needs:['briefed','shelter'],
    text:'The families climb the steps. From the loft you see the river reach the stalls and the orchard. By nightfall every bed is full.'});
 story.guidance.splice(2,0,{at:'quay',needs:['briefed','shelter'],text:'Ring the bell to get everyone uphill, or enter the lockhouse and try to save the farms.'});
 story.guidance.unshift({at:'hayloft',needs:['shelter'],text:'Go back down the steps and tell Ivo the families can move in.'},
   {at:'hayloft',needs:[],text:'Ask Bea how many families she can take.'});
 story.guidance.find(h=>h.at==='quay'&&h.needs.length===1&&h.needs[0]==='briefed').text=
   'Ask Bea in the stable loft about shelter, or enter the lockhouse to recover the crank.';
 return compile(bind(story,require('./lockhouse-map.json'),'power-restored','Enter the lockhouse'),[
   {place:'quay',region:'bank',level:0,rows:['......','......','......','......','##....'],furnishings:[{kind:'table',at:[1,4]}]},
   {place:'hayloft',region:'bank',level:1,rows:['#...#','#...#','.....','.....','.....'],furnishings:[{kind:'bed',at:[0,0]},{kind:'bed',at:[4,0]},{kind:'rug',at:[2,2]}]}
 ]);
}
if(require.main===module)process.stdout.write(Area.canonical(highWater()));
module.exports={highWater};
