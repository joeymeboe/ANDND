// Public document for the region compiler and the reader import tests.
'use strict';
const {Area:A}=require('./area-lib.cjs');
const {compose}=require('../campaign/regions.cjs');
const {floodgate}=require('../campaign/autoplay-linked.cjs');
const flood=floodgate(),gate=A.canonical(flood);
const bank=A.pack({
  format:1,campaign:'crossing',area:'bank',revision:1,title:'River Steps',entry:'quay',
  rules:'5e-2014',clock:null,places:[{id:'quay',name:'River Steps',text:'A punt rocks against the steps.'}],
  routes:[],people:[{id:'ivo',name:'Ivo',at:'quay',text:'My brother keeps the far gate.'}],
  items:[{id:'key',name:'Old iron key',at:'quay'}],
  facts:[
    {id:'briefed',text:'The punt can carry two.',knows:['ivo']},
    {id:'bypass',text:'The oars are in the boat shed.',knows:['ivo']}
  ],
  events:[
    {id:'voyage',on:'talk',person:'ivo',fact:'briefed'},
    {id:'show-key',on:'show',person:'ivo',item:'key',fact:'bypass'},
    {id:'survey',on:'check',at:'quay',label:'Study the steps',skill:'Investigation',dc:13,fact:'bypass'},
    {id:'spillway',on:'finish',at:'quay',needs:['briefed'],label:'Stay ashore',text:'The punt leaves without you.'}
  ]
});
const edge={from:['bank','quay'],to:['gate','quay'],label:'Cross the river',back:'Return to the steps',
  needs:[['bank','briefed']]};
const spec={campaign:'river',area:'crossing',title:'Across the River',entry:'bank',revision:1,bridges:[edge]};
const raw=compose(spec,{gate,bank}),area=A.read(raw),map=area.encounter.map;
module.exports={gate,bank,spec,raw,area,map,flood};
