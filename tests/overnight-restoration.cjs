// Only public actors and a two-cell room. The reader gets no private data.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const E=require('../campaign/dm-house-events43.cjs');
const B=require('../campaign/dm-house-battle43.cjs');
const G=require('../campaign/room-geometry43.cjs');
const R=require('../campaign/session-restoration43.cjs');
const {id}=R,clone=structuredClone,other=k=>k==='hero'?'ally':'hero';
const a=[1,0,0],b=[1,1,0];
const zone=()=>({status:'measured',cells:[{at:a,neighbors:[b]},{at:b,neighbors:[a]}]});
G.load=pin=>{assert.equal(pin,G.full);return {places:{yard:zone()}}};
const foe={label:'Fixture',special:'stench',hp:30,count:1,ac:12,dex:0,immune:[],resist:[],
  multi:1,attack:20,damage:[1,4,0],type:'physical'};
function scene(k='ally',cls='cleric',learn=true,special='stench'){
  const draft=K.defaults(cls),fighter=K.defaults('fighter');
  const [hero,ally]=k==='hero'?[draft,fighter]:[fighter,draft];
  const s=E.start({inventory:{entry:'yard'}},{play:'b'.repeat(32),seed:1,partyBuild:K.party(hero,{...ally,name:'Pip'})});
  for(const level of [2,3]){
    const actor=s.sheets[k],{picks}=C.house43.level(actor,level,{});
    if(learn&&level===3&&cls!=='cleric')picks['growth-spell-'+(cls==='bard'?'learn':'prepared')][0]=id;
    s.sheets[k]=C.growth.apply(actor,{level,picks});
  }
  s.members.hero.position=a;s.members.ally.position=b;
  s.members[k].light={kind:'test',until:600};
  const f=s.fight={id:'lab',slot:'lab',place:'yard',party:[other(k),k],hp:[foe.hp],origins:[]};
  const profile={...foe,special};
  B.create(s,f,profile);
  // Fix only the turn order. The native hit, damage, paralysis and poison
  // saves still use the normal deterministic room roll stream.
  f.order=['enemies',k,other(k)];f.index=0;
  B.advance(s,f,profile,null,[]);
  assert.equal(s.actor,k);
  assert.equal(f.effects[other(k)].frozen,10);
  assert.equal(f.effects[k].poisoned,special==='stench');
  return s;
}
function menu(s,lookup=zone){
  const out=[];
  R.options(s,lookup,(action,key,label,params)=>out.push({op:'battle',key:{action,key,...params},label,verb:'tactic'}));
  return out;
}
function spend(s,key){
  const rows=[];
  R.cast(s,key,zone,rows);
  return rows;
}
function refuse(s,key,lookup=zone){
  const before=clone(s),rows=[];
  assert.throws(()=>R.cast(s,key,lookup,rows));
  assert.deepEqual(s,before);assert.deepEqual(rows,[]);
}
test('real failed saves in both seats, no invented immunity or extra roll, turn restored to the ally',()=>{
  for(const k of ['hero','ally']){
    const s=scene(k),t=other(k);
    s.senses=[{caster:k,id:'detect-magic',until:600}];
    s.buffs=[{caster:k,target:k,spell:'sanctuary',left:3}];
    const before=clone(s),choices=menu(s);
    assert.deepEqual(s,before);
    assert.equal(choices.length,2);
    for(const {key,label} of choices){
      assert.equal(key.slot,2);
      assert.match(label,/Lesser Restoration · .+ · End (poisoning|paralysis) · Action · Slot 2$/);
      const x=clone(s),y=clone(s);
      const rows=spend(x,key);
      assert.deepEqual(spend(y,key),rows);assert.deepEqual(x,y);
      assert.equal(rows[0].cause,'battle.'+id);
      assert.deepEqual(rows[0].audience,key.key===k?[k]:[k,t]);
      assert.equal(x.sheets[k].slots[1],1);assert.deepEqual(x.sheets[t],s.sheets[t]);
      assert.equal(x.fight.used,true);assert.equal(x.fight.bonus,false);
      assert.equal(x.fight.effects[k].immune,false);
      assert.equal(x.fight.effects[k].poisoned,key.key!==k);
      assert.equal(x.fight.effects[t].frozen,key.key===t?0:10);
      for(const field of ['dice','clock','senses','buffs'])assert.deepEqual(x[field],s[field]);
      refuse(x,key);
      if(key.key===t){
        B.advance(x,x.fight,foe,{action:'end',key:k},[]);
        assert.equal(x.actor,t);
      }
    }
  }
});
test('explicitly choose one active condition, neither HP nor other impairments change',()=>{
  const s=scene('ally','cleric',true,'paralysis'),e=s.fight.effects.hero;
  assert.equal(menu(s).length,1);
  e.poisoned=true;e.grab=true;
  const targets=menu(s);assert.equal(targets.length,2);
  for(const {key} of targets){
    const x=clone(s);spend(x,key);
    const changed=x.fight.effects.hero;
    assert(changed.grab);
    assert.equal(changed.poisoned,key.condition!=='poisoned');
    assert.equal(changed.frozen,key.condition==='paralyzed'?0:10);
    assert.deepEqual(x.members,s.members);
  }
  e.frozen=0;e.poisoned=false;
  assert.deepEqual(menu(s),[]);
});
test('only earned and currently prepared access, including a deferred druid preparation',()=>{
  const bard=scene('hero','bard'),druid=scene('ally','druid');
  assert.equal(menu(bard).length,2);
  assert.deepEqual(menu(scene('hero','bard',false)),[]);
  assert.deepEqual(menu(druid),[]);
  druid.sheets.ally=C.longRest(druid.sheets.ally);
  assert.equal(menu(druid).length,2);
  const denied=scene('hero','bard',false);
  denied.sheets.hero.prepared.push(id);
  refuse(denied,menu(bard)[0].key);
});
test('stale, unreachable, forged and unavailable requests refuse before charging',()=>{
  const s=scene(),key=menu(s).find(o=>o.key.key==='hero').key;
  for(const change of [
    x=>x.fight.effects.hero.frozen=0,x=>x.fight.effects.ally.frozen=1,x=>x.fight.effects.ally.surprised=true,
    x=>x.members.hero.position=[1,0,1],x=>x.members.hero.position=[2,0,0],x=>x.members.hero.fallen=true,
    x=>x.members.hero.place='away',x=>x.sheets.hero.hp=0,x=>x.sheets.ally.slots[1]=0,x=>x.fight.party=['ally'],
    x=>x.fight.index=0,x=>x.fight.used=true,x=>x.fight.reaction={},x=>x.fight.board={},
    x=>x.world.smoke=['yard'],x=>x.pending={},x=>x.fight=null
  ]){const x=clone(s);change(x);refuse(x,key)}
  for(const mod of [{slot:1},{slot:3},{key:'enemy'},{condition:'blind'},{condition:'poisoned'},{damage:5}])
    refuse(s,{...key,...mod});
  for(const bad of [{status:'held'}, {status:'measured',cells:[{at:a,neighbors:[b]},{at:b,neighbors:[]}]}])
    refuse(s,key,()=>bad);
});
test('wired native choices, payment, condition result, and visual',()=>{
  const s=scene();
  const collect=()=>{
    const out=[];
    B.options(s,foe,(op,key,label,verb)=>{if(key.action===id)out.push({op,key,label,verb})});
    return out;
  };
  const offered=collect();
  assert.deepEqual(offered,menu(s));
  const pending=offered.find(o=>o.key.key==='hero');
  const before={...clone(s),pending},rows=[];
  E.effect(rows,'turn',s.actor,s.fight.party,pending.label+'.');
  B.advance(s,s.fight,foe,pending.key,rows);s.revision++;
  assert.equal(s.fight.effects.hero.frozen,0);
  assert.equal(s.sheets.ally.slots[1],1);assert.deepEqual(collect(),[]);
  assert.throws(()=>B.advance(s,s.fight,foe,pending.key,rows));
  const view={actor:s.actor,stamp:'a'.repeat(64)};
  const magic=require('../campaign/magic-session.cjs').project(view,s,before,rows);
  assert(magic?.events.some(e=>e.kind==='heal'&&e.to==='target'));
});
