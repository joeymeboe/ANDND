const get=x=>require(require('node:path').resolve(__dirname,'..')+'/campaign/'+x+'.cjs'),C=get('game-runtime').Characters,K=C.house43.creator,d=K.defaults('mystic'),B=get('dm-house-battle43'),E=get('dm-house-events43'),T=get('encounter-turns'),assert=require('node:assert');
const {a,trigger}=get('../private/engine-batch/encounter-fixtures/routes').approach();
a.send(a.offers().find(c=>c.id===trigger));a.choose('confirm');
const base=structuredClone(a.s().play),k=base.actor,p=get('dm-house-sources43').sources().profiles.profiles[base.fight.id];
function make(id){
const s=structuredClone(base),f=s.fight;
let x=K.actor(K.adjust({...d,picks:{...d.picks,'mystic-order':['exorcist'],'mystic-disciplines':[id]}}),k);
for(let level=2;level<=3;level++)x=C.growth.apply(x,{level,picks:C.house43.level(x,level).picks},{level:level-1,queue:[{level,cause:'test'}]});
s.sheets[k]=x;f.bonus=f.used=false;f.effects[k].surprised=false;f.index=f.order.indexOf(k);
return s}
const opts=s=>{let o=[];B.options(s,p,(_,c)=>o.push(c));return o}
for(const mode of ['borrowed-time','twist-of-fate','soul-harvest','soul-grip']){
const s=make(mode.startsWith('soul')?'exp-soul-reaper':'exp-mastery-of-time'),f=s.fight;
const cs=opts(s).filter(c=>c.mode==='exp-'+mode);assert(cs.length,mode);
const c=cs.at(-1);
const before=s.sheets[k].resources.psi;
B.advance(s,f,p,c,[],()=>{});assert.equal(before-s.sheets[k].resources.psi,c.cost)
}
const s=make('exp-mastery-of-time'),f=s.fight;
f.index=f.order.indexOf('enemies');f.reaction={k,protect:k,future:true,i:0,n:0,attacks:1,hits:0,loss:0,cold:0};
const c=opts(s).find(x=>x.action==='future-sight');assert(c);B.advance(s,f,p,c,[],()=>{});console.log('reaction OK')
const ev=make('exp-mastery-of-time');
ev.fight.effects[k].twist=true;
for(const saved of [true,false]){
 const hit={save:'dex',half:true,saved};
 B.hurt(ev,k,6,'force',[],[],hit);
 assert.equal(hit.damage,saved?0:3);
}
