'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orders-'));
const local=id=>require(path.join(tmp,'campaign',id+'.cjs'));
function setup(){
  assert.equal(process.env.ANDND_MYSTIC10,'1');
  for(const dir of ['campaign','game'])fs.cpSync(path.join(root,dir),path.join(tmp,dir),{recursive:true});
  fs.cpSync(path.join(root,'evidence/production/spells/overnight/mystic-final/stage'),tmp,{recursive:true});
  fs.mkdirSync(path.join(tmp,'android'));
  fs.copyFileSync(path.join(root,'android/AndroidManifest.xml'),path.join(tmp,'android/AndroidManifest.xml'));
}
function house(){
  const {Characters:C,CreatorCasting43:cast}=local('game-runtime'),K=C.house43.creator;
  const H=local('mystic10/powers-rules'),E=local('dm-house-events43'),B=local('dm-house-battle43');
  const pos=x=>[1,x,0],cells=Array.from({length:9},(_,i)=>({at:pos(i),neighbors:[pos(i-1),pos(i+1)]}));
  local('room-geometry43').load=()=>({places:{lab:{status:'measured',cells}}});
  const partyBuild=K.party(H.starter(C,'Sky',{order:'immortal'}),H.starter(C,'Jay',{order:'avatar'}));
  const s=E.start({inventory:{entry:'lab'}},{play:'c'.repeat(32),seed:12,partyBuild});
  for(const k of ['hero','ally']){
    s.actor=k;s.members[k].position=pos(k==='hero'?0:6);s.members[k].light={kind:'test',until:600};
    for(const level of [2,3]){
      const a=s.sheets[k],step={level,picks:C.house43.level(a,level).picks},member=s.awards.members[k];
      member.queue.push({level,cause:'fixture-'+level});H.choices(C,s,step);
      s.sheets[k]=C.growth.apply(a,step,member);
      local('dm-house-awards43').accept(s.awards,k,step);
    }
  }
  const f=s.fight={party:['hero','ally'],slot:'test',place:'lab',origins:[pos(8)],hp:[100]};
  // Choose the opponent's static modifier to witness the +2 change in order.
  const mock=structuredClone(s),score=E.die(mock)+C.profile(s.sheets.hero).initiative;
  E.die(mock);
  const foe={dex:score+1-E.die(mock),hp:100,label:'Fixture'};
  function initiative(modify,valid){
    const x=structuredClone(s),rows=[];modify(x);
    B.create(x,x.fight,foe,rows);
    assert.equal(x.dice,mock.dice);
    const bonus=rows.filter(r=>r.cause==='avatar.initiative');
    assert.equal(bonus.length,Number(valid));
    if(valid)assert.deepEqual(bonus[0].data,{caster:'ally',bonus:2});
    assert.equal(x.fight.order.indexOf('hero')<x.fight.order.indexOf('enemies'),valid);
  }
  initiative(()=>{},true);
  initiative(x=>x.world.smoke=['lab'],false);
  initiative(x=>x.members.ally.position=pos(7),false);
  initiative(x=>x.fight.origins=[pos(4)],false);
  const u={id:'hero',hp:4,profile:C.profile(s.sheets.hero)},b={units:{hero:u},order:['hero']};
  cast.grant(b,u);assert.equal(cast.absorb(u,2),2);
  assert.equal(cast.pool(u).hp,1);cast.grant(b,u);assert.equal(cast.pool(u).hp,3);
  const buffs=cast.buffs({...b,result:'victory',recoveryHours:0});
  assert.equal(buffs.length,1);
  delete u.buffs;cast.resume(b,{members:['hero'],actors:s.sheets,buffs});
  assert.equal(cast.absorb(u,4),3);
  u.hp=0;cast.grant(b,u);assert(!cast.pool(u));
  u.hp=2;u.buffs=[{spell:'false-life',hp:1}];cast.grant(b,u);assert.equal(cast.pool(u).hp,1);
  console.log('House: initiative changed at 30 ft, smoke/distance/block refused. Board: refresh, transfer, zero HP and other pool passed.');
}
function orders(){
  // Only the offline historical builder reads this exact pinned public gear.
  // The current gameplay VM has already loaded the real reader above.
  fs.copyFileSync(path.join(root,'private/zerotier44/release62b/game/creator-gear.js'),path.join(tmp,'game/creator-gear.js'));
  const M=local('character-build/mystic/index'),F=local('mystic/final-orders');
  function scene(order,level,steps,tapes={}){
    const actor=order==='clairvoyant'?'hero':'ally';
    let history=[],context;
    for(let i=1;i<=level;i++){
      const f=M.sample(order,actor,history);
      if(i===1){
        f.picks.talents=['energy-beam'];
        f.picks.disciplines=['psionic-restoration'];
        if(actor==='hero')f.picks.bonus=['psychic-assault'];
      }
      const r=M.bindings['mystic.preview']({row:{},...f});
      assert(r.eligible,r.reasons?.join(', '));history=r.grants[0].history;
      context={...f.context,history};
    }
    const sheet=M.rebuild(context),units={
      [actor]:{hp:1,maxHp:sheet.profile.maxHp,side:'ally',conditions:['disease','poison','marked']},
      friend:{side:'ally',hp:3,maxHp:50},foe:{side:'enemy',hp:50,maxHp:50,saves:{dex:0,con:0}}
    };
    Object.values(units).forEach((v,q)=>v.position={q,r:0,z:0});
    const offers=Object.fromEntries(steps.map((step,i)=>['o'+i,{verified:true,actor,revision:i,allowed:true,...step}]));
    const host=F.open({context,units,offers,...tapes});
    let state=host.start();
    return {run(hold=false){
      const i=state.revision,cmd={actor,request:'r'+i,offer:'o'+i,revision:i};
      const event=['start','end','day','chaos','combat-end','roll'].includes(steps[i].kind);
      const send=event?host.observe:host.send;
      if(hold){
        const prior=structuredClone(state);assert.throws(()=>send(state,cmd),/Order held/);
        assert.deepEqual(state,prior);return state;
      }
      if(!i){assert.throws(()=>host.send(state,cmd));assert.throws(()=>send(state,{...cmd,level:5}))}
      state=send(state,cmd);
      return state;
    },restore(){
      const {text,head}=host.checkpoint(state);
      assert.deepEqual(host.restore(text,head),state);
      assert.throws(()=>host.restore(text+' ',head));
    }};
  }
  const turn=n=>({kind:'start',clock:n*6,turn:n}),end={kind:'end'},omen={kind:'draw',pay:'omen'};
  const play=(card,extra)=>({kind:'play',card:'exp-card-'+card,...extra});
  const moon=play('moon',{targets:['hero','friend'],groupApproved:true,dice:[1,2]});
  const sun=play('sun',{targets:['foe'],groupApproved:true,dice:[1,5,20]});
  const target={target:'friend',targetApproved:true};
  const roll={kind:'roll',plain:true,source:'friend',type:'check',mod:0,dc:15,dice:[5]};
  const c=scene('clairvoyant',5,[turn(1),omen,moon,end,turn(2),{kind:'draw',pay:'psi'},end,turn(3),
    sun,end,turn(4),omen,play('scroll',target),roll,end,turn(5),omen,end,{kind:'day',day:1},
    turn(6),omen,play('reaper',target)],{deck:['moon','sun','scroll','warden','reaper'].map(x=>'exp-card-'+x)});
  assert.equal(c.run().omens,3);c.run();assert.equal(c.run().units.friend.hp,11);
  c.run();c.run();assert.equal(c.run().psi,25);c.run();c.run();
  const delayed=c.run();assert.equal(delayed.units.foe.hp,44);assert.equal(delayed.bonus,false);
  c.run();c.run();c.run();c.run();assert(c.run().entries.at(-1).result.passes);
  c.run();c.run();assert.equal(c.run().omens,0);c.run();assert.equal(c.run().omens,3);
  c.run();assert.equal(c.run().entries.at(-1).result.replaced,'exp-card-warden');
  assert.equal(c.run(true).held.id,'exp-card-reaper');c.restore();
  const attack={...roll,type:'attack',target:'foe',targetApproved:true,dc:20,dice:[17]};
  const extra=scene('clairvoyant',3,[turn(1),omen,play('oracle',target),{...roll,type:'save',dice:[]},
    {...roll,type:'save'},end,turn(2),omen,play('slayer',target),attack,end,turn(3),{kind:'draw',pay:'psi'},
    play('wanderer',{...target,to:{q:13,r:0,z:0},singleCell:true,sameArea:true,destinationApproved:true}),
    end,turn(4),{kind:'draw',pay:'psi'},play('warrior',target),{...attack,dice:[15]},
    end,turn(5),{kind:'draw',pay:'psi'},play('warden',{target:'foe',targetApproved:true}),{...attack,dice:[15]},
    end,{...turn(6),clock:90},attack],
    {deck:['oracle','slayer','wanderer','warrior','warden'].map(x=>'exp-card-'+x)});
  const next=n=>{let state;while(n--)state=extra.run();return state.entries.at(-1).result};
  assert(next(4).automatic);assert(!next(1).passes);assert(next(5).crit);
  assert.equal(next(4).feet,60);assert(next(5).passes);assert(!next(5).passes);assert(!next(3).crit);
  const blast={kind:'power',id:'psychic-assault',mode:'psionic-blast',cost:1,target:'foe',targetApproved:true,
    visible:true,feet:10,dice:[1]};
  const basic=scene('clairvoyant',1,[turn(1),blast]);assert.equal(basic.run().omens,2);assert.equal(basic.run().units.foe.hp,49);
  const luck=scene('clairvoyant',3,[turn(1),blast,{...roll,type:'attack',source:'hero',target:'foe',targetApproved:true,dice:[1]}]);
  luck.run();assert.equal(luck.run().units.foe.hp,48);luck.run(true);
  const heal={kind:'power',id:'psionic-restoration',mode:'mend-wounds',target:'friend',targetApproved:true,inReach:true,cost:1,dice:[2]};
  const renewal={d20:19,roll:47,dice:[1,2,3]};
  const first=scene('unbound',1,[turn(1),heal],{wild:[renewal]});first.run();assert.equal(first.run().psi,3);
  const u=scene('unbound',5,[turn(1),heal,end,turn(2),heal,end,turn(3),{kind:'chaos',state:'active',adjudicated:true},
    heal,{kind:'beam',type:'fire',visible:true,feet:5,target:'foe',targetApproved:true,dice:[1,5,3]},
    end,turn(4),heal,end,turn(5),heal],{wild:[{d20:18},renewal,{d20:13,roll:5},{d20:16,roll:40},{d20:20,roll:21}]});
  u.run();assert.equal(u.run().psi,26);u.run();u.run();
  const renewed=u.run();assert.equal(renewed.psi,26);assert.equal(renewed.units.ally.hp,7);
  assert.deepEqual(renewed.units.ally.conditions,['marked']);u.run();u.run();u.run();assert.equal(u.run().actions,1);
  assert.equal(u.run().units.foe.hp,42);u.run();u.run();u.run();u.run();assert.equal(u.run().psi,24);
  assert.equal(u.run(true).index,4);u.restore();
  const h=scene('unbound',3,[turn(1),heal,end,turn(2),
    {kind:'beam',type:'fire',visible:true,feet:5,target:'foe',targetApproved:true,dice:[20,1,7]}],
    {wild:[{d20:19,roll:35}]});
  h.run();assert(h.run().heightened);h.run();h.run();
  const hit=h.run();assert(!hit.heightened);assert.equal(hit.units.foe.hp,43);
  console.log('Isolated: Omen, paid draw, daily refill, replacement, free/delayed use, healing, save, check, damage floor, surge threshold, battery, eight cards, four surges, holds and replay passed.');
}
try{
  setup();
  if(process.argv[2]==='orders')local('game-runtime');
  else house();
  if(process.argv[2]!=='house')orders();
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
