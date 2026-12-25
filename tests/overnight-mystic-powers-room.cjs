'use strict';
const assert=require('node:assert/strict');
const h=require('../campaign/mystic/powers-stage.cjs').stage();
const rules=require('../campaign/mystic/powers-rules.cjs');
const {C}=h,K=C.house43.creator;
const E=h.get('dm-house-events43'),B=h.get('dm-house-battle43');
const pos=x=>[1,x,0];
const cells=Array.from({length:5},(_,i)=>({at:pos(i),neighbors:[pos(i-1),pos(i+1)]}));
const zone={status:'measured',cells};
h.get('room-geometry43').load=()=>({places:{lab:zone}});
const foe={hp:100,dex:0,ac:12,label:'Test opponent',resist:[],immune:[]};
function scene(seat,order,discipline,level=1,range=1,companion=null){
  const caster=h.starter('June',{order,discipline}),other=K.defaults(companion??'fighter');
  const partyBuild=seat==='hero'?K.party(caster,other):K.party(other,caster);
  const s=E.start({inventory:{entry:'lab'}},{play:'a'.repeat(32),seed:7,partyBuild});
  s.actor=seat;
  for(let n=2;n<=level;n++){
    const a=s.sheets[seat],member=s.awards.members[seat];
    const picks=C.house43.level(a,n,n===3?{'mystic-disciplines':['mastery-of-ice']}:{}).picks;
    const step={level:n,picks};
    assert.throws(()=>C.growth.apply(a,step,member));
    member.queue.push({cause:'test-'+n,level:n});
    rules.choices(C,s,step);
    s.sheets[seat]=C.growth.apply(a,step,member);
    h.get('dm-house-awards43').accept(s.awards,seat,step);
  }
  s.members[seat].position=pos(0);
  s.members[seat].light={kind:'test',until:600};
  const f=s.fight={place:'lab',slot:'test',party:[seat],origins:[pos(range)],hp:[100]};
  if(companion){
    const second=seat==='hero'?'ally':'hero';
    f.party.push(second);
    s.members[second].position=pos(1);
  }
  B.create(s,f,foe);
  f.index=f.order.indexOf(seat);
  return s;
}
function menu(s,p=foe){
  const list=[];
  B.options(s,p,(op,key,label)=>{if(key.action==='mystic')list.push({...key,label})});
  return list;
}
function pick(s,mode,cost=0,filter=()=>true,p=foe){
  const option=menu(s,p).find(v=>v.mode===mode&&v.cost===cost&&filter(v));
  assert(option,mode);
  const {label,...cmd}=option;
  return cmd;
}
function run(s,cmd,p=foe,rows=[]){return B.advance(s,s.fight,p,cmd,rows)}
function refuse(s,cmd){
  const prior=structuredClone(s);
  assert.throws(()=>run(s,cmd));assert.deepEqual(s,prior);
}
{
  const s=scene('ally','faceless','psychic-assault',2),a=s.sheets.ally;
  a.hp-=3;
  const cmd=pick(s,'psionic-blast',2,c=>c.recover),psi=a.resources.psi,hp=a.hp;
  for(const change of [{cost:0},{key:1},{mode:'corrosive-touch'}])refuse(s,{...cmd,...change});
  for(const patch of [{ending:'Defeat'},{pending:cmd}]){
    const ended=Object.assign(structuredClone(s),patch);refuse(ended,cmd);
  }
  const blocked=structuredClone(s);delete blocked.fight.origins;refuse(blocked,cmd);
  const board=structuredClone(s);board.fight.board=true;refuse(board,cmd);
  s.fight.hp=[1];assert.equal(run(s,cmd),'victory');
  assert.equal(a.resources.psi,psi-2);assert.equal(a.hp,hp+2);
  assert(s.fight.used&&s.fight.bonus);refuse(s,cmd);
}
{
  const s=scene('hero','blade','corrosive-metabolism'),p={...foe,dex:-10,immune:['fire']};
  const free=pick(s,'energy-beam',0,c=>c.element==='fire',p);
  refuse(s,{...free,element:'psychic'});
  run(s,free,p);assert.equal(s.fight.hp[0],100);assert.equal(s.sheets.hero.resources.psi,4);
  const far=scene('hero','blade','corrosive-metabolism',1,2);
  assert(!menu(far).some(o=>o.mode==='corrosive-touch'));
  const near=scene('hero','blade','corrosive-metabolism');
  run(near,pick(near,'corrosive-touch',1),p);
  assert(near.fight.hp[0]<100);assert.equal(near.sheets.hero.resources.psi,3);
}
{
  const s=scene('ally','avatar','psionic-restoration',3);
  const a=s.sheets.ally,psi=a.resources.psi;
  assert.throws(()=>C.house43.level(a,4));
  assert(!menu(s).some(v=>v.mode==='mind-thrust'));
  const p={...foe,intSave:-10};
  const strike=pick(s,'mind-thrust',0,()=>true,p);
  run(s,pick(s,'frozen-sanctuary',3));
  assert.equal(a.resources.psi,psi-3);assert.equal(s.buffs[0].hp,20);
  assert(s.fight.bonus&&!s.fight.used);
  run(s,strike,p);assert(s.fight.hp[0]<100);
}
{
  const s=scene('hero','avatar','psionic-restoration',1,3,'fighter');
  const t=s.sheets.ally;t.hp-=2;
  const hp=t.hp;
  const both=pick(s,'soothing-presence',1,c=>c.key==='both');
  const far=structuredClone(s);far.members.ally.position=pos(2);refuse(far,both);
  run(s,both);
  assert.deepEqual(s.buffs.map(b=>b.hp),[3,3]);
  run(s,pick(s,'mend-wounds',2,c=>c.key==='ally'));
  assert(t.hp>hp&&t.hp<=hp+2);assert.equal(s.sheets.hero.resources.psi,1);
}
{
  const s=scene('ally','faceless','exp-nomadic-legend',1,3,'wizard');
  const t=s.sheets.hero,max=t.slots[0];
  assert(!menu(s).some(c=>c.mode==='exp-restore-memory'));
  t.slots[0]--;
  const restore=pick(s,'exp-restore-memory',2);
  refuse(s,{...restore,key:'ally'});
  run(s,restore);
  assert.equal(t.slots[0],max);assert.equal(s.sheets.ally.resources.psi,2);
}
console.log('N17D · both seats, measured combat, healing, recovery, defense, blocked modes, queued growth and victory passed');
