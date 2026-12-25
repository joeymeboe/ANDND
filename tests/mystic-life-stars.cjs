const get=x=>require(require('node:path').resolve(__dirname,'..')+'/campaign/'+x+'.cjs'),C=get('game-runtime').Characters,K=C.house43.creator,d=K.defaults('mystic'),B=get('dm-house-battle43'),E=get('dm-house-events43'),T=get('encounter-turns'),assert=require('node:assert');
const {a,trigger}=get('../private/engine-batch/encounter-fixtures/routes').approach();
a.send(a.offers().find(c=>c.id===trigger));a.choose('confirm');
const base=structuredClone(a.s().play),k=base.actor,p=get('dm-house-sources43').sources().profiles.profiles[base.fight.id];
function make(id){
const s=structuredClone(base),f=s.fight;
let x=K.actor(K.adjust({...d,picks:{...d.picks,'mystic-order':['exorcist'],'mystic-disciplines':[id]}}),k);
for(let level=2;level<=5;level++)x=C.growth.apply(x,{level,picks:C.house43.level(x,level).picks},{level:level-1,queue:[{level,cause:'fixture',actor:k}]});
s.sheets[k]=x;f.bonus=f.used=false;f.effects[k].surprised=false;f.index=f.order.indexOf(k);
return s}
const opts=s=>{let o=[];B.options(s,p,(_,c)=>o.push(c));return o}
for(const [discipline,modes] of [['life-and-death',['energy-drain','vitality-transfer','energy-burst-positive','energy-burst-negative']],['stars',['astral-mote','moonlight','solar-flare']]]){
 const id='exp-mastery-of-'+discipline,base=make(id);
 for(const mode of modes){
  const s=structuredClone(base),f=s.fight;
  const cs=opts(s).filter(c=>c.mode==='exp-'+mode);
  assert(cs.length,mode);
  const c=cs.at(-1),before=s.sheets[k].resources.psi;
  B.advance(s,f,p,c,[],()=>{});
  assert.equal(before-s.sheets[k].resources.psi,c.cost);
  console.log(mode,c.cost);
  if(mode==="energy-drain"){
   f.used=false;f.bonus=false;s.sheets[k].resources.psi=0;
   const repeat=opts(s).find(q=>q.mode==="exp-repeat-energy-drain");assert(repeat);
   B.advance(s,f,p,repeat,[],()=>{});assert.equal(s.sheets[k].resources.psi,0);
  }
 }
}
