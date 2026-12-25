// A public, synthetic AreaPlay fixture. No existing save or campaign required.
'use strict';
const {Area,AreaPlay}=require('./game-runtime.cjs');

const area=Area.read(Area.pack({
  format:1, rules:'5e-2014', revision:1, campaign:'reedbank', area:'salt-pier',
  title:'The Last Cart', entry:'pier',
  places:[
    {id:'pier', name:'Salt Pier', text:'A single plank runs from the pier to a shallow barge.'},
    {id:'loft', name:'Sail loft', text:'Coils of rope hang from the rafters.'}
  ],
  routes:[{id:'steps', from:'pier', to:'loft', label:'Climb to the loft', back:'Return to the pier'}],
  people:[
    {id:'nessa', name:'Nessa', at:'pier', text:'One cart left to load.'},
    {id:'otis', name:'Otis', at:'pier', text:'Mind the wet rope.'}
  ],
  items:[{id:'slip', name:'Freight permit', at:'pier'}],
  facts:[{id:'berth', text:'Your cargo belongs in the bow.', knows:['nessa']}],
  events:[
    {id:'permit', on:'show', person:'nessa', item:'slip', fact:'berth'},
    {id:'departure', on:'deadline', text:'The barge slips out of the harbor.'}
  ],
  clock:{unit:'tick', trigger:'start', limit:6, event:'departure'}
}));
const play=AreaPlay.create(area,{play:'0123456789abcdef00112233',seed:27,rng:2});

const policy=Area.freeze({
  version:1, digest:area.digest,
  people:[
    {
      person:'nessa', proof:['permit'],
      shifts:[
        {at:0, duty:'load', line:'Nessa counts the empty spaces in the hold.'},
        {at:4, duty:'depart', line:'Nessa hauls the plank aboard.'}
      ],
      claims:[
        {text:'I tell Nessa the cart is late.', topic:'cart', value:'late'},
        {text:'I correct Nessa. The cart arrived.', topic:'cart', value:'here'}
      ],
      goals:[
        {id:'check', duty:'load', priority:1, trust:0, topic:'cart', value:'late',
          line:'Nessa asks you to fetch the driver.'},
        {id:'reserve', duty:'load', priority:2, trust:1, topic:'cart', value:'late',
          line:'Nessa marks a space for your cart.'},
        {id:'unload', duty:'load', priority:1, trust:0, topic:'cart', value:'here',
          line:'Nessa waves you down the plank.'}
      ]
    },
    {
      person:'otis', proof:[], claims:[], goals:[],
      shifts:[
        {at:0, duty:'mend', line:'Otis splices the frayed end of a rope.'},
        {at:2, duty:'check', line:'Otis checks the knots along the pier.'},
        {at:5, duty:'cast', line:'Otis slips the line off the post.'}
      ]
    }
  ]
});
module.exports={area,play,policy};
