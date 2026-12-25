'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-n54-'));
const local=id=>require(path.join(tmp,'campaign',id+'.cjs'));
const dir=path.join(root,'evidence/production/spells/overnight/mystic-final/n54');
function house(){
  const {Characters:C}=local('game-runtime'),K=C.house43.creator,H=local('mystic10/powers-rules');
  const E=local('dm-house-events43'),B=local('dm-house-battle43');
  const cells=[0,1].map(i=>({at:[1,i,0],neighbors:[[1,1-i,0]]}));
  local('room-geometry43').load=()=>({places:{lab:{status:'measured',cells}}});
  const partyBuild=K.party(H.starter(C,'June',{order:'ascetic'}),K.defaults('fighter'));
  const s=E.start({inventory:{entry:'lab'}},{play:'c'.repeat(32),seed:12,partyBuild});
  const k='hero',m=s.members[k];m.position=cells[0].at;m.light={kind:'test',until:600};
  const foe={label:'Practice',hp:100,ac:1,dex:0,immune:['psychic'],resist:[]};
  const f=s.fight={party:[k],slot:'test',place:'lab',origins:[cells[1].at],hp:[100]};
  B.create(s,f,foe);f.index=f.order.indexOf(k);
  function menu(x){
    const out=[];
    B.options(x,foe,(op,c)=>{if(c.action==='mystic')out.push(c)});
    return out;
  }
  const fists=x=>menu(x).filter(c=>c.mode==='exp-psionic-fists');
  const use=(x,c)=>B.advance(x,x.fight,foe,c,[]);
  const options=fists(s);assert.equal(options.length,3);
  const force=options.find(c=>c.element==='force'),a=structuredClone(s);
  assert.throws(()=>use(a,{...force,follow:true}));
  use(a,force);assert(a.fight.used&&!a.fight.bonus&&a.fight.hp[0]<100);
  assert.throws(()=>use(a,force));
  const before=a.fight.hp[0];use(a,fists(a).find(c=>c.element==='psychic'));
  assert.equal(a.fight.hp[0],before);assert(a.fight.bonus&&!fists(a).length);
  const b=structuredClone(s);
  use(b,menu(b).find(c=>c.mode==='brute-strike'&&c.cost===2));
  assert.equal(b.sheets.hero.resources.psi,2);assert(b.fight.bonus);
  use(b,force);assert(b.fight.hp[0]<before&&!b.fight.effects.hero.brute);
  assert.equal(fists(b).length,0);
  const far=structuredClone(s);far.members.hero.position=[1,5,0];assert(!fists(far).length);
  for(const level of [2,3]){
    const actor=s.sheets[k],step={level,picks:C.house43.level(actor,level).picks},member=s.awards.members[k];
    member.queue.push({level,cause:'fixture-'+level});H.choices(C,s,step);
    s.sheets[k]=C.growth.apply(actor,step,member);local('dm-house-awards43').accept(s.awards,k,step);
    assert.equal(fists(s).length,level===2?3:0);
  }
  assert.throws(()=>C.house43.level(s.sheets[k],4));
  for(const order of ['unbound','clairvoyant'])assert.throws(()=>H.starter(C,'No',{order}));
  console.log('House · Ascetic native costs, hits, range, bonus, immunity, level boundary and held starters passed.');
}
function cases(order){
  const controls=local('mystic/n54-controls'),M=local('character-build/mystic/index'),F=local('mystic/final-orders');
  const clair=order==='clairvoyant',actor=clair?'hero':'ally';
  const awards=[2,3,4,5].map(level=>({actor,level,id:'proof-'+level,source:'fixture',kind:'level',verified:true}));
  const ctl=controls.create({actor,order,awards});let build=ctl.start();
  for(let revision=0;revision<5;revision++){
    const {picks,fixed}=ctl.options(build,!clair&&revision===2?{'mystic-disciplines':['mastery-of-ice']}:
      !clair&&revision===4?{'mystic-disciplines':['corrosive-metabolism']}:{} ),cmd={actor,revision,request:'step-'+revision,picks};
    if(!revision){
      assert.deepEqual(fixed,clair?[]:['exp-mastery-of-time']);
      const fake={...picks,'mystic-bonus':picks['mystic-disciplines']};
      assert.throws(()=>ctl.send(build,{...cmd,picks:fake}));
    }
    build=ctl.send(build,cmd);
  }
  assert.equal(ctl.options(build),null);
  const context=ctl.context(build),profile=M.rebuild(context).profile;
  const unit=(side,hp,q)=>({side,maxHp:hp,hp,position:{q,r:0,z:0},saves:{con:0,int:0,dex:0,wis:0,cha:0}});
  const units={[actor]:unit('ally',profile.maxHp,0),friend:unit('ally',20,1),foe:unit('enemy',100,2)};
  units.friend.hp=12;
  const event=['start','end','day','combat-end','chaos','roll',...local('mystic/n54-events').events];
  function run(steps,tapes={}){
    const offers=Object.fromEntries(steps.map((o,i)=>['o'+i,{actor,verified:true,allowed:true,revision:i,...o}]));
    const book=F.open({context,units,offers,...tapes});
    let state=book.start();
    for(const [i,o] of steps.entries()){
      const cmd={actor,revision:i,offer:'o'+i,request:'r'+i};
      const send=event.includes(o.kind)?book.observe:book.send;
      if(o.reject){const copy=structuredClone(state);assert.throws(()=>send(state,cmd));assert.deepEqual(state,copy);break}
      try{state=send(state,cmd)}catch(e){throw Error(JSON.stringify({o,tapes}),{cause:e})}
      if(o.kind==='draw'){
        const menu=controls.choices(state,actor);
        assert(menu.some(c=>c.kind==='keep'));assert(!controls.choices(state,'friend').length);
        assert.equal(menu.some(c=>c.kind==='play'),state.held.id!=='exp-card-witch');
      }
    }
    const {text,head}=book.checkpoint(state);
    assert.deepEqual(book.restore(text,head),state);
    return state;
  }
  const turn={kind:'start',turn:1,clock:6},end={kind:'end'},next={kind:'start',turn:2,clock:12};
  const enemy={target:'foe',targetApproved:true},friend={target:'friend',targetApproved:true};
  const blast={kind:'power',...enemy,id:'psychic-assault',mode:'psionic-blast',visible:true,feet:10,cost:2,dice:[1,3]};
  const heal={kind:'power',...friend,id:'psionic-restoration',mode:'mend-wounds',inReach:true,cost:1,dice:[2]};
  if(clair){
    const draw={kind:'draw',pay:'omen'},card=(name,subject,rest=[])=>{
      const card='exp-card-'+name;
      return run([turn,draw,{kind:'play',card,...subject},...rest],{deck:[card]});
    };
    const hit={kind:'hit',source:'friend',target:'foe',type:'force',amount:4,weapon:true,critical:false,melee:true,
      singleType:true,confirmedHit:true};
    assert.equal(card('coin',{redraw:false}).omens,3);
    assert.equal(card('archwizard',{target:actor,targetApproved:true},[blast]).psi,27);
    assert.equal(card('balance',enemy,[hit]).units.foe.hp,92);
    assert.equal(card('flame',friend,[{...hit,dice:[5]}]).units.foe.hp,91);
    const attack={...hit,source:'foe',target:'friend'};
    const saved=card('martyr',friend,[{...attack,amount:profile.maxHp}]);
    assert.equal(saved.units.hero.hp,1);assert.equal(saved.units.friend.hp,12);
    const storm=card('storm',friend,[{...attack,dice:[3],pathApproved:true,path:[{q:3,r:0,z:0},{q:4,r:0,z:0}]}]);
    assert.equal(storm.units.foe.hp,97);assert.equal(storm.units.foe.position.q,4);
    const moved=card('wave',friend,[{kind:'move',...friend,routeApproved:true,feet:40,speed:30,to:{q:9,r:0,z:0},surface:'ice'}]);
    assert(moved.entries.at(-1).result.proneImmune);
    assert(!card('tyrant',{...enemy,conditionsApproved:true},[{kind:'tick',target:'foe',serial:1,completed:true}]).buffs.length);
    const kept=run([turn,draw,{kind:'keep'}],{deck:['exp-card-witch']});
    assert.equal(kept.held.id,'exp-card-witch');assert(!controls.choices(kept,actor).length);
    const ward=run([turn,{kind:'power',target:actor,targetApproved:true,id:'mastery-of-ice',mode:'frozen-sanctuary',cost:3}]);
    assert.equal(ward.units.hero.temp,20);assert.equal(ward.psi,24);
    const result=run([turn,{kind:'thrust',...enemy,visible:true,feet:5,dice:[1,1,3]}]);
    assert.equal(result.units.foe.hp,95);
    run([turn,{kind:'roll',source:actor,...enemy,type:'attack',plain:true,dice:[1],mod:5,dc:6,reject:true}]);
    console.log('Clairvoyant · level history, eight added outcomes, hold, ward, damage floor and saved state passed.');
  }else{
    const triggered=(roll,after=[],options={},more=[])=>run([turn,heal,end,next,...after],{wild:[{d20:19,roll,...options},...more]});
    const group={groupApproved:true,targets:[actor,'friend','foe']},low={...group,dice:[1,20,20]};
    const free=triggered(4,[heal],{},[{d20:1}]);
    assert.equal(free.psi,27);
    const vanished=triggered(12,[{kind:'roll',plain:true,type:'attack',source:actor,...enemy,
      ordinarySight:true,mod:1,dc:15,dice:[2,17]}]);
    assert(vanished.entries.at(-1).result.passes);assert.equal(vanished.buffs.length,0);
    assert.equal(triggered(16,[],low).buffs[0].condition,'frightened');
    const earth=triggered(28,[{kind:'roll',plain:true,type:'attack',source:actor,...enemy,mod:1,dc:10,dice:[9]}],group);
    assert(earth.entries.at(-1).result.passes);assert.equal(earth.buffs.length,3);
    triggered(30,[{...heal,reject:true}]);
    const max=triggered(36,[{kind:'beam',...enemy,type:'fire',feet:5,visible:true,dice:[1]}]);assert.equal(max.units.foe.hp,84);
    assert.equal(triggered(42,[],low).actions,0);
    const save=triggered(49,[{kind:'affected-save',target:actor,ability:'wis'}]);
    assert.equal(save.entries.at(-1).result.passes,false);
    const heavy=triggered(50,[{kind:'move',target:actor,routeApproved:true,speed:30,feet:20,to:{q:-4,r:0,z:0}}]);
    assert.equal(heavy.entries.at(-1).result.jumpDivisor,2);
    const touch={kind:'power',...enemy,id:'corrosive-metabolism',mode:'corrosive-touch',inReach:true,cost:1,dice:[20,8]};
    assert.equal(run([turn,touch],{wild:[{d20:18}]}).units.foe.hp,96);
    const limit=run([turn,heal,{kind:'power',target:actor,targetApproved:true,id:'mastery-of-ice',
      mode:'frozen-sanctuary',cost:3}],{wild:[{d20:18}]});
    assert.equal(limit.index,1);assert.equal(limit.psi,23);
    const denied=run([turn,{...heal,reject:true}],{wild:[{d20:19,roll:21}]});
    assert.equal(denied.psi,27);assert.equal(denied.index,0);
    console.log('Unbound · fixed bonus, nine added surge branches, paid touch and refused summon passed.');
  }
}
try{
  for(const id of ['campaign','game','android/AndroidManifest.xml'])fs.cpSync(path.join(root,id),path.join(tmp,id),{recursive:true});
  fs.cpSync(path.join(dir,'stage'),tmp,{recursive:true});
  const filter=process.argv[2];
  if(!filter||filter==='house')house();
  for(const order of ['clairvoyant','unbound'])if(!filter||order===filter)cases(order);
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
