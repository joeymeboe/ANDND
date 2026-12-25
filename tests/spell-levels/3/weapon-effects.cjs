// One offline check of the new paid continuations. The pilot contains only
// synthetic positions, reviewed options and disposable advancement profiles.
'use strict';
const assert=require('node:assert/strict');
const {load}=require('../../spell-world/pilot.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const {caster}=require('../../dm-spell-mage.cjs');
const one=()=>1,no=()=>assert.fail('unexpected roll');
const ids=['blinding-smite','crusaders-mantle','elemental-weapon','flame-arrows',
  'lightning-arrow','spirit-shroud','melfs-minute-meteors'];
const cold=s=>JSON.parse(JSON.stringify(s));
function check(id,actor,rank,context,casterProfile){
  const h=require('../../../campaign/spell-levels/3/'+id+'.cjs');
  const {state,choice,other,geometry:g,scene}=load(actor,context,false);
  const engine=create(library,scene,[h,counter]);
  state.sceneStamp='yard';state.turnNo=1;
  for(const u of Object.values(state.units))Object.assign(u,{maxHp:100,hp:100,saves:{dex:0,con:0,wis:0}});
  const p=state.casters[actor]=cold(casterProfile);
  p.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:[{id:'pouch',owner:actor,type:'components',quantity:1}]};
  const q={...choice,id,rank,targets:[]},stamp=state.sceneStamp;
  const reviewed={actor,stamp,revision:q.revision,reviewed:true};
  const type=id==='flame-arrows'?'quiver':id==='elemental-weapon'?'weapon':null;
  if(type){
    state.units.gear={kind:'object',type,position:{q:2,r:4,z:0},destroyed:false,magical:false,instance:'a'};
    g.objects=[];g.observers[actor].ids.push('gear');
    state.weaponOffers={[actor]:{pick:{...reviewed,[type]:'gear',instance:'a',energy:'cold'}}};
    q.targets=['gear'];q.decision='pick';
    if(rank===3){
      const bad=cold(state);bad.units.gear.instance='b';
      assert.throws(()=>engine.quote(bad,q));
    }
  }
  if(id==='spirit-shroud')q.decision='cold';
  const point={q:3,r:1,z:0};
  if(id==='melfs-minute-meteors'){
    state.meteorOffers={[actor]:{pick:{...reviewed,points:[point]}}};q.decision='pick';
    if(rank===3){
      state.counterOffers={[other]:[actor]};state.casters[other]=caster(other,'counterspell');
    }
  }
  const quote=engine.quote(state,q);
  let s=engine.commit(state,q,quote,quote.replace,one);
  if(state.counterOffers){
    assert(s.interrupt&&!s.effects.length);
    s=engine.respond(cold(s),engine.offers(s).find(o=>o.kind==='pass'),one);
  }
  s=cold(s);
  const link=h.active(s,actor);
  assert.equal(link.rank,rank);
  assert.equal(s.casters[actor].pools[quote.pool].remaining,p.pools[quote.pool].remaining-1);
  const event={actor,target:other,verified:true,instance:link.instance,revision:s.revision,stamp,
    hit:true,critical:false,weaponAttack:true,melee:true,magical:false,parts:[{type:'slashing',sum:2}]};
  switch(id){
    case 'blinding-smite':{
      const hit=h.strike(s,event,one);
      assert.equal(hit.units[other].hp,95);assert.equal(h.active(hit,actor).condition,'blinded');
      assert(!h.eligible(hit,event));hit.turn.active=other;
      assert(!h.repeat(hit,actor,++hit.turnNo,one).passes);
      assert.throws(()=>h.repeat(hit,actor,hit.turnNo,no));
      hit.units[other].saves.con=30;
      assert(h.repeat(hit,actor,++hit.turnNo,one).passes);assert(!h.active(hit,actor).condition);
      break;
    }
    case 'crusaders-mantle':{
      const attack={...event,actor:other,target:'guardian'};
      assert.equal(h.extra(s,scene(s,actor),attack,()=>4).sum,4);
      assert(!h.extra(s,scene(s,actor),{...event,actor:'guardian'},no));
      link.suppressed=true;assert(!h.extra(s,scene(s,actor),attack,no));break;
    }
    case 'elemental-weapon':{
      const n=[1,1,2,2,3][rank-3];
      assert.deepEqual(h.traits(s,'gear'),{magical:true,attack:n});
      assert.equal(h.extra(s,{...event,weapon:'gear',critical:true},one).sum,2*n);
      s.units.gear.instance='new';assert(!h.traits(s,'gear').magical);break;
    }
    case 'flame-arrows':{
      const n=12+2*(rank-3);assert.equal(link.remaining,n);
      const shot={...event,quiver:'gear',ammo:'arrow',ordinal:1,hit:false};
      assert(!h.shot(s,actor,shot,no));assert.throws(()=>h.shot(s,actor,shot,no));
      for(let i=2;i<n;i++)h.shot(s,actor,{...shot,ordinal:i},no);
      assert.equal(h.shot(s,actor,{...shot,ordinal:n,hit:true},()=>6).sum,6);
      assert(!h.active(s,actor));break;
    }
    case 'lightning-arrow':{
      const miss=h.strike(s,scene(s,actor),{...event,rangedWeaponAttack:true,hit:false},one);
      assert.equal(miss.units[other].hp,100-Math.floor((rank+1)/2));
      assert.deepEqual(miss.lastArrow.victims.map(v=>v.id),[actor]);
      assert.equal(miss.units[actor].hp,100-(rank-1));assert(!h.active(miss,actor));break;
    }
    case 'spirit-shroud':{
      assert.equal(h.extra(s,event,one).sum,[1,1,2,2,3][rank-3]);
      h.wound(s,actor,other,1);s.turn.active=other;h.turnStart(s,scene(s,actor),actor,true);
      assert.deepEqual(h.limits(s,other),{cannotHeal:true,speedPenalty:10});
      s.turn.active=actor;link.suppressed=true;h.turnStart(s,scene(s,actor),actor);
      link.suppressed=false;assert.deepEqual(h.limits(s,other),{cannotHeal:false,speedPenalty:0});break;
    }
    case 'melfs-minute-meteors':{
      assert.equal(s.units.guardian.hp,98);
      const again={...event,decision:'pick'};
      assert.throws(()=>h.launch(s,scene(s,actor),again,no));
      s.turnNo++;s.turn.bonus=true;
      Object.assign(s.meteorOffers[actor].pick,{revision:s.revision,points:[point,point]});
      const next=h.launch(s,scene(s,actor),again,one);
      assert.equal(next.units.guardian.hp,94);assert.equal(h.active(next,actor).remaining,2*rank-3);
      assert(!next.turn.bonus);assert.throws(()=>h.launch(next,scene(next,actor),again,no));break;
    }
  }
}
for(const id of ids){
  if(process.argv[2]&&!process.argv.slice(2).includes(id))continue;
  let count=0;
  for(const actor of ['hero','ally']){
    const {caster:profile,record}=earned(actor,id);
    for(const rank of record.ranks)for(const mode of ['field','room','board']){
      check(id,actor,rank,mode,profile);count++;
    }
  }
  console.log('PASS',id,count);
}
