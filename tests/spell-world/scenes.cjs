// Public fixtures. All coordinates are in five-foot units.
'use strict';
const {Square}=require('../../campaign/game-runtime.cjs');
const doc=require('../../campaign/square.json');
const W=require('../../campaign/spell-world/targets.cjs');
const map=Square.map(doc).get('yard');
const p=(q,r,z=0)=>({q,r,z});
const unit=(id,position,team='enemy',kind='creature')=>({id,position,team,kind});
const split={kind:'creature',min:2,max:2,range:20,team:'enemy'};
const area={kind:'point',range:20,area:{shape:'sphere',size:5}};
const order=['second','first'],at=p(2,2);
const points=map.cells.filter(c=>!c.block).map(c=>p(c.q,c.r,map.height(c)/5));
function yard({concealed=true,moved=false}={}){
  const entities=[unit('hero',p(2,5),'ally'),unit('ally',p(3,5),'ally'),
    unit('first',p(3,1)),unit('second',moved?p(2,3):p(2,2))];
  if(concealed)entities.push(unit('unseen',p(3,2)));
  const eyes=()=>({ids:['hero','ally','first','second'],cells:points.filter(x=>x.q!==0)});
  return {id:'yard',revision:1,feet:5,entities,observers:{hero:eyes(),ally:eyes()}};
}
function field(){
  const cells=[p(0,0),p(1,0),p(2,0)];
  const eyes=()=>({ids:['hero','ally'],cells});
  return {id:'field',revision:1,feet:5,entities:[unit('hero',cells[0],'ally'),unit('ally',cells[1],'ally')],
    observers:{hero:eyes(),ally:eyes()},cells,rays:cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})))};
}
const board=opts=>W.board(map,yard(opts));
module.exports={map,p,unit,split,area,order,at,yard,board,field};
