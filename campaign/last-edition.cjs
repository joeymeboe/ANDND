// The Last Edition. An original importable adventure on three measured floors.
// The drawing grid uses 48 units per 5 ft in both axes. Symbols in rows, never
// furniture, supply the blocking and cover rules. Run from the project root:
// node campaign/last-edition.cjs > examples/The-Last-Edition.andnd
'use strict';
const {Area}=require('./game-runtime.cjs');
const prop=(kind,q,r)=>({kind,at:[q,r]});
const scale={x:[7,336,35],y:[6,288,30],tolerance:0};
const map={format:'andnd.square.1',id:'printing-house',revision:1,feet:5,
  entry:'shop',start:{hero:[2,5],ally:[3,5]},
  encounter:{floor:'shop',template:'dire-wolf',objective:'clear',at:[3,1],
    effects:{victory:'shop-safe',withdrawal:'shop-retreat',defeat:'shop-lost'}},
  encounters:[{floor:'loft',template:'animated-armor',objective:'clear',at:[5,1],
    effects:{victory:'loft-safe',withdrawal:'loft-retreat',defeat:'loft-lost'}}],
  item:{id:'type',name:'Brass type',floor:'office',at:[4,3]},
  floors:[
    {id:'shop',name:'Print shop',theme:'hall',scale,
      rows:['#....#.','.......','.l.....','...~...','.....l.','.......'],
      furnishings:[prop('shelf',0,0),prop('column',5,0),prop('table',1,2),prop('bench',5,4),prop('rug',2,4)],
      links:[{id:'office-in',kind:'door',label:'Office',from:[6,2],via:[7,2],to:'office',back:'shop-in'}]},
    {id:'office',name:'Editor’s office',theme:'study',scale,
      rows:['..#....','.....l.','.......','.......','.#.....','.......'],
      furnishings:[prop('hearth',2,0),prop('desk',5,1),prop('rug',3,3),prop('shelf',1,4)],
      links:[{id:'shop-in',kind:'door',label:'Print shop',from:[0,2],via:[-1,2],to:'shop',back:'office-in'},
        {id:'loft-up',kind:'up',label:'Stairs to the loft',from:[6,4],via:[7,4],to:'loft',back:'office-down'}]},
    {id:'loft',name:'Apprentices’ loft',theme:'study',scale,
      rows:['.l.....','.......','...l...','......#','.......','.......'],
      furnishings:[prop('bed',1,0),prop('bench',3,2),prop('column',6,3),prop('rug',4,4)],
      links:[{id:'office-down',kind:'down',label:'Stairs to the office',from:[0,4],via:[-1,4],to:'office',back:'loft-up'}]}
  ]};
const paper={format:1,campaign:'last-edition',area:'print-row',revision:1,rules:'5e-2014',
  title:'The Last Edition',entry:'alley',clock:null,heroes:{classes:['wizard','fighter'],packs:[]},
  routes:[],items:[],places:[{id:'alley',name:'Printer’s Row',
    text:'Rain runs through the ink on a proof sheet. At the bottom of a list of missing sailors, a single word is missing. The editor circles the gap with her thumb.'}],
  people:[{id:'neta',name:'Neta',at:'alley',
    text:'They found the crew alive! A wolf got into the shop, and the brass watchman upstairs has gone wild. Clear both floors, fetch the brass type from my office and bring it back through the shop.',
    reactions:[{ending:'print',line:'I’ve never seen people so happy to buy a correction.'},
      {returned:true,line:'There it is. In the space after “All hands” we put “safe”.'}]}],
  facts:[{id:'ready',knows:[],text:'The shop is clear and the missing type is back.'}],
  events:[{id:'print',on:'finish',at:'alley',label:'Print the correction',needs:['ready'],
    text:'The press creaks. Neta hands the first copy to a woman waiting in the rain. “All hands safe,” she reads, and runs for the docks.'}],
  encounter:{at:'alley',label:'Enter the print shop',map,victoryFact:'ready'}};
const raw=Area.pack(paper);
module.exports=Area.read(raw);
if(require.main===module)process.stdout.write(raw+'\n');
