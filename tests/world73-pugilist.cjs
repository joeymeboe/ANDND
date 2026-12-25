'use strict';
// New creator sheets, production combat and replay. The small, disposable
// encounter fixes attack and damage bands so the response windows are testable.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const party=require('../game/party73.js'),combat=require('../game/expedition65/combat.js');
const {compile}=require('../campaign/compiler64/index.cjs'),{create}=require('../game/pack-adventure66.js');
const P=require('../game/party73-pugilist.js');
function roster(club='sweet-science',level=5,triple=false){
 const draft=K.defaults('pugilist'),choices=[];
 let sheet=K.actor(draft,'hero');
 for(let n=2;n<=5;n++){
   const {picks}=C.growth.options(sheet,n,{'growth-subclass':[club]});
   const step={level:n,picks};choices.push(step);
   sheet=C.growth.apply(sheet,step,{level:n-1,queue:[{level:n,actor:'hero',cause:'fixture'}]});
 }
 const fixture={...C,growth:{...C.growth,apply(a,step){
   return C.growth.apply(a,step,{level:a.level,queue:[{level:step.level,actor:a.id,cause:'fixture'}]});
 }}};
 Object.assign(globalThis,{Characters:fixture,Combat65:combat,OptionalRules:require('../game/optional-rules.js')});
 try{return party.profiles({...draft,ally:K.defaults('fighter')},{v:1,values:{tripleMoxie:triple}},{hero:choices},level)}
 finally{for(const k of ['Characters','Combat65','OptionalRules'])delete globalThis[k]}
}
function arena(damage='1d4',level=5){
 const marks=Array.from({length:5-level},(_,i)=>'Inspect trial'+i+' 0,1 | Test '+i+' | Earn another level.');
 const pack=compile(['Adventure spar | Sparring','Start court','Room court 1,1 | Court | Wind rocks the torches.',
   '....','....','....',...marks,'Fight bout 2,1 40 11 15 '+damage+' | Guard | The guard steps forward.',
   'Goal 3,2 | Leave the court | bout'].join('\n'));
 if(marks.length){
   const {pin,verify}=require('../campaign/compiler64/verify.cjs');
   pack.milestones=pack.events.map((e,i)=>({after:e.id,source:e.source,level:level+i+1}));
   pack.revision=pin(pack);verify(pack);
 }
 return create(pack);
}
const light=arena(),heavy=arena('2d10+15'),team=roster();
const ids=(r,s)=>r.view(s).actions.map(c=>c.id);
const act=(r,s,id)=>{
 assert(ids(r,s).includes(id),'missing '+id+' in '+ids(r,s));
 const next=r.act(s,id);
 assert.equal(JSON.stringify(r.restore(JSON.stringify(r.save(next)))),JSON.stringify(next));
 return next;
};
const start=(r,party=team,seed=1)=>act(r,r.start({seed,party}),'bout');
const report={};
const turn=(r=light,team0=team)=>act(r,start(r,team0,2),'end');
const follow=(s,cmd)=>act(light,s,cmd);
const punch=start(light);
assert.deepEqual(ids(light,punch),['pug-counter','decline-pug-counter']);
assert.throws(()=>light.act(punch,'end'));
assert.equal(punch.actors[0].hp,38);
const free=follow(punch,'decline-pug-counter');
assert.equal(free.actors[0].resources.moxie,3);
assert.equal(free.actors[0].hp,37);
const cross=follow(punch,'pug-counter');
assert.equal(cross.actors[0].resources.moxie,1);assert.equal(cross.actors[0].hp,38);
assert(!cross.actors[0].reaction);
assert.deepEqual(ids(light,cross),['pug-riposte','decline-pug-riposte']);
assert.throws(()=>light.act(cross,'pug-counter'));
const returned=follow(cross,'pug-riposte');
assert.equal(returned.actors[2].hp,31);
assert.equal(returned.active,'ally');
assert.equal(follow(cross,'decline-pug-riposte').actors[2].hp,40);
assert(!P.canCounter(cross.actors[0],4,true));assert(!P.canCounter(punch.actors[0],4,false));
report.sweetScience={damageAvoided:1,spent:2,optionalReturnDamage:9,repeatRejected:true};
const big=start(heavy);
const partial=act(heavy,big,'pug-counter');
assert.equal(partial.actors[0].hp,35);assert(!partial.foreseen);
const bloodied=act(heavy,big,'decline-pug-counter');
assert.equal(bloodied.actors[0].hp,18);
assert.deepEqual(ids(heavy,bloodied),['pug-bloodied','decline-pug-bloodied']);
const no=act(heavy,bloodied,'decline-pug-bloodied'),yes=act(heavy,bloodied,'pug-bloodied');
assert.equal(no.actors[0].resources['bloodied-but-unbowed'],1);
assert(!no.actors[0].tempHp);assert.equal(yes.actors[0].resources['bloodied-but-unbowed'],0);
assert.equal(yes.actors[0].tempHp,7);assert.equal(yes.actors[0].hp,18);
assert.equal(yes.rng,bloodied.rng);assert.throws(()=>heavy.act(yes,'pug-bloodied'));
const boosted=roster('sweet-science',5,true);
const spent=act(heavy,turn(heavy,boosted),'pug-dash-moxie');assert.equal(spent.actors[0].resources.moxie,8);
const depleted=act(heavy,act(heavy,spent,'end'),'decline-pug-counter');
assert.equal(depleted.foreseen.pug,'bloodied');
const restored=act(heavy,depleted,'pug-bloodied');
assert.equal(restored.actors[0].resources.moxie,9);
party.recover(restored.actors[0],false);assert.equal(restored.actors[0].resources['bloodied-but-unbowed'],1);
report.bloodied={eligible:true,restored:9,temporary:7,declineFree:true,shortRest:true};
const active=turn(),deep=follow(active,'pug-dig'),hero=deep.actors[0];
assert.equal(hero.pugilist.deep,60);assert(!hero.bonus&&hero.resources.moxie===3);
assert.throws(()=>light.act(deep,'pug-dig'));
assert(!P.resists(hero,'cold'));
for(const type of ['piercing','slashing','bludgeoning']){
 const s=structuredClone(deep),a=s.actors[0];combat.damage(s,a,7,type);assert.equal(a.hp,35);
}
combat.damage(deep,hero,7,'cold');assert.equal(hero.hp,31);
deep.clock+=59;combat.expire(deep);assert.equal(hero.pugilist.deep,1);
deep.clock++;combat.expire(deep);combat.expire(deep);
assert.equal(hero.pugilist.deep,0);assert.equal(hero.pugilist.exhaustion,1);
party.recover(hero,false);assert(P.tired(hero,1));combat.rest(hero);assert(!P.tired(hero,1));
const dash=follow(active,'pug-dash-moxie');
assert.equal(dash.actors[0].move,active.actors[0].move+6);assert.equal(dash.actors[0].resources.moxie,2);
assert.deepEqual(follow(active,'pug-drive-moxie:foe').actors[2].at,[3,1]);
assert(follow(active,'pug-shove-moxie:foe').actors[2].prone);
report.digDeep={resisted:3,coldUnchanged:true,expirySeconds:60,exhaustionOnce:true,stickAndMove:['dash','push','shove']};
for(const level of [1,2,3,4,5]){
 const r=roster('sweet-science',level),reader=arena('1d4',level),s=turn(reader,r),a=s.actors[0];
 assert.equal(ids(reader,s).includes('pug-dig'),level>=4);
 assert.equal(!!P.canCounter(a,5,true),level>=3);
 assert.equal(ids(reader,s).includes('pug-dash-moxie'),level>=2);
 assert.equal(ids(reader,s).includes('haymaker:foe'),level>=5);
}
const legacy=structuredClone(team);delete legacy[0].sheet.pugilist;
const old=start(light,legacy);
assert(!old.actors[0].pugilist&&!old.foreseen);
assert(!ids(light,turn(light,legacy)).some(id=>id.startsWith('pug-')));
report.gates={levels:[1,2,3,4,5],legacyOptOut:true};
const next=s=>follow(follow(s,'end'),'end');
const arenaTurn=turn(light,roster('arena-royale'));
assert(!ids(light,arenaTurn).includes('pug-brace-persona'));
const persona=next(follow(arenaTurn,'pug-persona'));
const brace=follow(persona,'pug-brace-persona');
assert(!!brace.actors[0].tempHp);assert.equal(brace.actors[0].resources.moxie,3);
assert.equal(brace.actors[0].resources.persona,persona.actors[0].resources.persona-1);
const dread=next(follow(turn(light,roster('hand-of-dread')),'pug-dread'));
assert.equal(dread.actors[0].pugilist.dread,54);
const first=follow(dread,'attack:foe');
assert(ids(light,first).includes('pug-retry:foe'));
const retry=follow(first,'pug-retry:foe');
assert(!ids(light,retry).includes('pug-retry:foe'));
assert.equal(follow(first,'pug-three:foe').actors[0].resources.moxie,1);
const detective=roster('bloodhound-bruisers');
assert(P.initiative(detective[0])&&!P.initiative(team[0]));
const salty=turn(light,roster('piss-and-vinegar'));
assert(follow(salty,'pug-salute:foe').log.some(row=>row.includes('WIS save')));
report.clubs={personaSpend:true,everVigilant:true,saluteSave:true,dreadHand:true};
const dir=path.join(__dirname,'../evidence/production/world73/land');
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(dir+'/pugilist.json',JSON.stringify(report,null,2)+'\n');
console.log('Pugilist imported combat and replay',report);
