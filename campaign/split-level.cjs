// An optional, standalone public adventure. No private campaign material.
'use strict';
const {Area}=require('./game-runtime.cjs');
const first={floor:'dock',template:'rune-armor',at:[3,1],objective:'clear',
  pickup:true,surprised:['guardian'],effects:{victory:'dock-open',withdrawal:'dock-retreat',defeat:'dock-lost'}};
const map={format:'andnd.square.1',id:'split-level',revision:1,feet:5,entry:'dock',start:{hero:[2,4],ally:[3,4]},
  encounter:first,encounters:[{floor:'pump',template:'dire-wolf',at:[4,4],objective:'clear',
  effects:{victory:'pump-safe',withdrawal:'pump-retreat',defeat:'pump-lost'}}],
  item:{id:'pin',name:'Copper pin',floor:'dock',at:[1,4]},
  floors:[
    {id:'dock',name:'Upper landing',theme:'quay',scale:{x:[7,280,35],y:[6,240,30],tolerance:0},
      rows:['.......','.......','.l.....','.......','.......','.......'],
      silence:[[5,2],[5,3]],
      heights:[[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[10,10,10,10,5,0,0],[10,10,10,10,5,0,0]],
      links:[{id:'inside',kind:'door',label:'Pump room',from:[6,2],via:[7,2],to:'pump',back:'outside'}]},
    {id:'pump',name:'Pump room',theme:'hall',scale:{x:[6,216,30],y:[5,180,25],tolerance:0},
      rows:['......','..#...','....l.','..~...','......'],
      links:[{id:'outside',kind:'door',label:'Upper landing',from:[0,2],via:[-1,2],to:'dock',back:'inside'}]}
  ]};
const body={format:1,campaign:'split-level',area:'station',revision:1,rules:'5e-2014',title:'The Last Pump',
  entry:'basin',clock:null,items:[],routes:[],heroes:{classes:['wizard','fighter'],packs:[]},
  places:[{id:'basin',name:'Intake basin',text:'The water is up to the windows. A copper pin lies on the raised landing above a rune sentinel. Take the steps on the right. The two marked squares below them swallow every sound.'}],
  people:[{id:'pella',name:'Pella',at:'basin',text:'Catch the sentinel off guard. Take the pin, clear the pump room and bring it back to me.',
    reactions:[{ending:'boats',line:'The last boat just made it through.'},{returned:true,line:'Here, give me that pin. The tide is turning.'}]}],
  facts:[{id:'primed',text:'The pump is ready.',knows:[]}],
  events:[{id:'boats',on:'finish',label:'Start the pump',at:'basin',text:'The millrace fills. Three stranded barges drift free of the mud.',needs:['primed']}],
  encounter:{map,at:'basin',label:'Climb to the landing',victoryFact:'primed'}};
const raw=Area.pack(body);
module.exports=Area.read(raw);
if(require.main===module)process.stdout.write(raw+'\n');
