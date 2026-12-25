'use strict';
// Measured temporary interactions. No additions to the walking graph.
const {isDeepStrictEqual:eq}=require('node:util');
const {check}=require('./rules-expansion/record.cjs');
const {Characters:C}=require('./game-runtime.cjs');
const T=require('./dm-house-crossings43.cjs');
const E=require('./dm-house-events43.cjs');
const survey=require('./room-fittings43.cjs');
function capacity(s,k){
  const a=s.sheets[k],v=C.profile(a);
  if(v.size!=='Small'||!['Halfling','Gnome'].includes(a.origin))return false;
  const known=i=>Number.isSafeInteger(i.weightHundredths)&&i.weightHundredths>=0&&
    (!i.contents||i.contents.every(known));
  return a.inventory.every(known)&&!Object.values(s.owners).includes(k)&&
    Number.isSafeInteger(v.loadHundredths)&&v.loadHundredths>=0&&4300+v.loadHundredths<=20000;
}
function bind(x){
  const data=survey.load(),base=x.rules.locations.receiver,stops=x.rules.special.lift.at;
  check(data.edition===x.rules.edition&&stops[0]===base&&stops.length===3);
  const {lift,walls}=data;
  const heat=p=>!!data.heat[p]||x.rules.rooms[p].smoke;
  function seated(s,k){return s.world.rider===k}
  function options(s,push){
    const k=s.actor,m=s.members[k],p=m.place,fixture=lift[p],at=s.world.liftAt||base;
    if(!fixture||m.status!=='alive'||s.ending||s.fight||s.pending)return;
    const label=(mode,key,name)=>push('lift',key,name,'use',mode);
    if(seated(s,k)){
      label('leave',p,'Step out of the lift');
      return;
    }
    if(!E.canSee(s,k)||s.grouped||s.world.returning)return;
    const w=T.other(k),other=s.members[w];
    if(p===at&&!s.world.rider&&eq(m.position,fixture.at)&&m.facts.includes('squeeze')&&capacity(s,k)&&
        other.status==='alive'&&other.place===base){
      label('board',p,'Get into the lift');
    }
    if(p!==base||!m.facts.includes('lift')||!m.position||
      fixture.at.reduce((n,q,i)=>n+Math.abs(m.position[i]-q),0)>1)return;
    if(!s.world.rider){
      if(at!==base&&!eq(m.position,fixture.at)&&!eq(other.position,fixture.at))label('recall',base,'Lower the empty lift');
      return;
    }
    if(!seated(s,w)||other.status!=='alive'||other.place!==at||!eq(other.position,lift[at].at)||!capacity(s,w))return;
    for(const [i,dest] of stops.entries()){
      if(at===dest||eq(m.position,lift[dest].at))continue;
      const title=dest===base?'receiver':'upper stop '+i;
      label('move',dest,'Move lift to '+title);
    }
  }
  function operate(s,c,rows){
    let valid=false;
    options(s,(op,key,label,verb,mode)=>{if(c.op===op&&c.key===key&&c.mode===mode)valid=true});
    check(valid);
    const k=s.actor,m=s.members[k],w=T.other(k);
    if(c.mode==='leave'||c.mode==='board'){
      const board=c.mode==='board';
      s.world.rider=board?k:null;
      E.effect(rows,'lift.'+c.mode,k,T.here(s,m.place),s.sheets[k].name+(board?' boards the lift.':' steps out of the lift.'));
    }else{
      s.world.liftAt=c.key;
      if(c.mode==='recall'){
        E.effect(rows,'lift.recall',k,T.here(s,base),'The empty lift returns.');
        return;
      }
      const rider=s.members[w];
      T.locate(rider,c.key,lift[c.key].at,null);rider.last=null;
      rider.steps++;s.crossings++;
      E.effect(rows,'lift.operate',k,[k],'The pulley comes to a stop.');
      E.effect(rows,'lift.arrive',w,[w],'The lift stops. You can step out.');
    }
  }
  function spans(p){
    return walls.flatMap(v=>v.a===p?[v]:v.b===p?[{id:v.id,a:p,b:v.a,at:v.landing,landing:v.at}]:[]);
  }
  return {revision:data.revision,heat,options,operate,seated,spans};
}
module.exports={bind,capacity};
