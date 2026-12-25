// An optional, separately identified adventure. Reuse the public road and
// pump layouts without changing either published campaign or its permissions.
'use strict';
const {Area}=require('./game-runtime.cjs');
const road=require('./regional-watch.cjs');
const pump=require('./split-level.cjs');

const body={
  format:1,campaign:'mill-bell',area:'crossing',revision:1,rules:'5e-2014',
  title:'The Mill Bell',entry:'north.start',clock:null,
  heroes:{classes:['wizard','fighter','pugilist'],packs:[
    {id:'pugilist',revision:35,digest:'7d6d83c6126c720ef2ae2f8b2732bdf8f5c939c9a96524e06748c13a052a9acc'}
  ]},
  rooms:road.rooms,
  places:[
    {id:'north.start',name:'Bell house',text:'A yellow rope hangs beside the mill bell. Across the water, three flour barges ride low against the quay. The bell keeper has left two lines blank on her slate.'},
    {id:'north.loft',name:'Cable loft',text:'A wooden basket hangs from the cable. The brass slot takes a single token for the whole party. The empty basket will return on its own.'},
    {id:'south.porch',name:'Mill balcony',text:'A sack of flour has split on the boards. Small wet footprints lead through the door.'},
    {id:'south.start',name:'Mill kitchen',text:'The boat crews are warming their hands at the stove. Beyond the steam lies the pump landing. The stairs on the right avoid a ten-foot drop.'}
  ],
  routes:[
    {id:'link.1',from:'north.start',to:'south.start',label:'Walk to the mill',back:'Walk to the bell house'},
    {id:'link.2',from:'north.loft',to:'south.porch',label:'Ride the cable basket',back:null},
    {id:'north.climb',from:'north.start',to:'north.loft',label:'Climb to the cable loft',back:'Descend to the bell house'},
    {id:'south.path',from:'south.start',to:'south.porch',label:'Step out on the balcony',back:'Enter the kitchen'}
  ],
  items:[{id:'north.ticket',at:'north.start',name:'Brass token'}],
  people:[
    {id:'ness',name:'Ness',at:'north.start',text:'If you can get the pump running, ring once to open the channel. Otherwise find out if everyone is ashore before we abandon the cargo.'},
    {id:'pip',name:'Pip',at:'south.start',text:'I counted the crews myself. All twelve are in here. Take my tally to Ness if you want her to close the channel.',
      reactions:[{returned:true,line:'I can hear the pump turning! Run back and give Ness the signal.'}]}
  ],
  facts:[
    {id:'safe',knows:['pip'],text:'Pip counted all twelve crew members in the kitchen. Two rings will close the channel.'},
    {id:'primed',knows:[],text:'The pump is turning. Ring once at the bell house to bring the barges through.'}
  ],
  events:[
    {id:'tally',on:'talk',person:'pip',fact:'safe'},
    {id:'flour',on:'finish',at:'north.start',needs:['primed'],label:'Ring once to let the barges through',
      text:'At the first note the gates swing wide. By dusk the bakers are carrying dry flour up the hill. Ness chalks three little boats on her slate.'},
    {id:'crew',on:'finish',at:'north.start',needs:['safe'],label:'Ring twice to close the channel and leave the cargo',
      text:'The gates close. Flour spills into the current in long white ribbons. Ness writes twelve names on her slate. Every one of them answers at supper.'}
  ],
  guidance:[
    {at:'north.start',needs:['primed'],text:'Ring once to save the flour.'},
    {at:'north.start',needs:['safe'],text:'Ring twice to leave the cargo, or go back and restart the pump.'},
    {at:'north.start',needs:[],text:'Travel together. Walk across the bridge or take the brass token and board the basket upstairs.'},
    {at:'north.loft',needs:[],text:'The basket needs the token from beside the bell. The bridge below is free.'},
    {at:'south.porch',needs:[],text:'Go inside to find the crews.'},
    {at:'south.start',needs:['primed'],text:'Go back across the bridge to the bell house.'},
    {at:'south.start',needs:[],text:'Ask Pip about the crews, or get the pump running. Stay clear of the silent squares below the landing if you need to cast.'}
  ],
  journey:{legs:road.journey.legs,events:[
    {at:60,id:'whistle',stop:true,text:'A whistle sounds from the head barge. A deckhand waves a red cap.'},
    {at:120,id:'rain',stop:false,text:'Rain begins to drum on the mill roof.'}
  ]},
  encounter:{at:'south.start',map:{...pump.encounter.map,rest:true},label:'Enter the pump landing',victoryFact:'primed'}
};
const raw=Area.pack(body);
module.exports=Area.read(raw);
if(require.main===module)process.stdout.write(raw+'\n');
