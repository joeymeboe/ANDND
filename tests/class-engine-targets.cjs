'use strict';
const test=require('node:test');
const A=require('node:assert/strict');
const {Characters:{creator2:K}}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const {targets}=require('../campaign/character-build/class-engine/targets.cjs');

function field(t){
  // Substitute only the survey inputs. The placement grid, turns and sight
  // calculations run normally. A wall isolates the far end of the passage.
  const at=x=>[0,x,0],cells=[0,1,2,3,4].map(x=>({
    at:at(x),neighbors:[x-1,x+1].filter(n=>n>=0&&n<4&&x<4).map(at)
  }));
  const geo={floors:[{fit:{extent:[5,1]}}],places:{test:{cells}}};
  const geometry=require('../campaign/room-geometry43.cjs');
  t.mock.method(geometry,'load',()=>geo);
  t.mock.method(geometry,'proximity',()=>({records:{armor:{}}}));
  t.mock.method(require('../campaign/dm-house-sources43.cjs'),'sources',()=>({}));
  t.mock.method(require('../campaign/dm-house-crossings43.cjs'),'bind',()=>({}));
  const partyBuild=K.party(K.defaults('mystic'),{...K.defaults('fighter'),name:'Pip'});
  const s=E.start({inventory:{entry:'test'}},{partyBuild,seed:17,play:'e'.repeat(32)});
  Object.assign(s.members.hero,{position:at(0),light:{kind:'test',until:100}});
  s.members.ally.position=at(2);
  s.sheets.hero.hp=1;
  const f=s.fight={place:'test',party:['hero','ally'],field:{places:['test'],links:[],footprint:1},
    hp:[4,3,2,0],origins:[at(4),at(1),at(3),at(0)]};
  return {s,f,at};
}

test('class powers use measured sight, range and cover without changing combat',t=>{
  const {s,f,at}=field(t);
  const old=structuredClone(s);
  const self={kind:'self'},ally={kind:'ally',range:10},attack={kind:'hostile',range:15,sight:true};
  const near={id:'foe2',feet:5,cover:0},far={id:'foe3',feet:15,cover:2};
  A.deepEqual(targets(s,self),[{id:'hero',feet:0,cover:0}]);
  A.deepEqual(targets(s,ally),[{id:'ally',feet:10,cover:2}]);
  A.deepEqual(targets(s,{...ally,range:'touch'}),[]);
  A.deepEqual(targets(s,attack),[near,far]);
  A.deepEqual(targets(s,{...attack,range:'reach'}),[near]);
  for(const range of [undefined,-1,Infinity,'15',4])A.deepEqual(targets(s,{...attack,range}),[]);
  A.deepEqual(targets(s,{...attack,kind:'object'}),[]);
  A.deepEqual(s,old);
  const companion={...s,actor:'ally'};
  A.deepEqual(targets(companion,ally),[{id:'hero',feet:10,cover:2}]);
  A.deepEqual(targets(companion,{...attack,range:'touch'}),[near,{...near,id:'foe3'}]);
  f.hp[1]=0;
  A.deepEqual(targets(s,attack),[far]);
  A.deepEqual(targets(s,ally),[{id:'ally',feet:10,cover:0}]);
  s.buffs=[{spell:'invisibility',target:'ally',left:1}];
  A.deepEqual(targets(s,ally),[]);
  A.deepEqual(targets(s,attack),[{...far,cover:0}]);
  delete s.buffs;
  s.concentrations=[{spell:'invisibility',targets:['ally']}];
  A.deepEqual(targets(s,ally),[]);
  delete s.concentrations;
  s.members.ally.position=at(4);
  A.deepEqual(targets(s,{...ally,range:60}),[]);
  s.members.ally.position=at(2);
  s.sheets.ally.hp=0;
  A.deepEqual(targets(s,ally),[]);
  s.world.smoke=['test'];
  A.deepEqual(targets(s,{...attack,sight:false}),[]);
  A.deepEqual(targets(s,{...self,sight:true}),[]);
  A.deepEqual(targets(s,self),[{id:'hero',feet:0,cover:0}]);
  s.sheets.hero.hp=0;
  A.deepEqual(targets(s,self),[]);
  s.fight=null;
  A.deepEqual(targets(s,attack),[]);
});

test('one measured turn from a reconstructed progression and reviewed feature cards',t=>{
  const engine=require('../campaign/character-build/index.cjs').classEngine();
  const {s,f}=field(t);
  const C=require('../campaign/game-runtime.cjs').Characters;
  f.order=['hero','ally','enemies'];f.index=0;
  const spec={cls:'mystic',actor:'hero',path:'mystic-avatar',level:1};
  const first=engine.build(spec).steps[0].picks;
  first.disciplines=['psychic-assault'];first.talents=['energy-beam'];
  const mystic=engine.build({...spec,level:5,picks:{1:first}});
  const a=s.sheets.hero;
  const step={level:2,picks:C.house43.level(a,2).picks};
  s.sheets.hero=C.growth.apply(a,step,{level:1,queue:[{level:2,cause:'fixture'}]});
  const units={hero:{hp:s.sheets.hero.hp,maxHp:mystic.sheet.profile.maxHp},
    foe1:{hp:4,maxHp:4},foe2:{hp:3,maxHp:3,resist:['psychic'],saves:{dex:0}},
    foe3:{hp:2,maxHp:2,saves:{dex:0}}};
  const env={scene:s,units,draws:[1,2,3,1,2],projectLevel:true};
  const before=structuredClone(env);
  const turn=engine.turn(mystic,env),start=turn.start();
  const choices=turn.options(start);
  A(!choices.some(v=>v.target==='foe1'));
  A.equal(start.cursor,0);
  const blast=choices.find(v=>v.feature==='psionic-blast'&&v.cost===5&&v.target==='foe2');
  A(blast);
  const cmd={actor:'hero',offer:blast.offer,revision:0,request:'first'};
  for(const extra of [{actor:'ally'},{cost:1},{target:'foe1'},{revision:1}])
    A.throws(()=>turn.send(start,{...cmd,...extra}));
  const after=turn.send(start,cmd);
  A.equal(after.left.psi,1);
  A.equal(after.entries[0].result.damage.damage,4);
  A.equal(after.units.foe2.hp,0);
  A(!turn.options(after).some(v=>v.timing==='action'));
  A.deepEqual(turn.send(after,cmd),after);
  const cp=turn.checkpoint(after);
  A.deepEqual(engine.turn(mystic,env).restore(cp.text,cp.head),after);
  A.deepEqual(env,before);
  const bolt=choices.find(v=>v.feature==='energy-beam'&&v.target==='foe3');
  const saved=turn.send(start,{...cmd,offer:bolt.offer});
  A.equal(saved.entries[0].result.save.mod,2);
  A.equal(saved.left.psi,6);

  // Other class templates use the same action/quote/receipt interface.
  for(const [cls,path,feature,spent,hp] of [
    ['fighter','champion','second-wind',1,6],['paladin','oath-of-devotion','lay-on-hands',3,4]
  ]){
    const actor='ally';
    const sheet=engine.build({cls,path,actor,level:1});
    const scene=structuredClone(s);
    scene.sheets.ally=structuredClone(sheet.sheet);
    scene.sheets.ally.hp=1;
    scene.actor=actor;scene.fight.index=1;
    const owner={hp:1,maxHp:sheet.steps[0].grants.find(v=>v.type==='level').maxHp};
    const b=engine.turn(sheet,{scene,units:{ally:owner},draws:[4]});
    const action=b.options(b.start()).find(v=>v.feature===feature&&v.cost===spent);
    A(action);
    const result=b.send(b.start(),{...cmd,actor,offer:action.offer});
    A.equal(result.units.ally.hp,hp);
    A.equal(result.entries[0].result.spent,spent);
  }
});
