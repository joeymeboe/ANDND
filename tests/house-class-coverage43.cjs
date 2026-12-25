// C.3.1. Public level-one inputs only. No provider, campaign file, save or build.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),dir='evidence/production/death-house/';
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
const index=dir+'classes43-options.json',source=JSON.parse(read(index));
const runner='tests/house-class-coverage43.cjs',writing=process.argv.includes('--write');
assert.deepEqual(process.argv.slice(2),writing?['--write']:[],'Only --write regenerates evidence.');
const inputs=[index,runner,'campaign/game-runtime.cjs','campaign/square.json',
  ...['creator-classes','creator-rules','creator-gear','creator-origins','characters','creator-combat43',
    'creator-casting43','creator-growth43','tactics','tactics-map','square','square-map','spell-data',
    'spell-practice','dm-rules'].map(f=>'game/'+f+'.js'),
  ...['session-powers43','session-senses43','session-signals43','session-rest43','session-kit43','dm-house-board43','dm-house-events43',
    'dm-house-lifecycle43','dm-house-subjects43','dm-house-battle43','dm-house-incidents43'].map(f=>'campaign/'+f+'.cjs')];
const fingerprint=()=>Object.fromEntries(inputs.map(f=>[f,sha(read(f))]));
const pins=fingerprint();
const eq=assert.deepStrictEqual,copy=structuredClone,words=s=>s.split(' ').filter(Boolean);
const sorted=a=>[...new Set(a)].sort();
const ids=sorted(Object.values(source.effectIds).flat()),actions=sorted(Object.values(source.actionIds).flat());
const owners=(key,id)=>Object.keys(source[key]).filter(cls=>source[key][cls].includes(id)).sort();
eq([source.revision,actions.length,ids.length],['2014.core.2',110,147]);
eq(source.moduleSHA256,sha(read('game/creator-classes.js')));
eq(Object.keys(source.actionIds),Object.keys(source.effectIds));
for(const cls of Object.keys(source.actionIds)){
  for(const key of ['actionIds','effectIds'])eq(new Set(source[key][cls]).size,source[key][cls].length);
  for(const id of source.actionIds[cls])assert(source.effectIds[cls].includes(id));
}
const {Characters:C,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs'),powers=require('../campaign/session-powers43.cjs');
// A public fixture has one explicitly passable edge. Block that edge
// separately from changing distance to test both parts of the guard.
const adjacent=s=>s.openEdge===true;
const P=powers.create(E,{targets:()=>[],adjacent}),K=C.creator2,doc={...require('../campaign/square.json'),startLevel:1,rest:true};
const near={...doc,encounter:{...doc.encounter,at:[2,4]}};
const edit=(d,picks)=>K.adjust({...d,picks:{...d.picks,...picks}});
const subclass=(cls,key)=>edit(K.defaults(cls),{'class-subclass':[key]});
const party=(d,other=d)=>K.party(d,{...other,name:'Nova'});
const opening=(d,map=doc,seed=1832)=>S.create(map,seed,d.cls,party(d));
const engage=(d,map=doc,seed)=>S.step(map,opening(d,map,seed),{kind:'engage'});
function scene(d,other=d){
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),seed:248,partyBuild:party(d,other)});
  s.openEdge=true;
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,1,0];
  s.members.hero.light={kind:'test',until:99999};
  return s;
}
function offered(s){
  const list=[];P.options(s,(op,key,label,verb)=>list.push({op,key,label,verb}));return list;
}

// Rebuild the class × ID join. A granted feature, a listed button, an alias,
// and an applied effect are four distinct observations. Never promote a row
// from an ID match. Try subclass grants before editing the spell choices.
const drafts=new Map(),views=new Map();
function collect(d){
  const {training:t}=K.review(d),key=d.cls+'/';
  for(const id of t.effects)if(!drafts.has(key+id))drafts.set(key+id,d);
}
const fields=d=>K.options(d).fields.filter(f=>f.id.startsWith('class-'));
const fieldChoices=(d,key)=>Object.keys(fields(d).find(f=>f.id===key)?.options||{});
function choose(d,key,id){
  const prior=d.picks[key];
  return edit(d,{[key]:[id,...prior.filter(x=>x!==id)].slice(0,prior.length)});
}
for(const cls of Object.keys(source.effectIds)){
  const d=K.defaults(cls),variants=[d];
  for(const field of ['class-subclass','class-style'])
    for(const v of fieldChoices(d,field))variants.push(choose(d,field,v));
  for(const base of variants)collect(base);
  for(const base of variants){
    for(const f of fields(base).filter(f=>/^class-(cantrips|book|known|prepared|nature-cantrip)$/.test(f.id))){
      for(const id of Object.keys(f.options)){
        if(drafts.has(cls+'/'+id)&&(!source.actionIds[cls].includes('ritual-'+id)||drafts.has(cls+'/ritual-'+id)))continue;
        let next=choose(base,f.id,id);
        if(f.id==='class-book')next=choose(next,'class-prepared',id);
        collect(next);
      }
    }
  }
  eq(sorted([...drafts.keys()].filter(k=>k.startsWith(cls+'/')).map(k=>k.split('/')[1])),
    sorted(source.effectIds[cls]),cls+' effect grants');
}
function draft(cls,id){
  const d=drafts.get(cls+'/'+id);assert(d,cls+'/'+id);return d;
}
function view(d){
  if(views.has(d))return views.get(d);
  const s=engage(d),b=s.battle,T=createTactics(S.map(doc).adapter(s)),w=scene(d);
  eq(b.active,'hero');
  w.sheets.hero.hp=1;w.sheets.ally.hp=1;
  const available=offered(w);delete w.members.hero.light;
  const v={board:T.actions(b),local:sorted(available.concat(offered(w)).map(r=>r.key.id)),
    grants:b.units.hero.profile.actions};
  views.set(d,v);return v;
}
const availability={};
for(const id of actions){
  availability[id]={};
  for(const cls of owners('actionIds',id)){
    const v=view(draft(cls,id)),button=v.board.find(x=>x.id===id);
    assert(v.grants.includes(id),cls+'/'+id);
    availability[id][cls]={board:button?(button.reason?'conditional':'listed'):'absent',power:v.local.includes(id)};
  }
}
const proofs=new Map();
function record(id,cls,scope,evidence){
  assert(owners('effectIds',id).includes(cls),id+' / '+cls);
  if(!proofs.has(id))proofs.set(id,[]);
  proofs.get(id).push({cls,scope,evidence});
}
function reject(s,fn){
  const snapshot=copy(s);assert.throws(fn,e=>e?.name==='Error');eq(s,snapshot);
}
function replay(s,map){
  eq(S.validate(copy(map),copy(s)),s);
}

// The empty scene exercises actual offers and commits. Re-price an otherwise
// exact proposal, then run the legal proposal twice from the same snapshot.
const personal=words('second-wind lay-on-hands bardic-inspiration blessing-of-the-trickster cure-wounds healing-word guidance resistance mage-armor longstrider false-life armor-of-agathys goodberry produce-flame');
for(const id of personal)for(const cls of owners('actionIds',id)){
  const s=scene(draft(cls,id)),a=s.sheets.hero,p=C.profile(a);
  const t=['bardic-inspiration','blessing-of-the-trickster','cure-wounds','healing-word','lay-on-hands'].includes(id)?'ally':'hero';
  if(id==='produce-flame')delete s.members.hero.light;
  if(['second-wind','lay-on-hands','cure-wounds','healing-word'].includes(id))s.sheets[t].hp=1;
  const before=copy(s),cmd=offered(s).find(c=>c.key.id===id&&c.key.target===t);
  assert(cmd,id+'/'+cls);eq(s,before);
  reject(s,()=>P.perform(s,{...cmd,key:{...cmd.key,amount:99}},[]));
  const rows=[],again=copy(before),duplicate=[];
  P.perform(s,cmd,rows);P.perform(again,cmd,duplicate);eq(s,again);eq(rows,duplicate);
  const data=rows.at(-1).data,old=before.sheets.hero;
  eq([data.id,data.actor,data.target,s.clock],[id,'hero',t,6]);
  eq(s.sheets.ally.slots,before.sheets.ally.slots);eq(s.sheets.ally.resources,before.sheets.ally.resources);
  eq(a.slots[0],old.slots[0]-Number(words('cure-wounds healing-word mage-armor longstrider false-life armor-of-agathys goodberry').includes(id)));
  let effect;
  switch(id){
    case 'cure-wounds':case 'healing-word':{
      const bonus=p.features.includes('disciple-of-life')?3:0;
      eq(data.rolls.length,1);assert(data.rolls[0]>=1&&data.rolls[0]<=(id==='cure-wounds'?8:4));
      eq(s.sheets.ally.hp,Math.min(C.profile(s.sheets.ally).maxHp,1+data.rolls[0]+p.mods[p.casting]+bonus));
      effect='one die and owner modifier, capped at target maximum';
      break;
    }
    case 'second-wind':
      eq([a.hp,a.wind],[Math.min(p.maxHp,2+data.roll),0]);assert(data.roll>=1&&data.roll<=10);
      effect='self heal and one use';break;
    case 'lay-on-hands':
      eq([a.resources[id],s.sheets.ally.hp],[4,2]);effect='one pool point heals one HP';break;
    case 'bardic-inspiration':
      eq(a.resources[id],old.resources[id]-1);eq(s.inspirations,[{caster:'hero',target:t,left:99}]);
      effect='one charge, timed ally die';break;
    case 'goodberry':
      eq(powers.berries(s,'hero'),[{owner:'hero',count:10,heal:1,until:86400}]);
      effect='ten berries with expiry';break;
    case 'produce-flame':
      eq(s.members.hero.light,{kind:id,until:600});assert(E.canSee(s,'ally'));
      effect='shared light and expiry';break;
    case 'guidance':case 'resistance':case 'blessing-of-the-trickster':{
      const trick=id==='blessing-of-the-trickster';
      eq(powers.aids(s),[{caster:'hero',target:t,id,until:trick?3600:60}]);
      if(trick){
        const query={skill:'Stealth'};powers.prepareCheck(s,t,query);eq(query.advantage,1);
        const guidance=offered(s).find(c=>c.key.id==='guidance'&&c.key.target==='hero');
        assert(guidance);P.perform(s,guidance,[]);
        eq(sorted(powers.aids(s).map(a=>a.id)),[id,'guidance']);
        E.tick(s,54,[]);eq(powers.aids(s).map(a=>a.id),[id]);
        E.tick(s,3600-s.clock,[]);eq(powers.aids(s),[]);
      }else{
        const check=()=>id==='resistance'?E.test(s,t,'wis',10,{save:true}):E.test(s,t,'Insight',10);
        const n=check().bonus[id];assert(n>=1&&n<=4);assert(!check().bonus);
      }
      effect=trick?'ally Stealth advantage survives one-minute Guidance, expires at one hour':'one applicable d4 and consumption';break;
    }
    default:{
      const b=powers.buff(s,t,id);
      eq([b.caster,b.target,b.left],['hero',t,id==='mage-armor'?4799:599]);
      if(id==='mage-armor')eq(powers.armor(s,t,p),13+p.mods.dex);
      if(id==='false-life'||id==='armor-of-agathys'){
        eq(b.hp,id==='false-life'?data.roll+4:5);eq(powers.absorb(s,t,b.hp+1),1);
      }
      effect='timed grant on recipient'+(id==='longstrider'?' only':id==='mage-armor'?' and AC':' and temporary HP absorption');
    }
  }
  record(id,cls,'power',effect);
}

{
  for(const key of ['life','knowledge']){
    const s=scene(subclass('cleric',key));s.seed=2;s.sheets.ally.hp=1;
    const rows=[],c=offered(s).find(r=>r.key.id==='healing-word'&&r.key.target==='ally');
    P.perform(s,c,rows);eq(rows.at(-1).data.rolls,[2]);
    eq(s.sheets.ally.hp,key==='life'?9:6);
  }
  record('disciple-of-life','cleric','power','identical uncapped healing roll adds three only for Life');
}
for(const cls of owners('actionIds','light')){
  const s=scene(draft(cls,'light'));delete s.members.hero.light;
  assert(!E.canSee(s,'ally'));E.ignite(s,'hero','magic');
  eq(s.members.hero.light,{kind:'magic',until:3600});assert(E.canSee(s,'ally'));
  reject(s,()=>E.ignite(s,'hero','magic'));E.tick(s,3600,[]);assert(!E.canSee(s,'ally'));
  record('light',cls,'lighting','illumination, duplicate refused and expiry');
}
for(const id of ['prestidigitation','druidcraft'])for(const cls of owners('actionIds',id)){
  for(const supply of ['torch','candle']){
    const s=scene(draft(cls,id)),m=s.members.hero;
    delete m.light;delete m.equipment.tinderbox;delete s.owners.tinder;
    Object.assign(m.equipment,{torch:0,candle:0});
    s.members.ally.equipment[supply]=1;
    assert(!offered(s).some(c=>c.key.id===id));
    m.equipment[supply]=1;
    const cmd=offered(s).find(c=>c.key.id===id&&c.key.supply===supply);
    assert(cmd);
    assert(!E.lights(s,'hero').some(([key])=>key===supply));
    const before=copy(s),other=copy(s.members.ally.equipment),slots=copy(s.sheets.hero.slots);
    P.perform(s,cmd,[]);P.perform(before,cmd,[]);eq(s,before);
    eq([m.equipment[supply],m.light,s.clock],[0,{kind:supply,until:3600},6]);
    eq(s.members.ally.equipment,other);eq(s.sheets.hero.slots,slots);
    reject(s,()=>P.perform(s,cmd,[]));
    E.tick(s,3594,[]);assert(!E.canSee(s,'hero'));
  }
  record(id,cls,'lighting','one own torch or candle without tinderbox, one hour, other owner and stale supply refused');
}
for(const save of [false,true]){
  const id='tides-of-chaos',s=scene(draft('sorcerer',id)),choice=offered(s).find(c=>c.key.id===id);
  const test=()=>save?E.test(s,'hero','wis',10,{save:true}):E.test(s,'hero','Perception',10);
  P.perform(s,choice,[]);reject(s,()=>P.perform(s,choice,[]));
  const hold=offered(s).find(c=>c.key.id==='hold-tides');
  P.perform(s,hold,[]);eq(test().mode,'normal');eq(s.sheets.hero.resources[id],1);
  P.perform(s,choice,[]);
  E.test(s,'hero','Perception',10,{passive:true});eq(s.sheets.hero.resources[id],1);
  eq(E.test(s,'ally','Insight',10).mode,'normal');
  eq(test().mode,'advantage');eq(test().mode,'normal');
  eq([s.sheets.hero.resources[id],s.sheets.ally.resources[id],s.clock],[0,1,0]);
  reject(s,()=>P.perform(s,choice,[]));
  record(id,'sorcerer','check','hold, rearm, ignore passive and ally, one active room '+(save?'save':'check')+' with advantage');
}
{
  const a=K.actor(draft('wizard','arcane-recovery'));a.slots[0]=0;
  reject(a,()=>C.shortRest(a,{recover:[2,0,0]}));
  const b=C.shortRest(a,{recover:[1,0,0]});eq([b.slots[0],b.recovery],[1,0]);
  reject(b,()=>C.shortRest(b,{recover:[1,0,0]}));
  record('arcane-recovery','wizard','rest helper','one slot, budget and exhaustion without granting a rest');
}

function tactic(s,map,intent,actorId=s.battle.pending?.actorId??s.battle.active){
  return S.step(map,s,{kind:'tactic',intent,actorId,revision:s.revision});
}
const intent=(action,aim={})=>({kind:'act',aim:{action,...aim}});
const act=(s,map,id,options)=>tactic(s,map,intent(id,options));
const end=(s,map)=>act(s,map,'end'),auto=(s,map)=>tactic(s,map,{kind:'auto'});
const target={target:'guardian'},north={cell:{q:2,r:4}};
function checked(s,map,command){
  // A command legal for the acting member must fail from the other seat.
  const owner=s.battle.pending?.actorId??s.battle.active,other=owner==='hero'?'ally':'hero';
  reject(s,()=>tactic(s,map,command,other));
  const result=tactic(s,map,command);
  replay(result,map);return result;
}
// Explicit expectations independent of the game's damage table. The checks
// intentionally do not credit optional riders, immunities or additional targets.
const attacks={
  'acid-splash':[1,6],'chill-touch':[1,8,'chilled'],'eldritch-blast':[1,10],
  'fire-bolt':[1,10],'poison-spray':[1,12],'produce-flame':[1,8],'ray-of-frost':[1,8,'slow'],
  'sacred-flame':[1,8],'shocking-grasp':[1,8],'thorn-whip':[1,6],'vicious-mockery':[1,4,'mocked'],
  'guiding-bolt':[4,6,'guided'],'inflict-wounds':[3,10],'magic-missile':[1,4],
  'ray-of-sickness':[2,8,'poisoned'],'arms-of-hadar':[2,6],'burning-hands':[3,6],thunderwave:[2,8],
  'dissonant-whispers':[3,6]
};
const leveled=words('guiding-bolt inflict-wounds magic-missile ray-of-sickness arms-of-hadar burning-hands thunderwave dissonant-whispers');
for(const [id,[count,sides,mark]] of Object.entries(attacks))for(const cls of owners('actionIds',id)){
  const map=words('poison-spray shocking-grasp thorn-whip inflict-wounds arms-of-hadar burning-hands thunderwave').includes(id)?near:doc;
  const s=engage(draft(cls,id),map),slot=Number(leveled.includes(id));
  const aim=['burning-hands','thunderwave'].includes(id)?north:id==='arms-of-hadar'?{}:
    id==='magic-missile'?{targets:['guardian']}:target;
  const result=checked(s,map,intent(id,{...aim,slot})),b=result.battle,u=b.units.guardian;
  const rolls=b.rolls.slice(s.battle.rolls.length).filter(r=>r.kind===id&&r.sides===sides&&r.actorId==='hero');
  eq(rolls.length,count,cls+'/'+id);
  const sum=rolls.reduce((n,r)=>n+r.value,0);
  eq(s.foe.hp-result.foe.hp,id==='magic-missile'?(sum+1)*3:sum,cls+'/'+id);
  eq(result.actors.hero.slots[0],s.actors.hero.slots[0]-slot);eq(result.actors.ally.slots,s.actors.ally.slots);
  eq(b.units.hero.action,false);
  if(mark==='slow')eq([u.slow,u.slowSource],[true,'hero']);
  else if(mark)eq(u[mark]?.caster,'hero');
  if(id==='shocking-grasp'||id==='arms-of-hadar')eq(u.reaction,false);
  if(id==='thunderwave')eq(u.r,2);
  if(id==='dissonant-whispers'){
    eq([u.reaction,u.q,u.r],[false,2,0]);
    const quiet=copy(doc);quiet.floors[0].silence=[doc.encounter.at];
    const armor={...near,encounter:{...near.encounter,template:'animated-armor'}};
    for(const [m,reason] of [[near,/interrupted movement/],[quiet,/hear/],[armor,/immune/]]){
      const blocked=engage(draft(cls,id),m),T=createTactics(S.map(m).adapter(blocked));
      assert.match(T.preview(blocked.battle,{action:id,...target,slot}).reason,reason);
      reject(blocked,()=>act(blocked,m,id,{...target,slot}));
    }
    const saved=engage(draft(cls,id),doc,1834),passed=checked(saved,doc,intent(id,{...target,slot}));
    eq([passed.foe.q,passed.foe.r,passed.battle.units.guardian.reaction],[saved.foe.q,saved.foe.r,true]);
    const dice=passed.battle.rolls.filter(r=>r.kind===id);
    eq(dice.length,3);eq(saved.foe.hp-passed.foe.hp,Math.floor(dice.reduce((n,r)=>n+r.value,0)/2));
  }
  record(id,cls,'board',count+'d'+sides+(id==='magic-missile'?' shared by three darts':'')+
    ', HP delta, action and slot delta'+(mark?', '+mark:'')+
    (['shocking-grasp','arms-of-hadar'].includes(id)?', reaction removed':id==='thunderwave'?', push':
      id==='dissonant-whispers'?', audible wolf retreat, save for half, silence, immunity and interrupted path refusals':''));
}
for(const cls of owners('actionIds','thorn-whip')){
  const id='thorn-whip',d=draft(cls,id),s=engage(d);
  const plain=checked(s,doc,intent(id,target));
  eq([plain.foe.q,plain.foe.r],[s.foe.q,s.foe.r]);
  for(const [pull,q,r] of [[0,3,1],[5,3,2],[10,2,3]]){
    const aim={action:id,...target,pull},out=checked(s,doc,{kind:'act',aim});
    eq([out.foe.q,out.foe.r,out.foe.hp],[q,r,plain.foe.hp]);
    eq(out.battle.rolls,plain.battle.rolls);
    eq(out.battle.units.hero.action,false);eq(out.actors.hero.slots,s.actors.hero.slots);
    if(pull){
      const pending=checked(s,doc,{kind:'aim',aim});
      eq(pending.foe,s.foe);eq(tactic(pending,doc,{kind:'cancel'}).foe,s.foe);
      const accepted=checked(pending,doc,{kind:'confirm'});
      eq(accepted.foe,out.foe);
    }
  }
  const adjacent=engage(d,near);
  reject(adjacent,()=>act(adjacent,near,id,{...target,pull:5}));
  reject(s,()=>act(s,doc,id,{...target,pull:15}));
  record(id,cls,'board','optional 0, 5 and 10 ft pull, direct and confirmed, free cancel, adjacent and excessive pulls refused');
}

for(const [id,duration,aim] of [
  ['blade-ward',0,{}],['bless',10,{targets:['hero','ally']}],['heroism',10,{target:'ally'}],
  ['shield-of-faith',100,{target:'ally'}],['divine-favor',10,{}],['expeditious-retreat',100,{}]
])for(const cls of owners('actionIds',id)){
  const s=engage(draft(cls,id)),slot=Number(duration>0);
  const out=checked(s,doc,intent(id,{...aim,slot})),{hero:a,ally:b}=out.battle.units;
  eq(out.actors.hero.slots[0],s.actors.hero.slots[0]-slot);eq(out.actors.ally.slots,s.actors.ally.slots);
  const bonus=words('divine-favor shield-of-faith expeditious-retreat').includes(id);
  eq([a.action,a.bonus],[bonus,!bonus]);
  if(duration)eq([a.focus,a.expires],[id,out.battle.round+duration]);
  if(id==='blade-ward')eq(a.warded.caster,'hero');
  if(id==='divine-favor')eq(a.divineFavor,true);
  if(id==='bless')assert(a.blessed&&b.blessed);
  if(id==='heroism')eq(end(out,doc).battle.units.ally.heroBuffer,{caster:'hero',hp:3});
  if(id==='shield-of-faith')eq(b.faith,true);
  if(id==='expeditious-retreat')eq(a.move,s.battle.units.hero.move*2);
  record(id,cls,'board',(bonus?'bonus':'action')+', slot delta and '+(duration?duration+' round focus with recipient state':'owner ward'));
}
// Two simultaneous owners. Dismiss only the second, then compare a cold
// round trip through withdrawal on the independent, undismissed branch.
for(const cls of ['wizard','cleric']){
  const wizard=cls==='wizard',one=wizard?'expeditious-retreat':'bless',two=wizard?one:'shield-of-faith';
  const s=engage(draft(cls,one));
  const first=checked(s,doc,intent(one,{slot:1,...(wizard?{}:{targets:['hero','ally']})}));
  const second=checked(end(first,doc),doc,intent(two,{slot:1,...(wizard?{}:{target:'ally'})}));
  const cleared=checked(second,doc,intent('end-focus'));
  eq([cleared.battle.units.hero.focus,cleared.battle.units.ally.focus],[one,'']);
  const out=act(second,doc,'withdraw');replay(out,doc);
  eq(S.focuses(out).map(x=>[x.caster,x.spell,x.left]),[['hero',one,wizard?99:9],['ally',two,99]]);
  eq([out.actors.hero.slots[0],out.actors.ally.slots[0]],[1,1]);
  for(const id of sorted([one,two]))record(id,cls,'two casters','separate dismissal, costs and clocks after withdrawal');
}
{
  const id='spare-the-dying',s=engage(draft('cleric',id),near,1835);
  const dying=auto(auto(end(end(s,near),near),near),near);
  eq(dying.battle.units.hero.failures,1);
  const stable=checked(dying,near,intent(id,{target:'hero'})),a=stable.battle.units.hero;
  eq([a.hp,a.stable,a.failures,stable.battle.units.ally.action],[0,true,0,false]);
  eq(stable.actors.ally.slots,dying.actors.ally.slots);
  record(id,'cleric','board','ally stabilizes dying hero without spending a slot');
}
const react=accept=>({kind:'react',accept});
for(const id of words('shield hellish-rebuke protection warding-flare wrath-of-the-storm'))for(const cls of owners('actionIds',id)){
  const s=engage(draft(cls,id),near,id==='wrath-of-the-storm'?1844:1832);
  const hit=auto(end(end(s,near),near),near),key=id==='protection'?'ally':'hero',other=key==='hero'?'ally':'hero';
  eq([hit.battle.pending?.kind,hit.battle.pending?.actorId],[id,key]);
  const offered=checked(hit,near,react(true)),no=tactic(hit,near,react(false));
  if(id==='wrath-of-the-storm')eq(offered.battle.pending.kind,'wrath-type');
  const yes=id==='wrath-of-the-storm'?checked(offered,near,react(true)):offered;
  eq(yes.actors[other].slots,no.actors[other].slots);eq(yes.actors[other].resources,no.actors[other].resources);
  const a=yes.actors[key],n=no.actors[key];
  if(id==='shield'||id==='hellish-rebuke')eq(a.slots[0],n.slots[0]-1);
  if(id==='warding-flare'||id==='wrath-of-the-storm')eq(a.resources[id],n.resources[id]-1);
  if(id==='shield')assert(a.hp>n.hp);
  if(id==='hellish-rebuke'||id==='wrath-of-the-storm'){
    assert(yes.foe.hp<no.foe.hp);
    eq(yes.battle.rolls.slice(hit.battle.rolls.length).filter(r=>r.kind===id).length,2);
  }
  if(id==='warding-flare'||id==='protection'){
    const attacks=x=>x.battle.rolls.slice(hit.battle.rolls.length).filter(r=>r.kind==='attack').length;
    eq([attacks(yes),attacks(no)],[2,1]);
    if(id==='protection')eq([yes.battle.units.ally.reaction,no.battle.units.ally.reaction],[false,true]);
  }
  for(const effect of id==='protection'?[id,'style-protection']:[id])
    record(effect,cls,'reaction','owner '+key+', accept vs decline, cost and changed roll or HP');
}
for(const cls of owners('actionIds','feather-fall')){
  const map=copy(doc),floor=map.floors[0];floor.heights=floor.rows.map(r=>Array(r.length).fill(0));floor.heights[5][2]=10;
  const s=engage(draft(cls,'feather-fall'),map);
  const falling=act(s,map,'move',north);
  eq(falling.battle.pending.kind,'feather-fall');
  const next=checked(falling,map,react(false)),safe=checked(next,map,react(true));
  eq([next.battle.pending.actorId,safe.actors.ally.slots[0],safe.actors.hero.slots[0],safe.actors.hero.hp],
    ['ally',1,2,s.actors.hero.hp]);
  assert(tactic(next,map,react(false)).actors.hero.hp<s.actors.hero.hp);
  record('feather-fall',cls,'reaction','fall, decline, ally pays instead, HP preserved');
}

for(const [id,mark] of Object.entries({bane:'baned','faerie-fire':'outlined','witch-bolt':'arced'})){
  for(const cls of owners('actionIds',id)){
    const s=engage(draft(cls,id)),{q,r}=s.battle.units.guardian;
    const out=checked(s,doc,intent(id,{slot:1,...(id==='faerie-fire'?{cell:{q,r}}:target)}));
    const {hero:a,guardian:g}=out.battle.units;
    eq([a.focus,a.focusGroup,a.expires,g[mark]],[id,['guardian'],11,true]);
    eq(out.actors.hero.slots[0],s.actors.hero.slots[0]-1);eq(out.actors.ally.slots,s.actors.ally.slots);
    const ended=act(out,doc,'end-focus');assert(!ended.battle.units.guardian[mark]);
    if(id==='witch-bolt')assert(out.foe.hp<s.foe.hp);
    record(id,cls,'board','hostile focus, slot, '+mark+' and explicit release');
  }
}
// Tides of Chaos has separate room and board choices. Only an explicit
// incoming request may pay on initiative. Ordinary turns never imply consent.
{
  const id='tides-of-chaos',cls='sorcerer',d=draft(cls,id),L=require('../campaign/dm-house-lifecycle43.cjs');
  const d20=(b,kind,k='hero')=>b.rolls.filter(r=>r.actorId===k&&r.kind===kind&&r.sides===20).map(r=>r.value);
  const balance=(s,k='hero')=>s.actors[k].resources[id];
  const plan=(s,k='hero')=>s.battle.units[k].tidesPlan;
  for(const ready of [[],['hero'],['ally'],['hero','ally']]){
    const start=opening(d,doc,ready.length===1&&ready[0]==='hero'?1836:1832);
    const rules=createTactics(S.map(doc).adapter(start));
    const room=scene(d);
    for(const k of ready)room.members[k].tidesReady=true;
    const incoming=L.enter(room,{party:['hero','ally']});
    eq(incoming.tidesReady,ready.length?ready:undefined);
    Object.assign(start,incoming);
    const b=rules.create(start,start.floor);
    eq(rules.create(copy(start),start.floor,null,copy(b.rolls)),b);
    if(ready.length===1&&ready[0]==='hero')eq(b.pending?.kind,'tie');
    for(const k of ['hero','ally']){
      const requested=ready.includes(k),u=b.units[k],faces=d20(b,'initiative',k);
      eq(faces.length,requested?2:1);eq(u.initiative,Math.max(...faces)+u.profile.initiative);
      eq([!!u.tidesStart,u.resources[id],balance(start,k)],[requested,requested?0:1,1]);
      L.sync(start.actors[k],u,room.members[k]);
      eq(room.members[k].tidesReady,undefined);
      eq(balance(start,k),requested?0:1);
    }
    eq(rules.validate(copy(b),start),b);
    if(ready.length){
      const forged=copy(b);delete forged.units[ready[0]].tidesStart;
      reject(forged,()=>rules.validate(forged,start));
    }
  }
  for(const invalid of ['duplicate','depleted','wrong subclass','absent']){
    const state=opening(invalid==='wrong subclass'?K.defaults(cls):d);
    state.tidesReady=invalid==='duplicate'?['hero','hero']:invalid==='absent'?['other']:['hero'];
    if(invalid==='depleted')state.actors.hero.resources[id]=0;
    const rules=createTactics(S.map(doc).adapter(state));
    reject(state,()=>rules.create(state,state.floor));
  }
  record(id,cls,'board','initiative opt-in per seat, two dice use the higher, no automatic payment, tie before first action, replay and invalid owners');

  const s=engage(d),shot=intent('fire-bolt',target);
  for(const mode of ['attack','save']){
    const key='tides-'+mode,choice=intent(key),pick=checked(s,doc,{kind:'aim',aim:{action:key}});
    const dismissed=checked(pick,doc,{kind:'cancel'});
    eq([plan(dismissed),balance(dismissed)],[undefined,1]);
    const armed=checked(s,doc,choice),u=armed.battle.units.hero;
    eq([plan(armed),balance(armed),u.action,u.bonus],[mode,1,true,true]);eq(armed.battle.rolls,s.battle.rolls);
    reject(armed,()=>act(armed,doc,'tides-attack'));reject(armed,()=>act(armed,doc,'tides-save'));
    const hold=checked(armed,doc,intent('tides-hold'));
    eq([plan(hold),balance(hold)],[undefined,1]);reject(hold,()=>act(hold,doc,'tides-hold'));
    const ordinary=checked(hold,doc,shot);
    eq(d20(ordinary.battle,'fire-bolt').length,1);eq(balance(ordinary),1);
    const cast=checked(armed,doc,shot),spend=mode==='attack';
    eq(d20(cast.battle,'fire-bolt').length,spend?2:1);
    eq([balance(cast),balance(cast,'ally'),plan(cast)],[spend?0:1,1,spend?undefined:'save']);
    if(spend)reject(cast,()=>act(cast,doc,'tides-save'));
    const left=act(armed,doc,'withdraw');replay(left,doc);
    const back=S.step(doc,left,{kind:'engage'});replay(back,doc);
    eq([balance(left),balance(back),plan(back),d20(back.battle,'initiative').length],[1,1,undefined,1]);
  }
  const primary=checked(act(s,doc,'tides-save'),doc,intent(id,target));
  eq([balance(primary),plan(primary),d20(primary.battle,'attack').length],[0,undefined,2]);
  record(id,cls,'board','attack and save plans, cancel preview, hold, withdraw unspent, spell attack spends only attack plan, explicit primary overrides save plan');

  const fire=choose(d,'class-known','burning-hands');
  const hero=engage(fire,near,1858),prepared=checked(hero,near,intent('tides-save'));
  const area=intent('burning-hands',{slot:1,cell:{q:2,r:5}});
  const saved=checked(end(prepared,near),near,area);
  eq(d20(saved.battle,'dex'),[9,14]);
  const damage=saved.battle.rolls.filter(r=>r.kind==='burning-hands').reduce((n,r)=>n+r.value,0);
  eq(hero.actors.hero.hp-saved.actors.hero.hp,Math.floor(damage/2));
  eq([balance(saved),plan(saved),balance(saved,'ally')],[0,undefined,1]);
  const dodge=act(prepared,near,'dodge'),redundant=checked(end(dodge,near),near,area);
  eq(d20(redundant.battle,'dex').length,2);eq([balance(redundant),plan(redundant)],[1,'save']);
  record(id,cls,'board','Dexterity save halves damage and spends once, existing Dodge advantage preserves the plan');

  // The other seat makes a Medicine check on a genuinely downed party member.
  const hit=auto(end(end(engage(fire,near),near),near),near);
  const down=auto(hit,near);
  eq([down.battle.active,down.actors.hero.hp],['ally',0]);
  const aid=checked(down,near,intent('tides-save'));
  const stable=checked(aid,near,intent('stabilize',{target:'hero'}));
  eq(d20(stable.battle,'medicine','ally'),[1,10]);assert(stable.battle.units.hero.stable);
  eq([balance(stable,'ally'),balance(stable),plan(stable,'ally')],[0,1,undefined]);
  record(id,cls,'board','ally Medicine check spends only the ally use and stabilizes the hero');

  const study=engage(choose(d,'class-cantrips','true-strike'),near,1847);
  const marked=act(study,near,'true-strike',target),next=auto(end(end(marked,near),near),near);
  const advantage=checked(act(next,near,'tides-attack'),near,intent('strike-unarmed',target));
  eq(d20(advantage.battle,'attack').length,2);
  eq([balance(advantage),plan(advantage)],[1,'attack']);
  record(id,cls,'board','True Strike already grants advantage, so the attack reservation stays armed');
  const rules=createTactics(S.map(near).adapter(next));
  assert.match(rules.preview(next.battle,{action:id,...target}).reason,/already have advantage/i);
  reject(next,()=>act(next,near,id,target));
  const ordinary=checked(next,near,intent('strike',target));
  eq([balance(next),balance(ordinary),d20(ordinary.battle,'attack').length],[1,1,1]);
  record(id,cls,'board','redundant explicit primary refused under True Strike, regular attack cancels disadvantage without charge');
}

for(const id of words('martial-arts war-priest tides-of-chaos sneak-attack fey-presence')){
  const cls=owners('actionIds',id)[0],s=engage(draft(cls,id),near);
  if(id==='fey-presence'){
    for(const mode of ['fey-charm','fey-frighten']){
      const out=checked(s,near,intent(mode,target));
      eq(out.battle.units.guardian.fey,{caster:'hero',id:mode,until:2});
      eq(out.actors.hero.resources[id],0);assert(!out.battle.units.hero.action);
      record(id,cls,'board',mode+' mark, duration, action and use');
    }
    continue;
  }
  const bonus=id==='martial-arts'||id==='war-priest';
  const before=bonus?act(s,near,'strike',target):s,command=intent(id==='sneak-attack'?'strike':id,target);
  if(bonus)reject(s,()=>tactic(s,near,command));
  const out=checked(before,near,command),b=out.battle,rolls=b.rolls.slice(before.battle.rolls.length);
  assert(rolls.some(r=>r.actorId==='hero'&&r.kind==='attack'));
  if(bonus)assert(!b.units.hero.bonus);
  if(id==='martial-arts')assert(rolls.some(r=>r.kind==='damage'&&r.sides===4));
  if(id==='war-priest'||id==='tides-of-chaos')eq(out.actors.hero.resources[id],s.actors.hero.resources[id]-1);
  if(id==='tides-of-chaos'){
    eq(rolls.filter(r=>r.kind==='attack').length,1);
    eq(act(s,near,'strike',target).battle.rolls.filter(r=>r.kind==='attack').length,2);
  }
  if(id==='sneak-attack'){
    assert(b.units.hero.sneakUsed&&rolls.some(r=>r.kind==='sneak'&&r.sides===6));
    assert(!act(s,near,'plain-strike',target).battle.units.hero.sneakUsed);
  }
  record(id,cls,'board',bonus?'post-attack bonus with prerequisite and roll':
    id==='sneak-attack'?'opt-in d6 versus plain strike':'one use removes disadvantage');
}
{
  const s=engage(K.defaults('barbarian'),near),r=checked(s,near,intent('rage'));
  eq(r.actors.hero.resources.rage,1);assert(!r.battle.units.hero.bonus);
  const hit=act(r,near,'strike',target);
  eq(act(s,near,'strike',target).foe.hp-hit.foe.hp,2);
  const turn=auto(end(end(hit,near),near),near);assert(turn.battle.units.hero.rageUntil);
  const off=checked(turn,near,intent('end-rage'));
  assert(!off.battle.units.hero.rageUntil&&!off.battle.units.hero.bonus);eq(off.actors.hero.resources.rage,1);
  record('rage','barbarian','board','one use, bonus action and +2 hit damage');
  record('end-rage','barbarian','board','manual end next turn without refund');
}

// A stub is a real observation boundary, never evidence for an eligible
// campaign subject. Require method-specific pricing and reject stale targets.
const senseIds=words('divine-sense detect-evil-and-good detect-magic detect-poison-and-disease mage-hand ritual-detect-magic ritual-detect-poison-and-disease');
const observe=powers.create(E,{
  adjacent,
  targets:s=>s.present?[{key:'test',label:'Test'}]:[],
  apply(s,k,id,key,rows){
    eq([s.present,k,key],[true,'hero','test']);
    E.effect(rows,'test',k,[k],'Test',{id});return true;
  }
});
for(const id of senseIds)for(const cls of owners('actionIds',id)){
  const s=scene(draft(cls,id)),base=id.replace(/^ritual-/,''),before=copy(s.sheets);
  const method=id!==base?'ritual':id==='divine-sense'?'feature':id==='mage-hand'?'cast':'slot';
  s.present=true;
  let command;
  observe.options(s,(op,key,label,verb)=>{
    if(key.id===base&&key.method===method)command={op,key,label,verb};
  });
  assert(command,'Expected a priced synthetic subject offer for '+cls+'/'+id);
  const rows=[];
  s.present=false;reject(s,()=>observe.perform(s,command,[]));s.present=true;
  if(method==='ritual'){
    const blocked=copy(s);blocked.delays.push({at:300});
    reject(blocked,()=>observe.perform(blocked,command,[]));
  }
  const cold=copy(s),again=[];
  observe.perform(s,command,rows);observe.perform(cold,command,again);eq([cold,again],[s,rows]);
  eq(rows[0].data.id,base);eq(rows[0].audience,['hero']);
  eq(s.clock,method==='ritual'?606:method==='cast'?12:6);
  eq(s.sheets.hero.slots[0],before.hero.slots[0]-Number(method==='slot'));
  eq(s.sheets.ally,before.ally);
  if(method==='feature')eq(s.sheets.hero.resources[id],before.hero.resources[id]-1);
  else if(method==='cast')eq(s.members.hero.hand.until,60);
  else eq(s.senses,[{caster:'hero',id:base,until:method==='ritual'?1200:600}]);
  record(id,cls,'synthetic subject',method+' cost, elapsed time, personal result and stale target refusal');
}

{
  const s=engage(draft('warlock','hex')),args={...target,slot:1,ability:'wis'};
  reject(s,()=>act(s,doc,'hex',{...args,ability:'invalid'}));
  const mark=checked(s,doc,intent('hex',args)),a=mark.battle.units.hero;
  eq([a.focus,a.hexAbility,a.expires,a.bonus,a.slots[0]],['hex','wis',601,false,0]);
  const hit=checked(mark,doc,intent('eldritch-blast',target));
  eq(hit.battle.rolls.slice(-2).map(r=>[r.kind,r.sides]),[['eldritch-blast',10],['hex',6]]);
  record('hex','warlock','board','ability choice, bonus, slot, focus and additional d6');
}
for(const cls of owners('actionIds','shillelagh')){
  const d=draft(cls,'shillelagh');
  const wrong=engage(d,near);reject(wrong,()=>act(wrong,near,'shillelagh'));
  const club=edit(d,{[cls==='cleric'?'gear-simple':'gear-primary']:['club'],'gear-ready':['club']});
  const out=checked(engage(club,near),near,intent('shillelagh'));
  eq(out.battle.units.hero.buffs,[{spell:'shillelagh',caster:'hero',left:10,target:'hero',weapon:'club'}]);
  assert(!out.battle.units.hero.bonus);
  eq(checked(out,near,intent('strike',target)).battle.rolls.at(-1).sides,8);
  record('shillelagh',cls,'board','nonwood refusal, held club, ten rounds and d8 strike');
}

// Derived checks have their own negative control. A subclass package only
// proves access to its grants. Child effects have independent rows below.
function badPick(d,key){
  const forged=copy(d);forged.picks['class-'+key]=['invalid'];reject(forged,()=>K.actor(forged));
}
const profile=d=>C.profile(K.actor(d));
for(const [cls,stat] of Object.entries({barbarian:'con',monk:'wis'})){
  const d=K.defaults(cls),p=profile(d);eq([p.kit,p.ac],['unarmored',10+p.mods.dex+p.mods[stat]]);
  const invalid=K.actor(d);invalid.kit='mail';reject(invalid,()=>C.profile(invalid));
  record('unarmored-defense',cls,'profile','AC uses '+stat+' and Dex, forged armor refused');
}
for(const [id,key] of [['expertise','expertise'],['blessings-of-knowledge','knowledge']]){
  const cls=owners('effectIds',id)[0],d=draft(cls,id),p=profile(d),s=scene(d);
  eq(p.expertise.length,2);badPick(d,key);
  for(const skill of p.expertise){
    const r=E.test(s,'hero',skill,12);eq(r.total-r.faces[0],p.mods[C.skillAbilities[skill]]+4);
  }
  record(id,cls,'check','two skill totals use double proficiency, invalid choice refused');
}
for(const [cls,stat] of Object.entries({bard:'cha',cleric:'wis',druid:'wis',sorcerer:'cha',wizard:'int',warlock:'cha'})){
  const d=K.defaults(cls),a=K.actor(d),p=C.profile(a);
  eq([p.casting,p.spellAttack,p.dc],[stat,p.mods[stat]+2,10+p.mods[stat]]);
  const pact=cls==='warlock';eq(a.slots,[pact?1:2,0,0]);
  a.slots[0]=0;eq(C.shortRest(a).slots[0],pact?1:0);
  const bad=copy(a);bad.slots[0]=3;reject(bad,()=>C.profile(bad));
  record(pact?'pact-magic':'spellcasting',cls,'profile','casting modifier, DC, slot cap rejection and short rest helper');
}
const domains={knowledge:'command identify',life:'bless cure-wounds',light:'burning-hands faerie-fire',
  nature:'animal-friendship speak-with-animals',tempest:'fog-cloud thunderwave',
  trickery:'charm-person disguise-self',war:'divine-favor shield-of-faith'};
for(const [key,pair] of Object.entries(domains)){
  const id='domain-'+key,d=draft('cleric',id),a=K.actor(d);
  eq(a.alwaysPrepared,words(pair));assert(words(pair).every(x=>a.prepared.includes(x)));
  eq(a.prepared.length,d.picks['class-prepared'].length+2);
  const forged=copy(d);forged.picks['class-prepared'][0]=words(pair)[0];reject(forged,()=>K.actor(forged));
  record(id,'cleric','package','two extra prepared spells and duplicate refusal');
  if(key==='nature'){
    const p=C.profile(a),check=E.test(scene(d),'hero','Animal Handling',12);
    eq(check.total-check.faces[0],p.mods.wis+2);assert(a.cantrips.includes('produce-flame'));
    badPick(d,'nature-cantrip');
    record('acolyte-of-nature','cleric','check','trained skill roll and bonus cantrip with invalid pick refused');
  }
}
badPick(K.defaults('cleric'),'subclass');
record('divine-domain','cleric','package','seven prepared pairs and invalid domain refused');
for(const [sub,spell] of Object.entries({fiend:'burning-hands',archfey:'faerie-fire','great-old-one':'dissonant-whispers'})){
  const d=subclass('warlock',sub),special=choose(d,'class-known',spell);
  assert(profile(special).prepared.includes(spell));
  const wrong=copy(special);wrong.picks['class-subclass']=[sub==='fiend'?'archfey':'fiend'];
  reject(wrong,()=>K.actor(wrong));
  record('patron-'+sub,'warlock','package','expanded known spell qualified, other patron refused');
}
badPick(K.defaults('warlock'),'subclass');
record('otherworldly-patron','warlock','package','three distinct lists and invalid patron refused');
{
  const d=K.defaults('sorcerer'),drake=profile(d),wild=subclass('sorcerer','wild-magic'),p=profile(wild);
  eq([drake.maxHp,drake.ac],[p.maxHp+1,p.ac+3]);assert(!drake.features.includes('tides-of-chaos'));
  eq(K.actor(wild).resources['tides-of-chaos'],1);
  assert(drake.languages.includes('Draconic')&&!p.languages.includes('Draconic'));
  badPick(d,'dragon');badPick(d,'subclass');
  const bad=K.actor(wild);bad.hp=drake.maxHp;reject(bad,()=>C.profile(bad));
  record('draconic-resilience','sorcerer','profile','+1 HP, +3 unarmored AC and wrong origin HP cap refused');
  for(const id of ['draconic-bloodline','sorcerous-origin','wild-magic'])
    record(id,'sorcerer','package','origin-specific resources and defense, invalid selection refused');
  record('dragon-ancestor','sorcerer','language','Draconic granted and invalid choice refused');
}
for(const [cls,id,language] of [['ranger','favored-enemy','Deep Speech'],['rogue','thieves-cant','Thieves’ Cant'],['druid','druidic','Druidic']]){
  assert(profile(K.defaults(cls)).languages.includes(language));assert(!profile(K.defaults('fighter')).languages.includes(language));
  record(id,cls,'language','trained language granted, absent on control');
}
{
  // Control the patron separately from the full public journal runs below.
  for(const sub of ['fiend','great-old-one']){
    const s=engage(subclass('warlock',sub)),T=createTactics(S.map(doc).adapter(s));
    s.battle.units.guardian.hp=1;
    const b=T.step(s.battle,'hero',intent('eldritch-blast',target));
    eq(b.units.guardian.hp,0);assert(!b.units.ally.buffs);
    if(sub==='fiend')eq(b.units.hero.buffs,[{spell:'dark-ones-blessing',caster:'hero',target:'hero',hp:4}]);
    else assert(!b.units.hero.buffs);
  }
  record('dark-ones-blessing','warlock','controlled combat','finisher only, no grant on other patron');

  // Both members have the same patron, so attribution cannot rely on class alone.
  const id='dark-ones-blessing';
  for(const [seed,finisher] of [[1408,'ally'],[1472,'hero']]){
    let s=engage(subclass('warlock','fiend'),doc,seed);
    eq(s.foe.hp,s.battle.units.guardian.maxHp);
    const buff={spell:id,caster:finisher,target:finisher,hp:4};
    for(let i=0;i<18;i++){
      const k=s.battle.active,u=s.battle.units[k];
      assert(s.foe.hp>0);
      for(const owner of ['hero','ally'])assert(!s.battle.units[owner].buffs?.some(f=>f.spell===id));
      const command=k==='guardian'?{kind:'auto'}:u.slots[0]?intent('hex',{slot:1,...target}):
        u.action?intent('eldritch-blast',target):intent('end');
      if(i===17){
        eq(k,finisher);eq(command,intent('eldritch-blast',target));
        replay(s,doc);
        const early=copy(s);
        early.battle.units[finisher].buffs=[buff];
        reject(early,()=>S.validate(doc,early));
      }
      s=i===17?checked(s,doc,command):tactic(s,doc,command);
    }
    eq([s.revision,s.history.length,s.foe.hp,s.buffs],[19,19,0,[buff]]);
    const other=finisher==='hero'?'ally':'hero',forged=copy(s);
    forged.buffs=[{...buff,caster:other,target:other}];
    reject(forged,()=>S.validate(doc,forged));
    record(id,'warlock','board',finisher+' finishes from a full-HP start in 18 decisions, only the finisher receives 4 temporary HP, replay rejects an early or reassigned grant');
  }
}

{
  const style=name=>draft('fighter','style-'+name),base=profile(style('protection'));
  badPick(K.defaults('fighter'),'style');
  for(const name of ['archery','dueling','defense']){
    const p=profile(style(name)),bow=p=>p.attacks.find(w=>w.id==='crossbow').bonus;
    eq([p.ac-base.ac,bow(p)-bow(base),p.damage-base.damage],
      [Number(name==='defense'),2*Number(name==='archery'),2*Number(name==='dueling')]);
    record('style-'+name,'fighter','profile','isolated AC, ranged bonus and melee damage versus other style');
  }
  const map={...doc,start:{hero:[2,1],ally:[2,2]}};
  for(const name of ['dueling','two-weapon-fighting']){
    const pair=edit(style(name),{'gear-martial':['shortsword'],'gear-offhand':['shortsword']});
    const s=engage(pair,map,1356),ready=act(s,map,'pair-shortsword');
    const follow=intent('offhand-shortsword',target);
    reject(ready,()=>tactic(ready,map,follow));
    const hit=act(ready,map,'strike',target),spent=checked(hit,map,follow);
    eq(hit.foe.hp-spent.foe.hp,spent.battle.rolls.at(-1).value+(name==='dueling'?0:3));
    reject(spent,()=>tactic(spent,map,follow));
    record('style-'+name,'fighter','board','offhand damage modifier and bonus timing');
  }
  const great=d=>engage(edit(d,{'gear-martial':['greatsword']}),map,1521);
  const command=intent('reroll-greatsword',target),wrong=great(style('defense'));
  reject(wrong,()=>tactic(wrong,map,command));
  const out=checked(great(style('great-weapon-fighting')),map,command);
  eq(out.battle.rolls.slice(-6).map(r=>r.value),[1,6,6,1,2,6]);
  record('style-great-weapon-fighting','fighter','board','optional reroll outcome and wrong style refused');
  record('fighting-style','fighter','package','six differentiated styles and invalid selection refused');
}

for(const cls of owners('actionIds','longstrider')){
  const s=engage(draft(cls,'longstrider'));
  const after=checked(s,doc,intent('longstrider',{target:'hero',slot:1}));
  eq(after.battle.units.hero.move,s.battle.units.hero.move+10);
  eq(after.battle.units.ally.move,s.battle.units.ally.move);
  eq(after.actors.hero.slots[0],s.actors.hero.slots[0]-1);
  record('longstrider',cls,'board','ten extra feet for the recipient only');
}
for(const cls of owners('actionIds','true-strike')){
  const s=engage(draft(cls,'true-strike'),near,1847);
  const marked=checked(s,near,intent('true-strike',target));
  eq(marked.battle.units.hero.expires,2);assert(marked.battle.units.guardian.studied);
  const turn=auto(end(end(marked,near),near),near),attack=checked(turn,near,intent('strike-unarmed',target));
  eq(attack.battle.rolls.slice(turn.battle.rolls.length).filter(r=>r.kind==='attack').length,2);
  assert(!attack.battle.units.hero.focus&&!attack.battle.units.guardian.studied);
  record('true-strike',cls,'board','next turn advantage used once, concentration clears');
}

{
  const d=K.defaults('rogue'),skilled=choose(d,'class-expertise','thieves');
  for(const [owner,n] of [[d,2],[skilled,4]]){
    const r=E.test(scene(owner),'hero','Thieves',12);
    eq(r.total-r.faces[0],profile(owner).mods.dex+n);
  }
  record('expertise','rogue','check','tools double proficiency versus ordinary trained use');
}


// Expensive components must come from the caster's accepted starting funds.
// Check legal purchases in the editor, then use that exact build at runtime.
function shop(d,...purchases){
  const picks={'gear-mode':['funds']};
  const dice={sorcerer:3,wizard:4,bard:5,cleric:5};
  for(let i=1;i<=dice[d.cls];i++)picks['gear-die-'+i]=['4'];
  purchases.forEach((item,i)=>picks['gear-buy-'+(i+1)]=[item]);
  return edit(d,picks);
}
for(const cls of owners('actionIds','chromatic-orb')){
  const id='chromatic-orb',d=draft(cls,id),stone='diamond-50';
  const paid=shop(d,stone,...(cls==='wizard'?['book']:[]));
  const s=engage(paid,doc,1835),caster=s.actors.hero;
  eq(C.profile(caster).copper,cls==='wizard'?6000:7000);
  eq(caster.inventory.filter(i=>i.type===stone).map(i=>i.quantity),[1]);
  const noStone=S.step(doc,S.create(doc,1835,cls,party(d,paid)),{kind:'engage'});
  assert(noStone.battle.units.ally.profile.orbDiamond&&!noStone.battle.units.hero.profile.orbDiamond);
  const aim={...target,slot:1};
  const rule=createTactics(S.map(doc).adapter(noStone));
  assert.match(rule.preview(noStone.battle,{action:id,...aim,element:'fire'}).reason,/diamond/i);
  reject(noStone,()=>act(noStone,doc,id,{...aim,element:'fire'}));
  for(const element of ['acid','cold','fire','lightning','poison','thunder']){
    const out=checked(s,doc,intent(id,{...aim,element})),a=out.actors.hero;
    const rolls=out.battle.rolls.slice(s.battle.rolls.length);
    eq(rolls.map(r=>[r.kind,r.actorId,r.sides,r.value]),
      [[id,'hero',20,12],[id,'hero',8,3],[id,'hero',8,6],[id,'hero',8,3]]);
    eq(s.foe.hp-out.foe.hp,12);
    eq([out.battle.units.hero.action,a.slots[0],out.actors.ally.slots[0]],[false,1,2]);
    eq(a.inventory,caster.inventory);
    assert(out.battle.log.some(line=>line.includes('Chromatic Orb · '+element)));
  }
  reject(s,()=>act(s,doc,id,aim));reject(s,()=>act(s,doc,id,{...aim,element:'radiant'}));
  record(id,cls,'board','six explicit elements, owner purchase, one 3d8 hit without bounce, reusable diamond, other owner refused');
}
{
  const id='sanctuary',d=draft('cleric',id),ward=(s,t)=>checked(s,near,intent(id,{slot:1,target:t}));
  const s=engage(d,near),self=ward(s,'hero');
  const a=self.battle.units.hero;
  eq([a.action,a.bonus,a.slots[0],a.sanctuaryDC],[true,false,1,13]);
  eq(a.buffs,[{spell:id,target:'hero',caster:'hero',left:10}]);
  const ally=ward(s,'ally');
  eq(ally.battle.units.ally.buffs,[{spell:id,target:'ally',caster:'hero',left:10}]);
  eq(ally.actors.ally.slots[0],2);
  const turn=end(self,near);
  reject(turn,()=>act(turn,near,id,{slot:1,target:'hero'}));
  const lost=auto(end(ward(turn,'ally'),near),near);replay(lost,near);
  // The attacker fails both Wisdom saves and loses the attack.
  eq(lost.battle.rolls.slice(s.battle.rolls.length).map(r=>[r.actorId,r.kind,r.value]),
    [['guardian','sanctuary-save',10],['guardian','sanctuary-save',8]]);
  for(const k of ['hero','ally']){
    eq(lost.actors[k].hp,s.actors[k].hp);eq(lost.battle.units[k].buffs[0].left,9);
  }
  const passed=auto(end(end(ward(engage(d,near,1834),'hero'),near),near),near);
  replay(passed,near);
  eq(passed.battle.rolls.slice(s.battle.rolls.length, s.battle.rolls.length+2).map(r=>r.kind),['sanctuary-save','attack']);
  assert(passed.actors.hero.hp<s.actors.hero.hp);
  const broken=checked(self,near,intent('strike',target));
  assert(!broken.battle.units.hero.sanctuaryDC&&!broken.battle.units.hero.buffs);
  record(id,'cleric','board','self and ally wards, bonus and slot, duplicate refused, attacker WIS success and failure, ten rounds, hostile action removes ward');
  const room=scene(d),find=(s,id,t)=>offered(s).find(c=>c.key.id===id&&c.key.target===t);
  P.perform(room,find(room,'guidance','hero'),[]);
  const choice=find(room,id,'ally');assert(choice);
  const blocked=copy(room);blocked.openEdge=false;
  assert(!find(blocked,id,'ally')&&find(blocked,id,'hero'));
  reject(blocked,()=>P.perform(blocked,choice,[]));
  const cold=copy(room),start=room.clock;
  P.perform(room,choice,[]);P.perform(cold,choice,[]);eq(room,cold);
  eq([room.clock-start,room.sheets.hero.slots[0],room.sheets.ally.slots[0]],[6,1,2]);
  eq(powers.aids(room).map(x=>x.id),['guidance']);
  eq(room.buffs,[{spell:id,target:'ally',caster:'hero',left:9}]);
  reject(room,()=>P.perform(room,choice,[]));
  const life=require('../campaign/dm-house-lifecycle43.cjs'),enter=copy(room);
  eq(life.enter(enter,{party:['ally']}).buffs,room.buffs);assert(!enter.buffs);
  E.tick(room,54,[]);assert(!room.buffs&&find(room,id,'ally'));
  record(id,'cleric','power','passable edge, slot, keeps concentration, waiting caster, 54s transfer and expiry');
}
// Use a noncaster as the second member so a forged transfer cannot
// accidentally describe a different legitimate Jump spell.
for(const cls of owners('actionIds','jump')){
  const id='jump',d=draft(cls,id),ally=K.defaults('fighter'),s=scene(d,ally);
  const find=(state,target)=>offered(state).find(c=>c.key.id===id&&c.key.target===target);
  const cmd=find(s,'ally');assert(cmd&&find(s,'hero'));eq(cmd.key.amount,1);
  const poor=scene(edit(d,{'gear-mode':['funds']}),ally);
  assert(!find(poor,'ally'));reject(poor,()=>P.perform(poor,cmd,[]));
  for(const change of [
    x=>{x.openEdge=false},x=>{x.members.ally.position=[1,2,0]},x=>{x.actor='ally'},
    x=>{x.sheets.hero.slots[0]=0}
  ]){
    const blocked=copy(s);change(blocked);reject(blocked,()=>P.perform(blocked,cmd,[]));
  }
  const before=copy(s),again=copy(s),events=[],second=[];
  P.perform(s,cmd,events);P.perform(again,cmd,second);eq([s,events],[again,second]);
  eq(s.sheets.ally,before.sheets.ally);eq(s.members,before.members);
  eq([s.clock,s.sheets.hero.slots[0]],[6,before.sheets.hero.slots[0]-1]);
  const row={spell:id,caster:'hero',target:'ally',left:9};
  eq(s.buffs,[row]);assert(!find(s,'ally'));reject(s,()=>P.perform(s,cmd,[]));
  const L=require('../campaign/dm-house-lifecycle43.cjs');
  const map=S.create(doc,1832,cls,s.partyBuild);map.actors=copy(s.sheets);
  const rules=createTactics(S.map(doc).adapter(map)),plain=rules.create(map,map.floor);
  const transfer=copy(s);Object.assign(map,L.enter(transfer,{party:['hero','ally']}));
  assert(!transfer.buffs);
  const b=rules.create(map,map.floor);eq(b.units.ally.buffs,[row]);assert(!b.units.hero.buffs);
  for(const k of ['hero','ally']){
    const unit=x=>[x.units[k].q,x.units[k].r,x.units[k].move,x.units[k].profile.speed];
    eq(unit(b),unit(plain));
  }
  const forged=copy(map);forged.buffs[0].caster='ally';
  reject(forged,()=>rules.create(forged,forged.floor));
  const out=rules.step(b,rules.owner(b),intent('withdraw'));
  eq(out.result,'withdrawal');eq(rules.buffs(out),[{...row,left:8}]);
  E.tick(s,53,[]);assert(powers.buff(s,'ally',id));
  E.tick(s,1,[]);assert(!powers.buff(s,'ally',id)&&find(s,'ally'));
  record(id,cls,'power','one slot, passable touch, duplicate and missing focus refused, no movement, combat transfer and withdrawal, 60s expiry');
}
for(const cls of owners('actionIds','create-or-destroy-water')){
  const id='create-or-destroy-water',kit=require('../campaign/session-kit43.cjs');
  const d=edit(draft(cls,id),{'gear-pack':['explorer']}),s=scene(d);
  const stock=s.members.hero.equipment,a=s.sheets.hero,before=copy(s);
  const focus=a.inventory.find(i=>i.type===(cls==='cleric'?'amulet':'mistletoe'));
  assert(focus);eq([kit.waterskins(a.inventory),stock.water],[1,1]);
  const find=s=>offered(s).find(c=>c.key.id===id);
  for(const mode of ['destroy','create']){
    const cmd=find(s),destroy=mode==='destroy';
    eq([cmd.key.mode,cmd.key.target,cmd.key.amount],[mode,'hero',1]);
    assert.match(cmd.label,/4 pints/);
    const noFocus=copy(s);noFocus.members.hero.spentGrant=focus.id;
    assert(!find(noFocus));reject(noFocus,()=>P.perform(noFocus,cmd,[]));
    reject(s,()=>P.perform(s,{...cmd,key:{...cmd.key,target:'ally'}},[]));
    reject(s,()=>P.perform(s,{...cmd,key:{...cmd.key,mode:destroy?'create':'destroy'}},[]));
    const cold=copy(s),events=[],again=[];
    P.perform(s,cmd,events);P.perform(cold,cmd,again);eq([s,events],[cold,again]);
    eq([events.at(-1).data.mode,s.clock,a.slots[0],stock.water,kit.account(a.inventory,stock).spent],
      [mode,destroy?6:12,destroy?1:0,destroy?0:1,destroy?400:0]);
    eq(a.inventory,before.sheets.hero.inventory);
    eq(s.members.ally,before.members.ally);eq(s.sheets.ally,before.sheets.ally);
    reject(s,()=>P.perform(s,cmd,[]));
  }
  assert(!find(s));
  record(id,cls,'power','own four-pint waterskin emptied and refilled, container kept, load restored, wrong target and missing focus refused');
}
for(const cls of owners('actionIds','thaumaturgy')){
  const id='thaumaturgy',d=draft(cls,id);
  for(const kind of ['torch','candle','oil']){
    const base=scene(d);base.members.ally.light={kind,until:600};
    assert(!offered(base).some(c=>c.key.id===id));
    const m=base.members.hero;
    m.light={kind,until:180};
    const colors=offered(base).filter(c=>c.key.id===id);
    eq(sorted(colors.map(c=>c.key.tint)),['blue','green','violet']);
    for(const cmd of colors){
      const s=copy(base),rows=[],before=copy(base);
      P.perform(s,cmd,rows);P.perform(before,cmd,[]);eq(s,before);
      eq(s.members.hero.light,{kind,until:180,tint:{color:cmd.key.tint,until:60}});
      eq([s.clock,rows.at(-1).data.tint],[6,cmd.key.tint]);
      eq(s.members.ally.light,base.members.ally.light);
      eq(s.members.hero.equipment,m.equipment);eq(s.sheets.hero.slots,base.sheets.hero.slots);
      reject(s,()=>P.perform(s,cmd,[]));
      const undo=offered(s).find(c=>c.key.id===id&&c.key.tint==='end');
      const cleared=copy(s);P.perform(cleared,undo,[]);eq(cleared.members.hero.light,m.light);
      E.tick(s,54,[]);assert(!powers.describe(s,'hero').some(t=>t.includes('Thaumaturgy')));
      eq(s.members.hero.light.until,180);reject(s,()=>P.perform(s,undo,[]));
    }
    const dim=copy(base);dim.members.hero.light.until=24;
    P.perform(dim,colors[0],[]);eq(dim.members.hero.light.tint.until,24);
    E.tick(dim,18,[]);assert(!dim.members.hero.light);
  }
  record(id,cls,'lighting','three colors on own torch, candle and oil, restore, expiry capped by fuel, ally-only and stale use refused');
}
for(const cls of owners('actionIds','identify')){
  const d=draft(cls,'identify'),material={wizard:'wand',cleric:'amulet',bard:'flute'}[cls];
  const paid=shop(d,'pearl-100',material,...(cls==='wizard'?['book']:[]));
  const s=scene(paid),a=s.sheets.hero;
  const find=(x,method)=>offered(x).find(c=>c.key.id==='identify'&&c.key.method===method);
  assert(!find(s,'slot')&&!find(s,'ritual'));
  s.buffs=[{target:'hero',caster:'ally',spell:'longstrider',left:600},
    {target:'ally',caster:'ally',spell:'mage-armor',left:400}];
  for(const method of ['slot','ritual']){
    const ritual=method==='ritual',cost=ritual?660:60,cmd=find(s,method);
    assert(cmd,cls+'/'+method);eq(cmd.key.subject,'self');
    const run=copy(s),again=copy(s),rows=[],second=[];
    reject(s,()=>P.perform(s,{...cmd,key:{...cmd.key,subject:'ally'}},[]));
    for(const type of ['pearl-100',material,...(ritual&&cls==='wizard'?['book']:[])]){
      const absent=copy(s);
      const item=a.inventory.find(i=>i.type===type&&i.quantity>0);assert(item);
      absent.members.hero.spentGrant=item.id;
      assert(!find(absent,method));reject(absent,()=>P.perform(absent,cmd,[]));
    }
    const tooShort=copy(s);tooShort.buffs[0].left=cost/6;
    reject(tooShort,()=>P.perform(tooShort,cmd,[]));
    const interrupted=copy(s);interrupted.delays.push({at:cost});
    reject(interrupted,()=>P.perform(interrupted,cmd,[]));
    P.perform(run,cmd,rows);P.perform(again,cmd,second);eq([run,rows],[again,second]);
    eq(run.clock,cost);eq(run.sheets.hero.slots[0],a.slots[0]-Number(!ritual));
    eq(run.sheets.hero.inventory,a.inventory);eq(run.sheets.ally,s.sheets.ally);
    eq(rows.at(-1).audience,['hero']);
    eq(rows.at(-1).data,{method,slot:ritual?0:1,spells:['longstrider']});
    record(ritual?'ritual-identify':'identify',cls,'personal identification',
      'active self spell only, reusable pearl and material, '+cost+' seconds, interruption and expiry refused'+
      (ritual&&cls==='wizard'?', spellbook required':''));
  }
}

// Public communication reducer only. Supply the same revision increments as
// confirmation and the immediate switch, without opening a host or journal.
const signalIds=words('message awakened-mind druidic thieves-cant');
for(const id of signalIds)for(const cls of owners('effectIds',id)){
  const d=draft(cls,id),s=scene(d),duration=id==='thieves-cant'?24:6;
  const find=(x,name=id)=>offered(x).find(c=>c.key.id===name);
  const cmd=find(s);assert(cmd,cls+'/'+id);
  eq([cmd.key.target,cmd.key.signal],['ally','together']);
  for(const key of ['openEdge','distance','dark','unconscious','stale']){
    const blocked=copy(s);
    if(key==='openEdge')blocked.openEdge=false;
    if(key==='distance')blocked.members.ally.position=[1,2,0];
    if(key==='dark')delete blocked.members.hero.light;
    if(key==='unconscious')blocked.members.ally.fallen=true;
    if(key==='stale')blocked.revision++;
    reject(blocked,()=>P.perform(blocked,cmd,[]));
  }
  if(id==='thieves-cant'||id==='druidic'){
    const other=scene(d,K.defaults('fighter'));assert(!find(other));
    reject(other,()=>P.perform(other,cmd,[]));
  }
  if(id==='message'){
    const without=scene(shop(d));
    assert(!find(without));reject(without,()=>P.perform(without,cmd,[]));
  }
  if(id==='awakened-mind')assert(!find(scene(subclass('warlock','fiend'))));
  reject(s,()=>P.perform(s,{...cmd,key:{...cmd.key,signal:'invented'}},[]));
  const copyOf=copy(s),lines=[],again=[],sheets=copy(s.sheets);
  P.perform(s,cmd,lines);P.perform(copyOf,cmd,again);eq([s,lines],[copyOf,again]);
  eq(s.sheets,sheets);eq(s.clock,duration);
  eq(lines.at(-1).data,{actor:'hero',id,target:'ally',signal:'together',seconds:duration});
  eq(lines.at(-1).audience,['hero','ally']);
  reject(s,()=>P.perform(s,cmd,[]));
  s.actor='ally';s.revision+=3;
  if(id==='message'){
    const reply=find(s,'message-reply');assert(reply);
    const expired=copy(s);expired.revision++;reject(expired,()=>P.perform(expired,reply,[]));
    const moved=copy(s);moved.members.ally.position=[1,0,1];reject(moved,()=>P.perform(moved,reply,[]));
    const answer=[];P.perform(s,reply,answer);
    eq([s.clock,answer.at(-1).data.target,answer.at(-1).data.actor],[duration,'hero','ally']);
    assert(!s.whisper);reject(s,()=>P.perform(s,reply,[]));
  }else{
    assert(!find(s,'message-reply')&&!s.whisper);
    const reverse=find(s);assert(reverse);eq(reverse.key.target,'hero');
    P.perform(s,reverse,[]);eq(s.clock,2*duration);
  }
  record(id,cls,'companion signal',duration+' seconds, closed edge, distance, darkness and stale refusal, '+
    (id==='message'?'one optional same-round reply with material check':
      id==='awakened-mind'?'one-way, wrong patron refused':'both members must know the language'));
}

// Reviewed routes and scope. Nothing here grants credit. Every nonmissing
// row must have executed the relevant checks above for every indexed class.
const routes=new Map(),gaps=new Map(),hold=new Map();
function route(list,context,handler,remaining){
  for(const id of typeof list==='string'?words(list):list){
    assert(!routes.has(id)&&ids.includes(id),id);routes.set(id,{context,handler,remaining});
  }
}
function gap(list,context,remaining){
  for(const id of words(list)){
    assert(!gaps.has(id)&&ids.includes(id),id);
    gaps.set(id,{context,handler:null,remaining});
  }
}
function limit(list,why){
  for(const id of typeof list==='string'?words(list):list){
    assert(!hold.has(id)&&ids.includes(id),id);hold.set(id,why);
  }
}
const T='game/tactics.js',A='game/creator-casting43.js',B='game/creator-combat43.js',
  R='game/creator-rules.js',G='game/creator-gear.js',L='game/creator-classes.js',
  H='campaign/dm-house-events43.cjs',PWR='campaign/session-powers43.cjs';
route(personal,'personal power',PWR+' options → perform','Check transfer into and out of an encounter and any interrupted duration.');
route('disciple-of-life','healing rider',PWR+' perform → heal','Check the same bonus in tactical healing and higher slots.');
route('light','lighting',H+' lights → ignite','Check specific eligible light sources and replacement.');
route('thaumaturgy','lighting',PWR+' options → perform → describe','Check the other environmental uses before granting them.');
limit('thaumaturgy','Temporary color on the caster’s own torch, candle or oil only. Early removal and fuel expiry checked.');
route('identify ritual-identify','personal identification',PWR+' → campaign/session-senses43.cjs personal / options / perform',
  'No general item, companion or other creature identification path established.');
limit('identify ritual-identify','Active personal spells only. Pearl, material, time and Wizard ritual book checked independently.');
route(signalIds,'companion signal',PWR+' → campaign/session-signals43.cjs options / perform',
  'Only preset exchanges on an approved edge. Verify the actual host switch and measured adjacency separately.');
limit('message','Adjacent companion only. One optional immediate reply. No remote or arbitrary message path proved.');
limit('awakened-mind','One-way preset signal to an adjacent companion. No broader recipient handling proved.');
limit('druidic thieves-cant','Both companions must share the secret language. No persistent message or decoding path proved.');
route('chromatic-orb','attack spell',T+' cast → '+A+' orbBlock / cast',
  'Check additional resistance and immunity cases with the purchased component.');
route('sanctuary','protection',T+' hostileTarget → '+A+' permitsTarget / endSanctuary',
  'See separate room attack evidence for the approved profiles. Check area exclusions on applicable encounters.');
route('jump','movement',PWR+' options → perform → campaign/dm-house-lifecycle43.cjs enter',
  'The room adapter handles standing distance separately. Retain movement, discovery, occupancy and landing restrictions.');
route('create-or-destroy-water','personal power',PWR+' options → perform → campaign/session-kit43.cjs waterskins / account',
  'Only a carried container is eligible. Other uses require a distinct approved context.');
limit('create-or-destroy-water','One personal four-pint waterskin. No broader water or weather changes established.');
route('druidcraft prestidigitation','lighting',PWR+' options → perform','Check other approved environmental effects and ownership.');
limit('druidcraft prestidigitation','Ignition of personal supplies only. Other uses have no demonstrated binding.');
route('arcane-recovery','rest','campaign/session-rest43.cjs slots → perform → game/characters.js shortRest','Requires an authorized short rest and book. No current rest window.');
limit('arcane-recovery','Helper only. The House denies rest windows.');
route(senseIds,'subject',PWR+' → campaign/session-senses43.cjs → campaign/dm-house-subjects43.cjs',
  'Compare against an eligible approved subject and a denied one in the host. Rituals require an uninterrupted interval.');
limit(senseIds,'Cost, timing and result delivery verified with a synthetic target. See separate host evidence for approved subjects.');
route('fire-bolt magic-missile ray-of-frost','attack spell',T+' cast','Check additional target, resistance and range cases where applicable.');
route(Object.keys(attacks).filter(id=>!routes.has(id)),'attack spell',T+' cast → '+A+' cast',
  'Check other saves, immunity and secondary effects not exercised here.');
route('blade-ward spare-the-dying','support spell',T+' cast → '+A+' cast','Check status removal and interruption at boundary conditions.');
route('heroism divine-favor bless shield-of-faith expeditious-retreat','concentration',T+' cast → breakFocus',
  'Check interruption, overlapping targets and all exit paths.');
route('bane faerie-fire witch-bolt true-strike hex','hostile concentration',T+' cast → '+A+' markFocus / clearFocus',
  'Check interrupted or overlapping focus and follow-up use on eligible targets.');
route('shillelagh','equipment effect',A+' grantBuff → enchanted / released','Check weapon swaps and expiry across exit.');
limit('dissonant-whispers','Audible wolf and safe retreat verified. Retreats needing an interrupted movement decision remain unavailable.');
route('shield hellish-rebuke feather-fall protection style-protection','reaction',T+' react',
  'Check trigger eligibility and combined pending choices in the target encounter.');
route('warding-flare wrath-of-the-storm','reaction',B+' offerFlare / offerWrath → reaction',
  'Check eligible and excluded attackers and secondary damage choices in the host.');
limit('warding-flare','Public trigger works. The current House opponent is ineligible per the DM handoff.');
route('rage end-rage war-priest martial-arts fey-presence','class action',B+' actions → perform',
  'Check optional timing, disabled circumstances and resource reset.');
route('tides-of-chaos','class action',B+' actions → perform',
  'Check host persistence and resource reset separately. Wild Magic Surge has its own effect ID.');
route('sneak-attack','strike rider',T+' sneakDice → finishStrike','Check ranged and opportunity timing with separate owners.');
route('dark-ones-blessing','defeat trigger',B+' damage → '+A+' darkBlessing',
  'Check defeat attribution after reactions and reflected damage, then transfer in the host.');
route('unarmored-defense style-archery style-defense style-dueling draconic-resilience','equipment and profile',
  G+' → '+R+' review','Check alternative loadouts, armor changes and derived values after growth.');
route('style-two-weapon-fighting style-great-weapon-fighting','strike rider',T+' strike → finishStrike',
  'Check alternate weapons, eligibility and repeated attacks.');
route('expertise blessings-of-knowledge acolyte-of-nature','skill check',L+' resolve → '+R+' review → game/dm-rules.js → '+H+' test',
  'Check overlapping background grants and additional legal picks.');
route('spellcasting pact-magic','caster profile',R+' review / refresh → game/characters.js shortRest',
  'Individual spells and recovery permissions have separate coverage.');
route('dragon-ancestor favored-enemy','language',L+' resolve → '+R+' review',
  'Needs an approved check or subject that consumes the grant.');
limit('dragon-ancestor','Language only. No proven specialized social check.');
limit('favored-enemy','Language only. No matching enemy tracking or recall check proved.');
const packages=words('divine-domain fighting-style draconic-bloodline sorcerous-origin wild-magic otherworldly-patron patron-fiend patron-archfey patron-great-old-one').concat(Object.keys(domains).map(k=>'domain-'+k));
route(packages,'grant package',L+' resolve → '+R+' review',
  'Review each child effect independently. The package does not execute the child actions.');
limit(packages,'Verified selection constraint and derived grant only. Never infer playability of descendants.');

gap('color-spray sleep tashas-hideous-laughter command','combat resolution',
  'Bind eligible target, cost, roll or save, resulting damage or condition and release.');
gap('entangle fog-cloud grease','area control','Bind legal area and occupants, movement or sight effects, saves and expiry.');
gap('protection-from-evil-and-good','protection','Check eligibility and material first, then enforce targeting or attack restrictions and end conditions.');
gap('animal-friendship charm-person friends speak-with-animals','creature or communication',
  'Needs an eligible recipient, range, communication or response rules and any required save or expiry.');
gap('comprehend-languages illusory-script','object or text',
  'Needs an approved object or text, components, elapsed time and a bounded result.');
gap('mending purify-food-and-drink','object change',
  'Needs an eligible material or item and a durable bounded change.');
gap('dancing-lights disguise-self minor-illusion silent-image','perception or display',
  'Needs a constrained local effect, observers, visibility and applicable duration.');
gap('alarm find-familiar tensers-floating-disk unseen-servant','persistent world effect',
  'Requires an approved location, trigger or entity, component checks, duration and cleanup.');
gap('ritual-alarm ritual-comprehend-languages ritual-find-familiar ritual-illusory-script ritual-purify-food-and-drink ritual-speak-with-animals ritual-tensers-floating-disk ritual-unseen-servant',
  'ritual','Base effect unresolved. Bind ritual eligibility, additional time, interruption and no slot charge separately.');
gap('natural-explorer','terrain','Selection persists. No matching terrain or travel check consumer demonstrated.');
gap('wild-magic-surge','trigger','No deterministic trigger, roll or resolution binding established.');
eq(sorted([...routes.keys(),...gaps.keys()]),ids);eq(routes.size+gaps.size,ids.length);
eq(sorted(proofs.keys()),sorted(routes.keys()));
for(const key of hold.keys())assert(routes.has(key));

const aliases={
  'second-wind':'wind in combat',protection:'reaction from shielded ally',
  'sneak-attack':'strike versus plain-strike','fey-presence':'fey-charm / fey-frighten',
  'end-rage':'only while raging','war-priest':'after Attack','martial-arts':'after qualifying Attack',
  'tides-of-chaos':'primary attack / tides-attack / tides-save / tides-hold / tidesReady on initiative',
  'lay-on-hands':'amount-specific actions',
  'warding-flare':'before an eligible attack','wrath-of-the-storm':'reaction → wrath-type',
  shield:'on a qualifying hit','feather-fall':'reaction to falling','hellish-rebuke':'after damage',
  light:'magic in lights','divine-sense':'feature on eligible subject','mage-hand':'cast / move',
  'arcane-recovery':'after permitted short rest'
};
const secondary={
  jump:'campaign/dm-house-incidents43.cjs jumpLanding → timed distance check only',
  'second-wind':T+' wind',light:T+' cast','mage-hand':'game/square.js canMageHand (public fixture only)',
  'lay-on-hands':B+' perform','bardic-inspiration':B+' perform / resolve','disciple-of-life':A+' cast',
  'tides-of-chaos':PWR+' perform / prepareCheck → campaign/dm-house-lifecycle43.cjs enter / sync → '+T+' create / preview / testRoll',
  sanctuary:PWR+' perform → campaign/dm-house-lifecycle43.cjs enter'
};
for(const id of words('mage-armor armor-of-agathys false-life longstrider cure-wounds healing-word produce-flame'))
  secondary[id]=T+' cast → '+A+' cast';
function related(id,checks){
  const files=new Set();
  if(id==='jump')files.add('dm-house');
  for(const {scope} of checks){
    if(scope==='power'||['tides-of-chaos','druidcraft','prestidigitation','thaumaturgy'].includes(id))files.add('powers');
    if(scope==='companion signal')files.add('signals');
    if(scope==='rest helper')files.add('rest');
    if(scope==='synthetic subject'||scope==='personal identification')files.add('senses');
    if(scope==='two casters'||['shield','feather-fall'].includes(id))files.add('two-casters');
    if(scope==='board'||scope==='reaction'||scope==='controlled combat'){
      if(id==='sanctuary')files.add('sanctuary');
      else if(id==='chromatic-orb')files.add('orb');
      else if(id.startsWith('style-')||id==='protection')files.add('loadout');
      else if(id==='sneak-attack')files.add('weapon-profile');
      else if(routes.get(id).handler.startsWith(B+' '))files.add('combat');
      else files.add('casting');
    }
  }
  return sorted(files).map(name=>'tests/production-'+name+'43.cjs');
}
const rows=ids.map(id=>{
  const checks=proofs.get(id)||[],classes=owners('effectIds',id),actionClasses=owners('actionIds',id);
  const status=gaps.has(id)?'missing':hold.has(id)?'candidate':'verified';
  const entry=routes.get(id)||gaps.get(id);
  if(status!=='missing')eq(sorted(checks.map(p=>p.cls)),classes,'unproved class for '+id);
  else if(actionClasses.length){
    const seen=Object.values(availability[id]).some(x=>x.board!=='absent'||x.power);
    assert(!seen,'New offer needs a reviewed binding and independent proof for '+id);
  }
  const alias=id.startsWith('ritual-')&&!gaps.has(id)?id.slice(7)+' / ritual':aliases[id];
  return {id,action:actionClasses.length>0,classes,actionClasses,status,...entry,
    ...(id.startsWith('ritual-')?{baseEffect:id.slice(7)}:{}),
    ...(alias?{alias}:{}),...(secondary[id]?{additionalHandler:secondary[id]}:{}),
    ...(hold.has(id)?{limit:hold.get(id)}:{}),...(availability[id]?{offers:availability[id]}:{}),
    checks,relatedSuites:related(id,checks)};
});
const counts=list=>({total:list.length,...Object.fromEntries(['verified','candidate','missing']
  .map(key=>[key,list.filter(x=>x.status===key).length]))});
const totals={actions:counts(rows.filter(x=>x.action)),otherEffects:counts(rows.filter(x=>!x.action)),effects:counts(rows)};
const pairs={actions:rows.reduce((n,x)=>n+x.actionClasses.length,0),effects:drafts.size,
  exercised:rows.filter(x=>x.checks.length).reduce((n,x)=>n+x.classes.length,0)};
eq([pairs.actions,pairs.effects],[241,283]);
const policy={
  verified:'A scoped mechanical assertion for every listed class, with an illegal use or a negative control for a passive. No host acceptance implied.',
  candidate:'A working subset was observed. The named context or mechanic still needs proof.',
  missing:'No deterministic consumer established in the reviewed paths. No credit for grants, costs, strings or labels.',
  offers:'Exact ID on a public opening board and in a synthetic two-member power scene. A listed choice is not execution. Reactions, aliases and subject-dependent actions can be absent.',
  isolation:'Board checks reject the other seat and validate a clone on a fresh map. Personal powers reject changed prices and replay a clone. Subject checks inject a single synthetic target, reject stale choices and compare cloned outcomes.',
  exclusions:'No campaign inputs, saves, phone, live calls or release. Related suites are review pointers only. Only this runner contributes checks.'
};
const report={task:'C.3.1',revision:source.revision,index,runner,totals,pairs,policy,inputsSHA256:pins,actions,effects:rows};
const tick=String.fromCharCode(96),code=x=>tick+x+tick,list=a=>a.map(code).join(', ');
const lines=[
  '# Level-one class coverage · C.3.1','',
  '**Open for integration.** [Per-ID evidence](class-coverage43.json) · [Grant index](classes43-options.json) · [Public runner](../../../tests/house-class-coverage43.cjs)','',
  '| Indexed set | Verified in scope | Candidate | Missing | Total |','|---|---:|---:|---:|---:|',
  ...[['Actions',totals.actions],['Other effects',totals.otherEffects],['All effects',totals.effects]]
    .map(([name,c])=>'| '+[name,c.verified,c.candidate,c.missing,c.total].join(' | ')+' |'),'',
  'All 110 action IDs are also effect IDs. The 12 classes supplied '+pairs.actions+' class/action pairs and '+pairs.effects+' class/effect pairs. The runner exercised a mechanical result or partial grant for '+pairs.exercised+' distinct class/effect pairs. No item here closes C.3.1.','',
  ...Object.entries(policy).map(([k,v])=>'- **'+k.charAt(0).toUpperCase()+k.slice(1)+'** — '+v),'',
  '## Chat 1 · Missing deterministic bindings','',
  'A missing effect can require an approved subject, a timing window or a decision to keep the option unavailable. Never manufacture a legal target. Retain unavailable actions in the index for comparison.',''
];
function groups(status,by){
  const match=rows.filter(r=>r.status===status),keys=sorted(match.map(r=>r[by]));
  return keys.map(key=>{
    const subset=match.filter(r=>r[by]===key);
    return '- **'+key+'** — '+list(subset.map(r=>r.id))+'.'+(status==='missing'?' '+subset[0].remaining:'');
  });
}
lines.push(...groups('missing','context'),'','## Candidate handlers and context limits','',...groups('candidate','limit'),'',
  '## Verified behaviors by path','',...groups('verified','context'),'',
  '## Reproduction and remaining evidence','',
  'Run '+code('node '+runner)+' from the root. It compares the regenerated results and input fingerprints with both saved evidence files. After reviewing new bindings or changed inputs, use '+code('node '+runner+' --write')+' to refresh only these two reports.','',
  'Chat 3 reports separate evidence for [eligible subjects](../house/subjects43.log), [reaction choices](../house/reactions43.log), [room Sanctuary saves](../house/sanctuary5.log), [board choices](../house/projection5.log) and [timed party effects](../house/wards43.log). The aggregates do not identify every class and method. They cannot promote individual IDs here.','',
  'Tides of Chaos passed per-member initiative, primary and spell attacks, a Dexterity save and a Medicine check. Cancelling, withdrawing unspent or already having advantage preserved the charge. Wild Magic Surge remains a separate missing effect.','',
  'Dark One’s Blessing passed two full-health encounters. Each member finished once in 18 decisions and received 4 temporary HP. Replay rejected an early grant and a change of owner. A separate wrong-patron control received nothing.','',
  'Jump was checked for Druid, Sorcerer and Wizard. Casting preserves position and speed. The [separate room checks](../house/jump5.log) cover measured distance and landing eligibility. The spell changes distance only. The player still chooses when to move.','',
  'Each JSON effect row has its owning classes, action membership, routes or missing context, checks, limits and remaining work. The action index refers to those same rows. The script fails on a stale class index, an unclassified effect, an unexpected direct offer for a gap, an unexercised owner of a claimed handler, or a changed observed result. A new alias or conditional consumer still requires code review.','',
  'Two Wizards and two Clerics exercise separate slots, dismissal and withdrawal clocks on the public board. Host persistence, interruptions, target-specific restrictions, untested variants and resource resets still need their owning integration evidence. [Creator acceptance](../../../design/production/death-house/creator.md) and [DM handoff](../../../design/production/dm-handoff.md) remain authoritative for those checks.','');
const files={json:JSON.stringify(report,null,2)+'\n',md:lines.join('\n')};
eq(fingerprint(),pins,'Source changed during the checks. Reconcile before recording.');
for(const [extension,body] of Object.entries(files)){
  const file=dir+'class-coverage43.'+extension;
  if(writing)fs.writeFileSync(path.join(root,file),body);
  else assert(fs.existsSync(path.join(root,file))&&read(file)===body,'Evidence drift in '+file+'. Review bindings before --write.');
}
console.log(JSON.stringify({mode:writing?'recorded':'checked',totals,pairs}));
