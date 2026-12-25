// Two original, public encounter spaces. Reuse the measured yard without its interior exits.
'use strict';
const source=require('./square.json');
const {item,floors,...yard}=source;
const beacon={...yard,floors:[{...floors[0],links:[]}]};
const crossing={
  format:'andnd.square.1',id:'crossing',revision:1,feet:5,entry:'bridge',
  start:{hero:[1,4],ally:[2,4]},
  encounter:{...source.encounter,floor:'bridge',template:'animated-armor',at:[2,1]},
  floors:[{id:'bridge',name:'Toll bridge',theme:'quay',
    rows:['#...#','.....','~...~','~...~','.....'],
    scale:{x:[5,240,25],y:[5,240,25],tolerance:1},links:[]}]
};
module.exports={
  format:'andnd.expedition.1',entry:'beacon',maps:[beacon,crossing],
  routes:[{from:'beacon',to:'crossing',minutes:12,requires:'beacon'}],
  notices:[
    {at:'beacon',after:'beacon',text:'The watch keeper opens the road to the bridge.'},
    {at:'beacon',after:'crossing',text:'The first cart from the bridge rolls into the yard.'}
  ]
};
