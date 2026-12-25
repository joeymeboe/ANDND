'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-n61-'));
const local=id=>require(path.join(tmp,'campaign',id+'.cjs'));
const dir=path.join(root,'evidence/production/spells/overnight/mystic-final/n61');
function house(){
  const {Characters:C}=local('game-runtime'),K=C.house43.creator,H=local('mystic10/powers-rules');
  const E=local('dm-house-events43'),B=local('dm-house-battle43');
  const cells=[0,1].map(i=>({at:[1,i,0],neighbors:[[1,1-i,0]]}));
  local('room-geometry43').load=()=>({places:{lab:{status:'measured',cells}}});
  const partyBuild=K.party(H.starter(C,'June',{order:'ascetic'}),K.defaults('fighter'));
  const s=E.start({inventory:{entry:'lab'}},{play:'c'.repeat(32),seed:12,partyBuild});
  const k='hero',m=s.members[k];m.position=cells[0].at;m.light={kind:'test',until:600};
  const foe={label:'Practice',hp:100,ac:1,dex:0,immune:['psychic'],resist:[]};
  const f=s.fight={party:[k,'ally'],slot:'test',place:'lab',origins:[cells[1].at],hp:[100]};
  s.members.ally.position=cells[1].at;
  B.create(s,f,foe);f.index=f.order.indexOf(k);
  function menu(x){
    const out=[];
    B.options(x,foe,(op,c)=>{if(c.action==='mystic')out.push(c)});
    return out;
  }
  const fists=x=>menu(x).filter(c=>c.mode==='exp-psionic-fists');
  const use=(x,c)=>B.advance(x,x.fight,foe,c,[]);
  for(const level of [2,3]){
    const actor=s.sheets[k],step={level,picks:C.house43.level(actor,level).picks},member=s.awards.members[k];
    member.queue.push({level,cause:'fixture-'+level});H.choices(C,s,step);
    s.sheets[k]=C.growth.apply(actor,step,member);local('dm-house-awards43').accept(s.awards,k,step);

    if(level===2){
      f.effects.ally.poisoned=true;f.effects.ally.frozen=2;
      assert(!menu(s).some(o=>o.mode==='restore-health'));
    }
  }
  assert.throws(()=>C.house43.level(s.sheets[k],4));
  const a=s.sheets.hero;a.hp-=4;
  const list=menu(s).filter(c=>c.mode==='restore-health'&&c.key==='ally');
  assert.equal(list.length,4);
  const cure=list.find(o=>o.condition==='paralyzed'&&o.recover);
  const before=a.resources.psi,hp=a.hp,clone=structuredClone(s);
  clone.members.ally.position=[1,5,0];assert.throws(()=>use(clone,cure));
  assert.throws(()=>use(s,{...cure,cost:1}));
  use(s,cure);assert.equal(a.hp,hp+3);assert.equal(a.resources.psi,before-3);
  assert(f.effects.ally.poisoned&&!f.effects.ally.frozen&&f.bonus&&f.used);
  assert.equal(m.resonance,3);assert.throws(()=>use(s,cure));
  const other=structuredClone(s);other.fight.used=other.fight.bonus=false;
  use(other,list.find(o=>o.condition==='poisoned'&&!o.recover));
  assert.equal(other.fight.effects.ally.poisoned,false);
  const fresh=()=>{s.fight={party:[k],slot:'new',place:'lab',origins:[cells[1].at],hp:[100]};
    B.create(s,s.fight,foe);s.fight.index=s.fight.order.indexOf(k)};
  fresh();assert.equal(m.resonance,3);
  const R=local('mystic10/n61-resonance'),u=C.profile(a);
  assert.equal(R.weapon(a,u,u.primary,m).ability,'dex');
  assert.equal(R.weapon(a,u,{...u.primary,heavy:true},m),null);
  assert.equal(R.die({...a,level:5}),8);
  use(s,menu(s).find(o=>o.mode==='brute-strike'&&o.cost===3));
  assert.equal(m.resonance,6);
  const force=()=>fists(s).find(c=>c.element==='force');
  const original=E.die;E.die=()=>1;
  use(s,force());assert.equal(m.resonance,6);assert.equal(s.fight.hp[0],100);
  fresh();
  use(s,menu(s).find(o=>o.mode==='brute-strike'&&o.cost===2));
  assert.equal(m.resonance,7);
  fresh();E.die=(_,n=20)=>n===20?15:3;
  const copy=structuredClone(s);
  use(copy,{action:'strike',key:0});assert.equal(copy.members.hero.resonance,7);
  assert(fists(copy).some(c=>c.follow));
  use(s,force());assert.equal(m.resonance,undefined);
  assert.equal(a.hp,hp+4);assert.equal(s.fight.hp[0],100-7-3-u.mods.dex);
  use(s,force());assert.equal(s.fight.hp[0],100-7-2*(3+u.mods.dex));
  E.die=original;
  console.log('House · two cures, range and cost refusal, recovery, level gate, Ascetic cap, miss, carry, weapon and consumption passed.');
}
function cases(order,level=5){
  const controls=local('mystic/n54-controls'),M=local('character-build/mystic/index'),F=local('mystic/final-orders');
  const clair=order==='clairvoyant',actor=clair?'hero':'ally';
  const awards=[2,3,4,5].map(level=>({actor,level,id:'proof-'+level,source:'fixture',kind:'level',verified:true}));
  const ctl=controls.create({actor,order,awards});let build=ctl.start();
  for(let revision=0;revision<5;revision++){

    build=ctl.send(build,{actor,revision,request:'build-'+revision,picks:ctl.options(build).picks});
    if(revision+1===level)break;
  }
  const context=ctl.context(build),profile=M.rebuild(context).profile;
  const unit=(side,hp,q)=>({side,maxHp:hp,hp,position:{q,r:0,z:0},saves:{con:0,int:0,dex:0,wis:0,cha:0}});
  const units={[actor]:unit('ally',profile.maxHp,0),friend:unit('ally',20,1),foe:unit('enemy',100,2)};
  units.friend.hp=12;units.friend.conditions=['poisoned'];units.foe.undead=true;units.foe.immune=[];units.foe.resist=[];units.foe.vulnerable=[];
  const event=['start','end','day','combat-end','chaos','roll',...local('mystic/n54-events').events,...local('mystic/n61-grants').events,...local('mystic/n61-card-spells').events];
  function run(steps,tapes={}){
    const offers=Object.fromEntries(steps.map((o,i)=>['o'+i,{actor,verified:true,allowed:true,revision:i,...o}]));
    const book=F.open({context,units,offers,...tapes});
    let state=book.start();
    for(const [i,o] of steps.entries()){
      const cmd={actor,revision:i,offer:'o'+i,request:'r'+i};
      const send=event.includes(o.kind)?book.observe:book.send;
      if(local('mystic/n61-grants').paidModes.includes(o.mode)){
        const quote=book.powerChoices(state,actor);
        assert.deepEqual(book.powerChoices(state,'friend'),[]);
        if(o.reject)assert.equal(quote.length,0);
        else{
          assert.equal(quote.length,1);
          assert.equal(quote[0].cost,o.cost);assert.equal(quote[0].target,o.target);
          assert(!Object.hasOwn(quote[0],'dice'));
        }
      }
      if(o.reject){const copy=structuredClone(state);assert.throws(()=>send(state,cmd));assert.deepEqual(state,copy);break}
      try{state=send(state,cmd)}catch(e){throw Error(JSON.stringify({o,tapes}),{cause:e})}
    }
    const {text,head}=book.checkpoint(state);
    assert.deepEqual(book.restore(text,head),state);
    return state;
  }
  const turn={kind:'start',turn:1,clock:6},end={kind:'end'},next={kind:'start',turn:2,clock:12};
  const enemy={target:'foe',targetApproved:true},friend={target:'friend',targetApproved:true};
  const blast={kind:'power',...enemy,id:'psychic-assault',mode:'psionic-blast',visible:true,feet:10,cost:2,dice:[1,3]};
  const heal={kind:'power',...friend,id:'psionic-restoration',mode:'mend-wounds',inReach:true,cost:1,dice:[2]};
  const target=actor,tail=s=>s.entries.at(-1).result;
  const attack={kind:'roll',source:actor,type:'attack',...enemy,plain:true,dc:7,mod:5,dice:[1]};
  if(clair){
    const draw={kind:'draw',pay:'omen'},coin='exp-card-coin',reaper='exp-card-reaper';
    const red={kind:'play',card:coin,redraw:true};
    if(selected('nested')){
      const focus={kind:'play',focusApproved:true,caster:actor,noOtherFocus:true};
      const card=(name,options,after=[])=>{
        const id='exp-card-'+name;
        return run([turn,draw,{...focus,card:id,...options},...after],{deck:[id]});
      };
      units.foe.scores={int:7};units.foe.conditionImmune=[];
      const witch={...enemy,visible:true,dice:[1]},tick={kind:'tick',target:'foe',serial:1,completed:true};
      const lifted=card('witch',witch,[{...tick,dice:[2]},{kind:'hit',source:'friend',target:'foe',type:'force',amount:3,
        confirmedHit:true,melee:true,singleType:true,weapon:true,dice:[1,20]}]);
      assert(!lifted.buffs.length&&lifted.units.foe.conditions.includes('prone')&&tail(lifted).repeat.passes);
      card('witch',witch,[{...attack,source:'foe',...friend,reject:true}]);
      const thief={...friend,touchApproved:true},sight={kind:'card-sight',target:'friend',ordinarySight:true};
      const revealed=card('thief',thief,[sight,{...attack,ordinarySight:true,source:'friend',dice:[1,18]}]);
      assert(!revealed.buffs.length&&tail(revealed).kept===18&&revealed.entries[3].result.invisible);
      card('thief',{...thief,noOtherFocus:false,reject:true});
      const cells=Object.values(units).map(v=>v.position);
      const geometry={cells,links:cells.slice(1).map((to,i)=>({from:cells[i],to,feet:5,walk:true,spread:true}))};
      const exile={geometry,center:cells[0],centerApproved:true,lightClear:true};
      const shaded=card('exile',exile,[sight,{...attack,ranged:true,ordinarySight:true,reject:true}]);
      assert(tail(shaded).blocksRanged);
      const lost=card('exile',exile,[{kind:'hit',source:'foe',target:actor,type:'force',amount:4,
        confirmedHit:true,sensesApproved:true,melee:true,singleType:true,weapon:true,dice:[1]}]);
      assert(!lost.buffs.length&&tail(lost).focus.kept===2);
      console.log('Nested cards · witnessed spell ownership, spread, range block, focus loss, reveal and repeat saves passed.');
      if(!selected('cards'))return;
    }
    const rolled=tail(run([turn,attack]));
    assert.deepEqual(rolled.rawDice,[1]);assert.equal(rolled.kept,2);assert(rolled.passes);
    const kept=run([turn,draw,red],{deck:[coin,reaper]});
    assert(controls.choices(kept,actor).some(c=>c.card===reaper&&c.timing==='free'));
    assert.equal(kept.omens,3);assert.equal(kept.index,2);assert(!kept.bonus);
    const back={...attack,source:'foe',...friend,dice:[20,1]};
    const played=[turn,draw,red,{kind:'play',card:reaper,...enemy}];
    const result=run([...played,back,end,{...next,clock:66},{...back,dice:[20]}],{deck:[coin,reaper]});
    assert(!result.entries[4].result.passes&&tail(result).passes);
    run([turn,draw,{...red,reject:true}],{deck:[coin]});
    run([turn,draw,{kind:'play',card:reaper,...friend},{...heal,reject:true}],{deck:[reaper]});
    console.log('Clairvoyant · natural one audit, Coin chain, Reaper, expiry and blocked healing passed.');
    return;
  }
  const power={kind:'power',...friend,id:'exp-mastery-of-time',mode:'exp-twist-of-fate',cost:3};
  const safety={kind:'half-save',target:'friend',ability:'dex',half:true,amount:8,dc:10,type:'fire',dice:[3,16]};
  const tick={kind:'tick',target,serial:1,completed:true};
  const wild=[{d20:1}];
  if(level<5){
    if(level===2)run([turn,{...power,reject:true}],{wild});
    else {
      const stopped={...power,mode:'exp-time-stop',cost:5,...enemy,reject:true};
      const result=run([turn,power,safety,stopped],{wild});
      assert.equal(result.units.friend.hp,12);
      const future={...power,mode:'exp-future-sight',source:'foe',incoming:true,plain:true,bonus:0,ac:12,dice:[19,2]};
      const react=run([turn,future,{...future,reject:true}],{wild});
      assert(!tail(react).attack.passes&&!react.reaction);
      const clean=run([turn,{...power,id:heal.id,mode:'restore-health',condition:'poisoned',inReach:true}],{wild});
      assert(!clean.units.friend.conditions.length);
    }
    return;
  }
  if(selected('time')){
    const chaos={kind:'chaos',adjudicated:true,state:'inert'};
    const stop={...power,mode:'exp-time-stop',cost:5,...enemy,dice:[1]};
    const result=run([turn,chaos,stop,{...chaos,reject:true}],{wild:[{d20:20}]});
    assert.equal(result.psi,22);assert.equal(result.index,1);assert.equal(result.buffs[0].target,'foe');
    const restored=run([turn,stop,{...tick,target:'foe'}],{wild});
    assert.equal(restored.buffs.length,0);
    console.log('Unbound · time actions and cost limits, reaction, Chaos Control, expiry and restoration passed.');
  }
  const group={targets:[actor,'friend','foe'],groupApproved:true},allies={...group,targets:[actor,'friend']};
  const hit={kind:'hit',source:actor,target:'foe',weapon:true,confirmedHit:true,critical:false,
    melee:true,singleType:true,type:'slashing',amount:7};
  const form={kind:'form',target},lang={kind:'language',target},check={...attack,type:'check',mod:0,dc:14,dice:[9]};
  const point=(q,r=0)=>({q,r,z:0});
  const strike={kind:'attack',id:'friend',target:'foe',chosenBy:actor,ready:true,start:1,startApproved:true,
    ac:12,mod:3,sides:6,flat:2,type:'force',singlePlainMelee:true};
  units.foe.ac=12;
  for(const u of Object.values(units))u.conditionImmune=[];
  const cases=[
    [1,[end,next,heal],{},s=>s.repeat===4&&s.index===3&&s.actions===1,[{forced:true,roll:5},{d20:1}]],
    [2,[end,next],{...group,reactionsApproved:true,responses:[{id:actor,kind:'decline'},strike],dice:[1,18,4]},
      s=>!s.buffs.length&&s.units.foe.hp===94],
    [6,[{kind:'swift-move',target,speed:30,feet:60,to:point(-12),routeApproved:true,remainingApproved:true},
      {...attack,source:'foe',target,canDodge:true,canSeeAttacker:true,dice:[20,1]},end,next],{},
      s=>s.entries[2].result.invisibleDuringMove&&!s.entries[3].result.passes&&!s.buffs.length],
    [7,[{...hit,dice:[4]}],{...group,spaceApproved:true},s=>s.units.foe.hp===99&&s.units.foe.temp===0&&s.units.ally.temp===10],
    [8,[{...form,inches:6},{...check,skill:'stealth'}],{...group,spaceApproved:true},s=>tail(s).passes],
    [9,[{...hit,source:'foe',target}],{},s=>s.units.ally.hp===profile.maxHp-3],
    [10,[{...lang,medium:'heard',recipient:'language-users'},end,{kind:'rested',target,long:true,complete:true}],{},s=>s.entries[2].result.speak&&!s.buffs.length],
    [13,[{...check,ability:'str'}],{},s=>tail(s).passes],
    [14,[{...tick,target:'friend',auraApproved:true,dice:[1,2,3]}],group,s=>s.units.friend.hp===8],
    [15,[{kind:'riot-reactions',serial:1,target:'foe',meleeConfirmed:true,reactionsApproved:true,responses:[strike],dice:[13,3]}],
      {...group,dice:[20,20,1]},s=>s.units.foe.hp===95],
    [17,[{...check,type:'save',dice:[10,4]}],{},s=>tail(s).passes],
    [18,[{...form,walk:30},{kind:'dismiss-form',target}],{...group,choice:'flight'},s=>s.entries[2].result.fly===30&&!s.bonus],
    [18,[{...attack,dc:15,dice:[10]}],{...group,choice:'tough-hide'},s=>!tail(s).passes],
    [22,[{kind:'regrow',target:'friend',startApproved:true,serial:1,noRecentAcidOrFire:true}],{...group,noRecentAcidOrFire:true},s=>s.units.friend.hp===20],
    [23,[{kind:'swap',target,source:'foe',sourceKind:'talent',singleTarget:true,clear:true}],{},s=>s.units.foe.position.q===0],
    [24,[end,{...next,moodApproved:true,mood:0},{...form,walk:30}],{},s=>tail(s).speed===60],
    [25,[{...attack,melee:true,dice:[19,1]},
      {kind:'wind-return',target:'foe',source:actor,visible:true,reactionApproved:true,ac:12,dice:[15,17],confirmedDamage:true,type:'force',amount:4}],
      group,s=>s.units.ally.hp===profile.maxHp-4],
    [26,[{...hit,amount:100},{kind:'victory-aura',target,foe:'foe',fell:true,visible:true,...allies}],{},s=>s.units.ally.temp===10],
    [27,[],{...group,center:point(0),centerApproved:true,dice:[1,1,1,1,1,1,1,20,20,1]},s=>s.units.foe.conditions.includes('prone')&&s.units.foe.hp===93],
    [29,[safety,{...tick,target:'friend'}],allies,s=>s.buffs.some(b=>b.mode==='time-immunity')],
    [31,[{...attack,weapon:true}],group,s=>tail(s).crit],
    [32,[{...check,type:'save',ability:'str',strMod:-1,intMod:3,substituteApproved:true,dice:[5,10]},
      hit,{...hit,source:'foe',target},{...end,turnVerified:true,attackedHostile:true,damageTaken:true},next,{kind:'end-rage',target}],
      {},s=>s.entries[2].result.passes&&s.units.foe.hp===91&&s.units.ally.hp===profile.maxHp-3&&!s.buffs.length],
    [33,[{...lang,recipient:'beast'}],{},s=>tail(s).speak],
    [37,[{...tick,dice:[20]}],{dice:[1]},s=>!s.buffs.length],
    [38,[tick,end,next],{},s=>s.entries[1].result.wild.automatic&&!s.buffs.length],
    [39,[{kind:'read-aura',target:'foe',visible:true,authorized:true,magicOrPsionics:false,emotion:'calm'}],
      {groupApproved:true,sightApproved:true,targets:['foe']},s=>tail(s).emotion==='calm'&&s.entries[1].result.wild.assessed[0].hp===100],
    [43,[],{...group,pathsApproved:true,paths:{ally:[point(-1),point(-2)],friend:[point(1,1),point(1,2)],foe:[point(3),point(4)]}},s=>s.units.foe.position.q===4],
    [45,[{kind:'environment',target,exposure:'extreme-heat'}],{},s=>tail(s).ignore&&!tail(s).damageProtection],
    [46,[{kind:'hubris',target,moved:true,actionTaken:true,dice:[3,4]}],{},s=>s.units.ally.hp===profile.maxHp-7],
    [48,[{...check,type:'save',dice:[10,4]}],{...allies,noDueSaves:true},s=>tail(s).passes&&s.units.friend.temp===9]
  ];
  assert.deepEqual([...new Set(cases.map(r=>r[0]))],local('mystic/n61-grants').ids);
  const done=[];
  units.friend.conditions=[];
  for(const [roll,after,options,expect,more=[]]of cases)if(selected(roll)){
    const s=run([turn,heal,...after],{wild:[{d20:19,roll,...options},...more]});
    assert(expect(s),'surge '+roll);done.push(roll);
  }
  if(selected(1))run([turn,heal,end,{...next,reject:true}],{wild:[{d20:19,roll:1},{forced:true,roll:1}]});
  if(selected('refuse'))for(const roll of [7,21,27]){
    const s=run([turn,{...heal,reject:true}],{wild:[{d20:19,roll,...allyOnly()}]});
    assert.equal(s.psi,27);assert.equal(s.index,0);
  }
  function allyOnly(){return {...allies,spaceApproved:true,center:point(0),centerApproved:true}}
  if(done.length)console.log('Reviewed and replayed',done.join(','));
}
const args=process.argv.slice(2),selected=x=>!args.length||args.includes(String(x));
try{
  for(const id of ['campaign','game','android/AndroidManifest.xml'])fs.cpSync(path.join(root,id),path.join(tmp,id),{recursive:true});
  fs.cpSync(path.join(dir,'stage'),tmp,{recursive:true});
  if(selected('house'))house();
  if(selected('cards')||selected('nested'))cases('clairvoyant');
  if(selected('time'))for(const n of [2,3])cases('unbound',n);
  if(!args.length||args.some(x=>!['house','cards','nested'].includes(x)))cases('unbound');
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
