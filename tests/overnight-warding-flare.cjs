'use strict';
// No authored names, coordinates or campaign records leave this fixture.
const assert=require('node:assert/strict');
const {isDeepStrictEqual:eq}=require('node:util');
const G=require('../campaign/room-geometry43.cjs'),geo=G.load(G.full),pr=G.proximity();
const B=require('../campaign/dm-house-battle43.cjs'),E=require('../campaign/dm-house-events43.cjs');
const C=require('../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const S=require('../campaign/dm-house-sources43.cjs'),facts=Object.values(S.perception(S.sources().profiles));
const flare='warding-flare',copy=x=>JSON.parse(JSON.stringify(x));
function edge(){
 for(const rec of Object.values(pr.records))if(!rec.hold)
 for(const {at,place,onSurface,role} of rec.marks){
   const g=geo.places[place];
   if(!onSurface||role!=='printed-X'||g?.status!=='measured')continue;
   const dest=g.cells.find(c=>!c.solid&&eq(c.at,at));
   const start=g.cells.find(c=>!c.solid&&dest?.neighbors.some(n=>eq(c.at,n))&&c.neighbors.some(n=>eq(n,at))&&
     at[0]===c.at[0]&&Math.abs(at[1]-c.at[1])+Math.abs(at[2]-c.at[2])===1);
   const neighbor=g.cells.find(c=>!c.solid&&start&&!eq(c.at,at)&&start.neighbors.some(n=>eq(c.at,n))&&c.neighbors.some(n=>eq(n,start.at)));
   if(neighbor)return {place,from:start.at,to:at,adj:neighbor.at};
 }
 throw Error('no measured edge');
}
const {place,from,to,adj}=edge();
function start(k){
 const d=K.defaults('cleric');d.picks['class-subclass']=['light'];
 const a=K.adjust({...d,origin:'Dwarf',name:'Ash'}),b={...K.defaults('wizard'),name:'Elm'},t=k==='hero'?'ally':'hero';
 const pair=k==='hero'?K.party(a,b):K.party(b,a);
 C.house43.checkParty(pair);
 const s=E.start({inventory:{entry:'road'}},{play:'c'.repeat(32),seed:0,partyBuild:pair});
 Object.assign(s.members[k],{place,position:from});Object.assign(s.members[t],{place,position:adj});
 s.actor=k;s.fight={place,party:[k,t],order:['enemies',t,k],index:0,round:1,hp:[100],origins:[to],
   effects:{hero:{},ally:{}},used:false,bonus:false};
 return s;
}
function picks(s,p){
 const list=[];B.options(s,p,(op,key)=>list.push(key));return list;
}
function run(s,p,cmd=null){
 const out=copy(s);B.advance(out,out.fight,p,cmd,[]);return out;
}
module.exports={edge};
if(require.main===module)for(const k of ['hero','ally']){
 const s=start(k),p={label:'Fixture',attack:-50,damage:[1,4,0],multi:1,blindImmune:false,immune:[],resist:[]};
 for(const {blindImmune} of facts)assert.equal(!!run(s,{...p,blindImmune}).fight.reaction?.flare,!blindImmune);
 const pending=run(s,p);
 assert.equal(pending.dice,s.dice);
 assert.deepEqual(picks(pending,p),[{action:flare,key:k},{action:'decline',key:k}]);
 const [use,skip]=picks(pending,p),accept=run(pending,p,use),pass=run(pending,p,skip);
 assert.deepEqual(accept,run(copy(pending),p,use));
 assert.equal(accept.dice-s.dice,2);assert.equal(pass.dice-s.dice,1);
 assert.equal(accept.sheets[k].resources[flare],s.sheets[k].resources[flare]-1);
 assert.equal(pass.sheets[k].resources[flare],s.sheets[k].resources[flare]);
 assert.equal(accept.fight.effects[k].reacted,true);assert.throws(()=>run(accept,p,use));
 assert.throws(()=>run(pending,{...p,blindImmune:true},use));
 assert(!run(s,{...p,blindImmune:undefined}).fight.reaction);
 for(const edit of [x=>x.world.smoke=[place],x=>x.sheets[k].resources[flare]=0,x=>x.fight.effects[k].reacted=true,
    x=>x.fight.effects[k].surprised=true,x=>delete x.fight.origins]){
   const denied=copy(s);edit(denied);assert(!run(denied,p).fight.reaction?.flare);
   const stale=copy(pending);edit(stale);assert.throws(()=>run(stale,p,use));
 }
 const multi={...p,multi:2},r=run(s,multi),decline=run(r,multi,skip);
 assert.equal(decline.fight.reaction.n,1);
 assert.equal(run(decline,multi,use).dice-s.dice,3);
 assert.equal(run(r,multi,use).dice-s.dice,3);
}
if(require.main===module)console.log('PASS both seats, 12 susceptibility profiles, timing, cost, refusal, cold replay and multiattack.');
