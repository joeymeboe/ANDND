'use strict';
// Physical design values for the local crossing study. No distance inferred
// from atlas pixels, travel costs or legacy transit-area cell counts.
module.exports={
 registration:{campaign:'pool-road-preview',area:'village-1',action:'e7',exit:'leg-1',
  layer:100,east:120,join:require('../../shared-world/declarations.json').joins.find(j=>j.anchor==='e7').approach},
 parcels:{bounds:[-12,75,-3,108],supportLimit:0,approachGrade:0},
 terrain:{uplandEdge:-12,transition:5,verge:2.5,bankBlend:3.5,apronBlend:2.5,
  relief:[.48,.24,.35,.25,.15,.71],bedVariation:[.09,.5,.6]},
 woods:{bounds:[-52,74,-13,109],setback:3,density:23},
 bounds:[-52,74,1,109],feet:5,sectionSize:6,
 anchors:{action:[99,45],approach:[98,45],west:[2,91],entry:[1,91],woods:[-21,81],bank:[-32,87],
  near:[-32,91],deck:[-36,91],far:[-41,91],continuation:[-50,91]},
 river:{id:'ivlis',level:-.65,freeboard:.20,depth:.57,width:8,
  // Row and westernmost inundated sample. Locked straight bridge reach.
  reaches:[[74,-45],[81,-43],[87,-40],[95,-40],[103,-37],[109,-38]]},
 crossing:{first:90,last:92,deckZ:.22,run:4,clearance:.7,thickness:.14},
 road:{grade:.125,halfWidth:1,guide:[[-51,91],[-44,91],[-32,91],[-28,91],[-24,93],[-20,94],[-16,93],[-12,91],[1,91]]},
 lots:[{id:'croft',w:5,h:4,side:-1,preferred:-5},{id:'store',w:4,h:3,side:1,preferred:-9}],
 trail:[[1,91],[-2,91],[-2,84],[-6,84],[-6,81],[-21,81],[-21,83],[-30,83],[-30,87],[-32,87],[-32,91]]
};
