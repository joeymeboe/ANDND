'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {earned}=require('./dm-spell-earned.cjs');
const {pilot,library}=require('./spell-engine/pilot.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const cold=x=>JSON.parse(JSON.stringify(x)),point=q=>({q,r:0,z:0});
const cache=new Map();
function view(s){
  return {revision:s.revision,entities:Object.entries(s.units).map(([id,u])=>({id,position:u.position,kind:'creature',
    team:id==='guardian'?'enemy':'ally'})),cells:s.places.room.cells,
    known:(_,id)=>!s.units[id].hidden,knownPoint:()=>true,
    ray:(a,b,k)=>({visible:!s.blocked&&!s.units[k]?.hidden,clear:!s.blocked,cover:s.blocked?Infinity:0})};
}
function setup(h,actor='hero',rank=h.level,context='board'){
  const {state:s,choice,other}=pilot(actor),id=h.id;
  const cacheKey=[id,actor].join('/');
  if(!cache.has(cacheKey))cache.set(cacheKey,earned(actor,id).caster);
  s.casters[actor]={...cold(cache.get(cacheKey)),components:{items:[{id:'pouch',type:'components',
    owner:actor,quantity:1}],focusTypes:[],armorProficient:true,canSpeak:true,freeHands:1}};
  const cells=Array.from({length:32},(_,i)=>point(i)),links=[];
  for(let i=1;i<cells.length;i++)for(const [from,to] of [[i,i-1],[i-1,i]])
    links.push({from:point(from),to:point(to),feet:5,walk:true,spread:true});
  Object.assign(s,{sceneStamp:'public-room',turnSerial:2,context,walls:{},places:{room:{authorized:true,cells,links}}});
  for(const [k,n] of [[actor,0],[other,7],['guardian',10]])Object.assign(s.units[k],{
    hp:120,maxHp:120,saves:{int:0,con:0},position:point(n),place:'room',scores:{int:10}
  });
  const q={...choice,id,rank,targets:[other]};
  const engine=create(library,view,[h]);
  s.localChoice={token:'opaque',actor,rank,spell:id,revision:q.revision,reviewed:true,stamp:s.sceneStamp};
  return {s,q,engine,actor,other};
}
function paid(f,die=n=>n===20?1:3){
  const {s,q,engine,actor}=f,copy=cold(s),before=s.casters[actor],key='slot-'+q.rank;
  const quote=engine.quote(s,q);
  const take=(input,cmd,approval)=>engine.commit(input,cmd,approval,null,die);
  const out=take(s,q,quote);
  assert.deepEqual(out,take(cold(s),cold(q),cold(quote)));
  assert.deepEqual(s,copy);
  assert.equal(out.casters[actor].pools[key].remaining,before.pools[key].remaining-1);
  assert.equal(out.last.local.id,q.id);
  assert.throws(()=>take(out,q,quote));
  return out;
}
function run(h,build,test,edges){
  const outputs=[];
  for(const actor of ['hero','ally'])for(const context of ['board','field','room'])
    for(let rank=h.level;rank<=7;rank++){
      const f=setup(h,actor,rank,context);build(f);
      const out=paid(f);test(f,out);
      outputs.push({actor,context,rank,draws:out.last.rolls.length,
        digest:createHash('sha256').update(JSON.stringify(out)).digest('hex')});
    }
  edges();
  console.log(JSON.stringify({id:h.id,outputs}));
}
module.exports={assert,point,view,setup,run,paid,cold};
