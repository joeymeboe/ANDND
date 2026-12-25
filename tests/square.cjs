// Public controls only. Expected values are counted from the original 6 x 6
// quay and the written 2014 rules subset, independent of the runtime adapter.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {test}=require('node:test'),assert=require('node:assert/strict');
const doc=require('../campaign/square.json');
const names=['spell-data','spell-practice','characters','tactics-map','tactics','square-map','square'];
const program=new vm.Script(names.map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;')+
  ';({S:Square,M:SquareMap,T:createTactics,H:TacticsMap,C:Characters})');
const {S,M,T,H,C}=program.runInNewContext({});
const copy=x=>JSON.parse(JSON.stringify(x)),eq=(a,b)=>assert.deepEqual(copy(a),copy(b));
const c=(q,r)=>({q,r});
const go=id=>({kind:'passage',id}),move=(q,r)=>({kind:'step',cell:c(q,r)});
const finish={kind:'finish'},join={kind:'join'},wait={kind:'wait'},engage={kind:'engage'};
const sample=()=>S.create(doc);
function alter(fn){const d=copy(doc);fn(d);return d}
function send(d,s,...steps){return steps.reduce((old,choice)=>S.step(d,old,choice),s)}
test('two-axis registration, floor dimensions, scale, version and template guard',()=>{
 const m=S.map(doc),g=m.get('yard'),s=sample();
 assert.equal(g.cells.length,36);assert.equal(g.cells.filter(v=>!v.block).length,32);
 for(const f of doc.floors){
   const z=m.get(f.id);
   assert.equal(z.measurement.residual,0);
   for(const [q,r] of [[0,0],[z.columns-1,z.rows-1]]){
     const x=(q+.5)*z.measurement.pixelWidth,y=(r+.5)*z.measurement.pixelHeight;
     assert.equal(x,48*q+24);assert.equal(y,48*r+24);
     assert.equal(Math.floor(x/48),q);assert.equal(Math.floor(y/48),r);
   }
 }
 const bad=[
   x=>x.feet=10,x=>x.startLevel=2,x=>x.floors[0].scale=null,x=>x.floors[0].scale.y[1]+=4,
   x=>x.floors[1].scale.x[2]=5,x=>x.floors[0].rows[1]='no',x=>x.floors[0].name='<div>',
   x=>x.start.hero=x.start.ally,x=>x.start.hero=[1,4],x=>x.start.hero=[2.3,4],
   x=>x.floors[0].links[0].back='descend',x=>x.floors[1].links[0].to='gone',
   x=>x.floors[0].links[0].from=[2,2],x=>x.encounter.template='unknown',
   x=>x.encounter.at=x.start.ally,x=>x.encounter.effects={victory:'one'},x=>x.item.floor='absent',
   x=>x.floors[0].links[0].code='not an action'
 ];
 for(const fail of bad)assert.throws(()=>S.map(alter(fail)));
 assert.throws(()=>S.validate(alter(x=>x.revision++),s));
 assert.throws(()=>m.adapter(s).get('room',1));assert.throws(()=>m.adapter(s).get('yard',2));
 assert.equal(H.get('yard').cells.length,39);
 assert.equal(H.get('gate').cells.length,39);
});
test('5-foot rows, columns, ordinary diagonals and doubled rough terrain, no corner cutting',()=>{
 const s=sample(),v=S.view(S.map(doc),s),g=v.grid,b={units:v.units};
 assert.equal(g.distance(c(0,0),c(5,0)),25);
 assert.equal(g.distance(c(0,0),c(0,5)),25);
 assert.equal(g.distance(c(1,2),c(4,5)),15);
 assert.equal(H.distance(c(1,2),c(4,5)),30);
 assert.equal(g.stepCost(b,'hero',c(3,3)),10);
 assert.equal(g.stepCost(b,'hero',c(3,5)),10);
 assert.equal(g.route(b,'hero',c(3,4)).cost,5);
 assert.equal(g.route(b,'hero',c(2,2)).cost,15);
 assert.equal(g.route(b,'hero',c(1,5)).cost,5);
 assert.equal(g.route(b,'hero',c(1,4)),null);
 assert.equal(g.route(b,'hero',c(3,1)),null);
 assert(!g.neighbors(c(2,5)).some(p=>M.same(p,c(1,4))));
 assert(!g.neighbors(c(2,4)).some(p=>M.same(p,c(1,3))));
 assert.throws(()=>send(doc,s,move(1,4)));
 let pairs=0;
 for(const a of g.cells.filter(c=>!c.block)){
   const u={hero:{...a,id:'hero',hp:1,cls:'wizard'}},world={units:u};
   const paths=g.paths(world,'hero');
   for(const q of g.cells.filter(x=>!x.block)){
     const result=paths.get(M.key(q));
     let cost=0,from=a;
     for(const p of result.path){
       assert(g.neighbors(from).some(k=>M.same(k,p)));cost+=g.stepCost(world,'hero',p);from=p;
     }
     assert.equal(cost,result.cost);assert(M.same(from,q));pairs++;
   }
 }
 assert.equal(pairs,1024);
});
test('sight, cover and sound change independently. No stale rays after a revision',()=>{
 const a=S.map(doc).get('yard'),b={units:{}};
 assert.equal(a.sight(b,c(0,4),c(2,4)).visible,false);
 assert.equal(a.sight(b,c(2,4),c(0,4)).visible,false);
 assert.equal(a.sound(c(0,4),c(2,4),20),true);
 assert.equal(a.sound(c(0,4),c(2,4),15),false);
 assert.equal(a.sight(b,c(0,2),c(2,2)).cover,2);
 assert.equal(a.sight(b,c(3,3),c(5,3)).cover,5);
 const d=alter(x=>{x.revision++;x.floors[0].rows[4]='......'});
 const g=S.map(d).get('yard');
 assert.equal(g.sight(b,c(0,4),c(2,4)).cover,0);
 const actor={...c(0,4),id:'hero',hp:1,cls:'fighter'};
 assert.equal(g.route({units:{hero:actor}},'hero',c(2,4)).cost,10);
 assert(a.route({units:{hero:actor}},'hero',c(2,4)).cost>10);
 const r=send(d,S.create(d),engage);
 assert.equal(r.battle.mapVersion,2);S.validate(d,r);
});
test('directed passages, both sizes, wait, rejoin, manual landing, Stop and interrupted crossing',()=>{
 for(const [out,back,name,q,r] of [['enter','leave','room',0,1],['ascend','descend','roof',5,4]]){
   for(const solo of [false,true]){
     const s=solo?send(doc,sample(),wait):sample();
     const walking=send(doc,s,go(out));assert.equal(walking.arrivals,0);
     assert.equal(send(doc,walking,{kind:'stop'}).floor,'yard');
     const arrived=send(doc,walking,finish),cold=send(copy(doc),copy(walking),finish);
     eq(arrived,cold);assert.equal(arrived.floor,name);assert.equal(arrived.arrivals,1);
     assert.equal(Object.keys(arrived.positions).length,solo?1:2);
     if(!solo)assert(!M.same(arrived.positions.hero,arrived.positions.ally));
     else assert.equal(arrived.waiting.floor,'yard');
     const returned=send(doc,arrived,go(back));
     eq(returned.positions.hero,c(q,r));assert.equal(returned.arrivals,2);
     if(solo)eq(send(doc,returned,join).positions.ally,c(3,5));
     const manual=send(doc,s,{kind:'walk',cell:c(q,r)},finish);
     assert.equal(manual.floor,'yard');assert.equal(manual.arrivals,0);
     eq(send(doc,manual,go(out)).positions,arrived.positions);
     assert.throws(()=>send(doc,arrived,finish));
   }
 }
});
test('locked, hidden, disabled and full landings leave state unchanged. No duplicate prop',()=>{
 for(const prop of ['hidden','disabled','locked']){
   const d=alter(x=>x.floors[1].links[0][prop]=true);
   const i=send(d,S.create(d),go('enter'),finish),old=copy(i);
   assert.equal(S.view(S.map(d),i).links.length,prop==='locked'?1:0);
   assert.throws(()=>send(d,i,go('leave')));eq(i,old);
 }
 const d=alter(x=>x.floors[1].rows=['####','#.#.','####','####']);
 assert.throws(()=>send(d,S.create(d),go('enter')));
 let z=send(doc,sample(),go('enter'),finish,{kind:'close',id:'leave'},{kind:'take'});
 if(z.walk)z=send(doc,z,finish);
 assert.equal(z.itemOwner,'hero');assert(!z.doors.length);assert(!S.view(S.map(doc),z).item);
 assert.throws(()=>send(doc,z,{kind:'take'}));
 const fake=copy(z);fake.itemOwner='ally';assert.throws(()=>S.validate(copy(doc),fake));
});
const act=(action,opts={})=>({kind:'act',aim:{action,...opts}});
function drive(d,seed,cls,weak=false,withdraw=true,advance=false){
 let s=S.create(d,seed,cls),reactions=0,turns=new Set(),tied=false,slams=0;
 if(advance)s=send(d,s,move(2,4),{kind:'select',actorId:'ally'},move(3,4));
 const pre=copy(s);
 s=send(d,s,engage);
 if(s.walk)s=send(d,s,finish);
 assert.equal(s.battle.rolls.filter(x=>x.kind==='initiative').length,3);
 if(d.encounter.template==='dire-wolf')eq(s.positions,pre.positions);
 for(let j=0;j<120&&s.battle;j++){
   const b=s.battle,grid=S.map(d).adapter(s),t=T(grid),actorId=t.owner(b);
   const a=b.units[b.active],enemy=b.units.guardian;
   let intent;
   if(b.pending?.kind==='tie'){tied=true;intent={kind:'tie',target:'hero'}}
   else if(b.pending){reactions++;intent={kind:'react',accept:!weak}}
   else if(M.enemy(a)||!a.hp)intent={kind:'auto'};
   else if(withdraw&&reactions){intent=act('withdraw');withdraw=false}
   else if(weak)intent=act('end');
   else if(a.prone&&a.move)intent=act('stand');
   else if((a.action||a.extra)&&grid.distance(a,enemy)===5&&a.cls==='fighter')intent=act('strike',{target:enemy.id});
   else if(a.action&&grid.sight(b,a,enemy).visible&&a.cls==='wizard'){
     const slot=a.slots.findLastIndex(n=>n>0)+1;
     intent=slot?act('magic-missile',{slot,targets:[enemy.id]}):act('fire-bolt',{slot:0,target:enemy.id});
   }
   if(!intent&&a.move&&a.action){
     const choices=[...grid.paths(b,a.id).values()].filter(p=>p.cost&&p.cost<=a.move&&!grid.occupied(b,p.at))
       .sort((p,q)=>grid.distance(p.at,enemy)-grid.distance(q.at,enemy)||p.cost-q.cost);
     if(choices.length&&grid.distance(choices[0].at,enemy)<grid.distance(a,enemy))intent=act('move',{cell:choices[0].at});
   }
   intent??=act('end');
   const cmd={kind:'tactic',actorId,intent,revision:s.revision},old=copy(s);
   turns.add(actorId);
   s=send(d,s,cmd);
   assert.throws(()=>send(d,s,cmd));
   eq(s,send(copy(d),old,cmd));eq(old.battle,b);
   if(s.battle){
     for(const id of s.members)eq(s.positions[id],M.pos(s.battle.units[id]));
     slams=Math.max(slams,s.battle.rolls.filter(x=>x.kind==='attack'&&x.actorId==='guardian'&&x.command===2).length);
   }
   if(s.outcome==='withdrawal'){
     const withdrawn=copy(s);
     s=send(d,s,engage);if(s.walk)s=send(d,s,finish);
     eq(s.actors,withdrawn.actors);eq(s.foe,withdrawn.foe);
     assert.equal(s.encounters,2);
   }
 }
 assert.equal(s.battle,null);
 assert.equal(s.effects.length,s.encounters);
 assert.throws(()=>send(d,s,engage));
 S.validate(copy(d),copy(s));return {s,reactions,turns,tied,slams};
}
test('two controllable turns, tie, effect once, exact cells, replay, stale duplicate, recovery, defeat',()=>{
 const a=drive(doc,2026,'fighter',false,false,true);
 assert(a.tied);assert.equal(a.s.outcome,'victory');assert(a.turns.has('hero')&&a.turns.has('ally'));
 const b=drive(doc,3,'wizard');assert(b.reactions>0);
 eq(b.s.effects.map(x=>x.outcome),['withdrawal','victory']);
 assert.equal(drive(doc,1,'wizard',true,false).s.outcome,'defeat');
});
test('Construct loads its own profile, reactions and multiattack. No creature substitution',()=>{
 const d=alter(x=>x.encounter.template='animated-armor');
 const a=drive(d,3,'wizard');assert.equal(a.s.outcome,'victory');
 assert(a.reactions>0);
 const b=drive(d,1,'fighter',true,false);assert.equal(b.s.outcome,'defeat');
});
test('an opaque barrier hides the foe and rejects engagement before initiative',()=>{
 const d=alter(d=>{d.floors[0].rows[2]='######'});
 const m=S.map(d),s=S.create(d);
 assert.equal(S.view(m,s).units.guardian,undefined);
 assert.throws(()=>S.step(d,s,engage));
 assert.equal(s.encounters,0);
 const t=alter(d=>d.floors[0].links[0].hidden=true);
 assert(!S.view(S.map(t),S.create(t)).links.some(x=>x.id==='enter'));
});
test('level 1 uses a single attack, scaled cantrips and resumable two-slam reaction',()=>{
 const d=alter(x=>{x.startLevel=1;x.encounter.template='animated-armor';x.encounter.at=[2,4]});
 const start=(cls,seed)=>S.step(d,S.create(d,seed,cls),engage);
 const tactic=(s,intent)=>S.step(d,s,{kind:'tactic',actorId:s.battle.pending?.actorId||s.battle.active,intent});
 const fighter=start('fighter',8),unit=fighter.battle.units.hero,foe=fighter.battle.units.guardian;
 eq([unit.maxHp,unit.profile.ac,unit.profile.attack,unit.profile.crit,unit.potions],[12,19,5,20,0]);
 eq([foe.maxHp,foe.profile.ac,foe.profile.attack,foe.profile.speed],[33,18,4,5]);
 assert.throws(()=>tactic(fighter,act('surge')));
 const after=tactic(fighter,act('strike',{target:'guardian'}));
 assert.equal(after.battle.units.hero.extra,0);assert.throws(()=>tactic(after,act('strike',{target:'guardian'})));
 const wizard=start('wizard',8),u=wizard.battle.units.hero;
 eq([u.maxHp,u.profile.ac,u.profile.spellAttack,u.profile.dc,u.slots,u.potions],[8,12,5,13,[2,0,0],0]);
 const fire=tactic(wizard,act('fire-bolt',{slot:0,target:'guardian'}));
 const rolled=fire.battle.rolls.filter(k=>k.kind==='fire-bolt'&&k.sides===10);
 eq(rolled.map(k=>k.value),[7]);assert.equal(fire.foe.hp,26);
 const prompt=tactic(start('wizard',1),{kind:'auto'});
 assert.equal(prompt.battle.pending.kind,'shield');
 const saved=copy(prompt),react={kind:'react',accept:true};
 const shield=tactic(prompt,react),cold=tactic(saved,react);
 eq(shield,cold);assert.equal(shield.actors.hero.slots[0],1);
 assert.equal(shield.battle.rolls.filter(k=>k.kind==='attack'&&k.actorId==='guardian').length,2);
 assert.throws(()=>tactic(shield,react));
 assert.equal(S.validate(copy(d),copy(shield)).battle.seed,shield.seed);
});
test('measured encounter gates a delayed return, survives repeated crossing and refuses forged victory',async()=>{
 const {Area:A,AreaPlay:P,AreaStore:V,Square,disk}=require('./area-lib.cjs');
 const x={format:1,campaign:'wind',area:'relay',revision:1,rules:'5e-2014',title:'Harbor bell',entry:'market',
   places:[{id:'market',name:'Market',text:'The harbor lies to the east.'},{id:'gate',name:'Gate',text:'Watch the gate.'}],
   routes:[{id:'path',from:'market',to:'gate',label:'Walk east',back:'Walk west'}],items:[],clock:null,people:[],
   facts:[{id:'safe',text:'The harbor gate is clear.',knows:[]},{id:'result',text:'The market reopens.',knows:[]}],
   events:[{id:'return',on:'reveal',at:'market',label:'See the market reopen',fact:'result',needs:['safe']}],
   encounter:{at:'gate',label:'Patrol',map:doc,victoryFact:'safe'}};
 const a=A.read(A.pack(x));
 const altered=copy(x);altered.routes[0].needs=['safe'];assert.throws(()=>A.pack(altered));
 assert.throws(()=>A.pack({...x,encounter:{...x.encounter,victoryFact:'result'}}));
 const d=disk(),v=V.open(d),initial=V.fresh(a);initial.play.random=initial.play.seed=3;
 v.commit(V.add(v.data,initial));
 const send=(verb,id)=>v.send(P.request(a,v.current.play,{verb,...(id?{id}:{})}));
 const triggered=()=>P.options(a,v.current.play).some(o=>o.verb==='reveal');
 assert(!triggered());send('group');send('go','path');send('go','path');assert(!triggered());send('go','path');
 const start=Square.create(doc,3,'wizard');v.commit(V.update(v.data,{...v.current,board:start},'board'));
 assert.throws(()=>v.send(P.request(a,v.current.play,{verb:'victory',revision:1})));
 const commands=copy(drive(doc,3,'wizard').s.history);
 const advance=command=>{
   const b=v.current;
   const next=V.advanceBoard(b,Square.step(doc,b.board,command));
   v.commit(V.update(v.data,next,'board'));
   assert.deepEqual(V.open(d).current,next);
 };
 let withdrawal=false;
 for(const cmd of commands){
   advance(cmd);
   if(v.current.board.outcome==='withdrawal'){withdrawal=true;assert(!v.current.play.cleared)}
 }
 assert(withdrawal&&v.current.play.cleared);
 const sealed=v.current,reply=sealed.play.history.at(-1);
 assert.equal(reply.action.verb,'victory');
 assert.equal(reply.line,'The harbor gate is clear.');
 assert.equal(reply.audience.length,2);
 assert.throws(()=>V.inspect({...sealed,board:start},true));
 const pass='synthetic return visit';
 assert.deepEqual(await V.restore(await V.backup(sealed,pass),pass,[a]),sealed);
 const branch=V.fork(sealed);assert.deepEqual(branch.play.known,sealed.play.known);
 send('go','path');assert(triggered());send('reveal','return');
 send('go','path');send('go','path');assert(!triggered());
 assert.throws(()=>send('reveal','return'));
 assert.equal(v.current.play.history.filter(h=>h.action.verb==='victory').length,1);
 assert.equal(v.current.play.history.filter(h=>h.action.verb==='reveal').length,1);
 V.inspect(v.current,true);
});
