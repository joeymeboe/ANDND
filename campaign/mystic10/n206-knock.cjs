'use strict';
const {check,integer}=require('../rules-expansion/record.cjs');
// UA Mystic p.11. A missing tile, another creature or an unclassified
// obstruction is never evidence of a collision with an object.
function route(a,t,cost,inspect){
 if(!integer(cost,1,5))return null;
 const dq=t.q-a.q,dr=t.r-a.r;
 if(!integer(Math.abs(dq)+Math.abs(dr),1,1))return null;
 let from={q:t.q,r:t.r};const path=[];
 for(let i=0;i<cost*2;i++){
   const to={q:from.q+dq,r:from.r+dr},status=inspect(from,to);
   if(status==='object')return {path,collision:to};
   if(status!=='open')return null;
   path.push(to);from=to;
 }
 return {path,collision:null};
}
function board({M,b,a,t,sequence,available,dc,add,log,blessing,hurt,modify,dice,testRoll}){
 const hit=a.psiKnock;
 if(!hit||!Number.isSafeInteger(dc)||hit.sequence!==sequence||hit.target!==t.id||hit.q!==t.q||hit.r!==t.r||
    hit.fromQ!==a.q||hit.fromR!==a.r||!a.reaction||!t.hp||t.dead||t.stationary||t.fly||t.grabbedBy||
    t.vines||t.ensnared||!Number.isSafeInteger(t.profile.strSave)||!M.neighbors||!M.height||
    M.height(t)!==M.height(a)||Object.values(b.units).some(u=>!u.dead&&(M.perceives&&u!==a?!M.perceives(b,a,u):u.invisible&&!u.outlined)))return;
 for(let cost=1;cost<=available;cost++){
   const move=route(a,t,cost,(from,to)=>{
     const cell=M.cell(b,to);
     if(!cell||M.height(from)!==M.height(to)||M.occupied(b,to)||
       b.ground?.some(r=>r.cells.includes(to.q+','+to.r)))return;
     if(cell.block&&cell.terrain==='fence')return 'object';
     if(!cell.block&&M.neighbors(from).some(p=>p.q===to.q&&p.r===to.r)&&
       M.sight(b,a,to).visible)return 'open';
   });
   if(!move)continue;
   const {path,collision}=move;
   add('knock-back',t.id,cost,'reaction','Knock Back · '+t.name+' · STR save · '+path.length*5+' ft'+
       (collision?' · Fence impact '+cost+'d6':'')+' · '+cost+' psi · Reaction',()=>{
     delete a.psiKnock;
     const saved=testRoll(b,t,'str',t.profile.strSave,false,t.fatigue>=3).total+blessing(b,t)>=dc;
     if(saved){log(b,t.name+' saves against Knock Back.');return}
     if(path.length)Object.assign(t,path.at(-1));
     log(b,t.name+' pushed '+path.length*5+' feet.');
     if(collision)hurt(b,t,modify(dice(b,a,'knock-back',cost,6),'bludgeoning'),false,a);
   },{impact:collision,steps:path});
 }
}
module.exports={route,board};
