// Cross-check the supported public reader and combat contracts against actual
// controller rolls. Synthetic in-memory plays only. No campaign sources.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,Characters:C,DMRules:R}=require('../campaign/game-runtime.cjs');
const {createRules}=require('../campaign/production-rules.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const map=require('../campaign/square.json'),host=createRules(C);
const expectedSkills=['Deception','Insight','Investigation','Perception','Persuasion','Stealth','Survival'];
const count={denied:0,reader:0,initiative:0,save:0};
const deny=f=>{assert.throws(f);count.denied++};
const mod=n=>Math.floor((n-10)/2);
function area(skill,level,draft){
  const fixture={format:1,revision:1,campaign:'trial',area:'hall',rules:'5e-2014',title:'Survey',
    entry:'hall',places:[{id:'hall',name:'Hall',text:'Survey the room.'}],clock:null,
    items:[],routes:[],people:[],facts:[{id:'learn',knows:[],text:'A clue.'}],
    events:[{id:'test',at:'hall',on:'check',skill,label:'Try the task',dc:13,fact:'learn'}]};
  if(level===1)fixture.startLevel=1;
  if(draft){
    const p=draft.custom;
    fixture.heroes={classes:[draft.cls],packs:p?[{id:p.id,revision:p.revision,digest:A.hash(A.canonical(p))}]:[]};
    fixture.encounter={at:'hall',label:'Train',map:require('../campaign/lockhouse-map.json')};
  }
  return A.read(A.pack(fixture));
}
function linkedReader(){
  let runs=0;
  const pub=require('../examples/lantern-player.json');
  for(const cls of ['fighter','wizard'])for(const custom of [false,true]){
    const draft=C.defaults(cls);
    if(custom){
      draft.custom={...pub,options:pub.options.filter(o=>!o.base||o.base===cls)};
      draft.skills=cls==='fighter'?['Athletics','Intimidation']:['History','Investigation'];
    }
    for(const skill of expectedSkills)for(const id of ['hero','ally']){
      const a=area(skill,5,draft),map=a.encounter.map;
      const ally=cls==='fighter'?'wizard':'fighter';
      const who=C.create(id==='hero'?draft:C.defaults(ally),id);
      const b=S.create(map,71,cls,draft);
      let s=P.create(a,{play:'db'.repeat(12),rng:2,seed:71,partyBuild:draft});
      const act=(p,action)=>P.step(a,p,P.request(a,p,action),b);
      if(id==='ally')s=act(s,{verb:'switch'});
      const slot=board=>({area:a,play:s,draft:'',board});
      const offer=board=>{
        const ch=open({mode:'story',read:()=>slot(board),text:'Inspect the room'});
        const {version,nonce,mode,choices}=ch.packet;
        const row=choices.find(c=>c.label==='Try the task');
        return ch.review(JSON.stringify({nonce,version,mode,index:row.index}));
      };
      const prior=offer(null),current=offer(b);
      assert.deepEqual(current.preview,prior.preview);
      assert.deepEqual(current.confirm(),prior.confirm());
      const preview=offer(b);
      const pending=P.step(a,s,preview.confirm(),b);
      assert.deepEqual(pending.pending,act(s,{verb:'check',id:'test'}).pending);
      assert.equal(preview.preview.cost,pending.pending.label);
      const result=act(pending,{verb:'confirm'});
      V.inspect({...slot(b),play:result},true);
      const receipt=host.reader(who,a.events[0],result.rolls.at(-1));
      const train=C.profile(who).trained.includes(skill);
      assert.equal(receipt.modifier,mod(who.scores[R.skills[skill]])+(train?3:0));
      assert.equal(receipt.dice,who.cls==='fighter'&&skill==='Stealth'?2:1);
      assert.equal(receipt.success,result.known[id].includes('learn'));
      deny(()=>preview.confirm());
      runs++;
    }
  }
  console.log('PASS',runs,'linked story checks before and after board entry. Swapped classes, companion training, public pack, armor, explicit permissions and typed receipt replay.');
}
function reader(){
  assert.equal(Object.keys(R.skills).length,18);
  assert.deepEqual(R.skills,C.skillAbilities);
  for(const [skill,ability] of Object.entries(R.skills)){
    if(!expectedSkills.includes(skill)){
      for(const level of [1,5])deny(()=>area(skill,level));
      const actor=C.intro('wizard','hero');
      const event={id:'check',on:'check',skill,dc:13};
      const add=C.skill(actor,skill);
      const receipt={id:'record',actor:'hero',event:'check',sides:20,value:10,add,success:10+add>=13};
      deny(()=>host.reader(actor,event,receipt));
      continue;
    }
    for(const level of [1,5])for(const cls of ['fighter','wizard'])for(const rng of [1,2]){
      const id=cls==='wizard'?'hero':'ally',a=area(skill,level);
      const who=level===1?C.intro(cls,id):C.create(C.defaults(cls),id);
      const proficiency=level===1?2:3;
      const modifier=mod(who.scores[ability])+(['Perception','Survival',...who.skills].includes(skill)?proficiency:0);
      const step=(s,action)=>P.step(a,s,P.request(a,s,action));
      let s=P.create(a,{play:'a1'.repeat(12),seed:83,rng});
      if(id==='ally')s=step(s,{verb:'switch'});
      const slot=play=>({area:a,play,board:null,draft:''});
      const channel=open({mode:'story',read:()=>slot(s),text:'Inspect the room'});
      const {version,mode,nonce,choices}=channel.packet;
      assert.deepEqual(choices,[{index:0,label:'Try the task'}]);
      const review=channel.review(JSON.stringify({version,mode,nonce,index:0}));
      assert.equal(review.preview.actor,id);
      const direct=step(s,{verb:'check',id:'test'});
      const proposal=P.step(a,s,review.confirm());
      assert.deepEqual(proposal.pending,direct.pending);
      assert.equal(proposal.random,s.random);
      const recovered=V.inspect(structuredClone(slot(proposal)),true).play;
      const done=step(recovered,{verb:'confirm'}),baseline=step(direct,{verb:'confirm'});
      const roll=done.rolls[0],result=host.reader(who,a.events[0],roll);
      const penalized=skill==='Stealth'&&cls==='fighter';
      const selected=penalized?Math.min(roll.value,roll.second):roll.value;
      assert.equal(result.dice,penalized?2:1);
      assert.equal(result.modifier,modifier);
      assert.equal(result.selected,selected);
      assert.equal(result.total,selected+modifier);
      assert.equal(result.success,selected+modifier>=13);
      assert.equal(done.known[id].includes('learn'),result.success);
      assert.deepEqual(done.known,baseline.known);
      assert.equal(done.random,baseline.random);
      assert.deepEqual(done.rolls,baseline.rolls);
      const altered={...roll};
      if(penalized)delete altered.chosen;
      else altered.chosen=roll.value;
      for(const invalid of [altered,{...roll,id:''},{...roll,chosen:null},{...roll,extra:1},
        {...roll,actor:'unknown'},{...roll,success:!roll.success}])deny(()=>host.reader(who,a.events[0],invalid));
      count.reader++;
    }
  }
  console.log('PASS',count.reader,'reader comparisons across seven admitted skills, two levels, both actors and both random streams. Eleven other core skills remain outside the reader schema.');
}
const initial=(seed=10804,draft)=>S.step(map,S.create(map,seed,draft?.cls||'wizard',draft),{kind:'engage'});
const command=(s,intent)=>S.step(map,s,{kind:'tactic',actorId:s.battle.pending?.actorId||s.battle.active,intent});
const act=(s,action,args={})=>command(s,{kind:'act',aim:{action,...args}});
function receipt(actor,board,kind,settings={}){
  const rolls=board.battle.rolls.filter(r=>r.kind===kind&&r.actorId===actor.id);
  const event={kind,command:rolls[0].command,...settings};
  const result=host.battle(actor,event,rolls);
  deny(()=>host.battle(actor,{...event,command:event.command+1},rolls));
  deny(()=>host.battle(actor,event,[{...rolls[0],actorId:'wrong'}]));
  deny(()=>host.battle(actor,event,[{...rolls[0],value:0}]));
  deny(()=>host.battle(actor,{...event,extra:0},rolls));
  return result;
}
function tactical(){
  for(const cls of ['wizard','fighter'])for(const kit of Object.keys(C.options(cls).kits)){
    const b=initial(10950,{...C.defaults(cls),kit});
    assert.equal(b.battle.pending.kind,'tie');
    for(const id of ['hero','ally']){
      const result=receipt(b.actors[id],b,'initiative');
      assert.equal(result.total,b.battle.units[id].initiative);
      assert.equal(result.modifier,2);
      assert(!Object.hasOwn(result,'success'));
      count.initiative++;
    }
  }
  const b=initial();
  for(const [cell,cover] of [[{q:3,r:1},0],[{q:5,r:4},2],[{q:5,r:2},5]]){
    const unit=b.battle.units.hero,dc=unit.profile.dc;
    const after=act(b,'fireball',{slot:3,cell});
    const n=after.battle.rolls.filter(r=>r.kind==='fireball').reduce((sum,r)=>sum+r.value,0);
    assert.equal(S.map(map).adapter(b).sight(b.battle,cell,unit).cover,cover);
    const result=receipt(b.actors.hero,after,'dex',{dc,cover,dodge:false});
    assert.equal(result.total,9+2+cover);
    assert.equal(after.actors.hero.hp,Math.max(0,b.actors.hero.hp-(result.success?Math.floor(n/2):n)));
    count.save++;
  }
  const outcomes=new Set();
  for(const seed of [10804,10805]){
    let s=initial(seed);
    s=act(s,'fly',{target:'hero',slot:3});s=act(s,'end');
    if(s.battle.active==='ally')s=act(s,'end');
    const who=s.actors.hero;
    s=command(s,{kind:'auto'});
    if(s.battle.pending)s=command(s,{kind:'react',accept:false});
    const damage=who.hp-s.actors.hero.hp;
    const result=receipt(who,s,'concentration',{damage});
    assert.equal(result.total,result.selected+2);
    assert.equal(!!s.battle.units.hero.focus,result.success);
    outcomes.add(result.success);
    const knock=receipt(who,s,'knockdown');
    assert.equal(s.battle.units.hero.prone,!knock.success);
    count.save+=2;
  }
  assert.equal(outcomes.size,2);
  let aid=initial(4,C.defaults('fighter'));
  for(let n=0;n<3;n++){
    if(n)aid=act(aid,'end');
    aid=command(command(act(aid,'end'),{kind:'auto'}),{kind:'react',accept:false});
  }
  const helped=act(aid,'stabilize',{target:'ally'});
  const medicine=receipt(aid.actors.hero,helped,'medicine');
  assert.equal(medicine.success,helped.battle.units.ally.stable);
  console.log('PASS',count.initiative,'live initiative totals including ties and cloak,',count.save,'combat saves including three cover states and both concentration outcomes. Medicine matched stabilization.');
}
function boundaries(){
  const actor=C.create({...C.defaults(),kit:'cloak'});
  const die=(kind,value)=>({actorId:'hero',command:1,kind,sides:20,value});
  const source={kind:'concentration',command:1};
  for(const [damage,dc] of [[1,10],[19,10],[20,10],[21,10],[22,11],[23,11],[41,20],[61,30]]){
    const r=host.battle(actor,{...source,damage},[die('concentration',7)]);
    assert.equal(r.dc,dc);
    assert.equal(r.total,10);
    assert.equal(r.success,dc<=10);
  }
  for(const damage of [-1,0,1.5,62])deny(()=>host.battle(actor,{...source,damage},[die('concentration',7)]));
  const e={kind:'dex',command:1,dc:18,dodge:true,cover:2};
  const dice=[die('dex',6),die('dex',13)];
  assert.equal(host.battle(actor,e,dice).total,18);
  assert.equal(host.battle(actor,{...e,cover:0},dice).success,false);
  for(const altered of [{cover:-1},{cover:3},{cover:7},{cover:Infinity},{dc:0},{dodge:false},{dodge:1}])
    deny(()=>host.battle(actor,{...e,...altered},dice));
  for(const altered of [{kind:'medicine'},{command:0},{actorId:'ally'},{bonus:2},{sides:4},{value:21}])
    deny(()=>host.battle(actor,e,[{...dice[0],...altered},dice[1]]));
  deny(()=>host.battle({...actor,hp:0},e,dice));
  deny(()=>host.battle(actor,e,dice.slice(0,1)));
  deny(()=>host.battle(actor,{kind:'death',command:1},dice));
  const inherit=Object.assign(Object.create(Object.assign(Object.create(null),{advantage:1})),
    {kind:'ability',ability:'dex',dc:10});
  deny(()=>host.compare(actor,inherit,[15,18]));
  const forged={kind:'save',ability:'dex',dc:10};
  let read=false;
  Object.defineProperty(forged,'effects',{enumerable:true,get(){read=true;return {dodge:true}}});
  deny(()=>host.compare(actor,forged,[15,18]));
  assert.equal(read,false);
  console.log('PASS concentration DC floor, half damage rounding and DC cap, Dodge, applicable cover, kit bonuses and strict receipt checks.');
}
reader();linkedReader();tactical();boundaries();
console.log('PASS',count.denied,'negative controls across admission, malformed receipts, forged actor, illegal cover, die count and unsupported actions.');
