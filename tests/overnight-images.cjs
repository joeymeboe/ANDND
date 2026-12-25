'use strict';
// Exercise the deployed reader paths. Synthetic hooks cover private vetoes.
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),H=C.house43,K=H.creator;
const images=require('../campaign/session-images43.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const B=require('../campaign/dm-house-battle43.cjs'),id=images.id;
const seen={sees:true,reliesOnSight:true,seesThrough:false};
const foe={label:'Opponent',hp:30,ac:12,dex:0,immune:[],resist:[],multi:1,attack:10,
  damage:[1,4,0],type:'physical',illusion:()=>seen};
let learned=false;
function scene(cls='cleric',k='hero',seed=1){
  const d=K.defaults(cls),f=K.defaults('fighter');
  if(cls==='cleric')d.picks['class-subclass']=['trickery'];
  const partyBuild=K.party(k==='hero'?K.adjust(d):f,{...(k==='hero'?f:K.adjust(d)),name:'Pip'});
  const s=E.start({inventory:{entry:'yard'}},{seed,play:'c'.repeat(32),partyBuild});
  s.actor=k;s.members[k].position=[1,0,0];
  for(const level of [2,3]){
    const a=s.sheets[k],plan=H.level(a,level),picks=plan.picks;
    if(cls==='druid'&&picks['growth-land'])picks['growth-land']=['coast'];
    const control=cls==='sorcerer'&&level===3;
    if(control){
      const field=plan.fields.find(f=>f.id==='growth-spell-learn');
      assert(Object.hasOwn(field.options,id)&&!field.disabled?.[id]);
      assert(H.level(a,level,{},[id]).fields.find(f=>f.id===field.id).disabled[id]);
      learned=true;
      picks['growth-spell-learn'][0]=id;
    }
    const step={level,picks};
    H.checkAdvance(a,step);
    s.sheets[k]=C.growth.apply(a,step);
  }
  assert(s.sheets[k].prepared.includes(id));
  const fight=s.fight={id:'lab',slot:'lab',place:'yard',party:[k],hp:[foe.hp],origins:[]};
  B.create(s,fight,foe,[]);
  // Fix the order only. Two real initiative dice precede the attack tape.
  fight.order=[k,'enemies'];fight.index=0;
  assert.equal(s.dice,2);
  return s;
}
function menu(s,p=foe){
  const out=[];
  B.options(s,p,(op,key,label,verb)=>out.push({op,key,label,verb}));
  return out;
}
const imageMenu=(s,p)=>menu(s,p).filter(q=>images.handles(q.key.action));
function choose(s,action,p=foe){
  const cmd=menu(s,p).find(c=>c.key.action===action);
  assert(cmd,action);
  const rows=[];
  assert.equal(B.advance(s,s.fight,p,cmd.key,rows),null);
  return rows;
}
const attacks=rows=>rows.filter(r=>r.cause.startsWith('images.attack.')).map(r=>r.data);
for(const cls of ['cleric','druid'])for(const k of ['hero','ally']){
  const s=scene(cls,k),a=s.sheets[k];
  assert(a.alwaysPrepared.includes(id));assert.equal(a.slots[1],2);
  const before=structuredClone(s),[option]=imageMenu(s);
  assert.deepEqual(structuredClone(s),before);assert.match(option.label,/3 duplicates.*Action · Slot 2/);
  assert.deepEqual(option.key,{action:id,key:k,slot:2});
  for(const change of [q=>q.fight.used=true,q=>q.fight.bonusSpell=true,q=>q.fight.reaction={},q=>q.pending={},
    q=>q.fight.board={},q=>q.fight.effects[k].frozen=1,q=>q.sheets[k].slots[1]=0,
    q=>q.members[k].place='away',q=>q.sheets[k].hp=0]){
    const stale=structuredClone(before);change(stale);
    const initial=structuredClone(stale);
    assert.throws(()=>B.advance(stale,stale.fight,foe,option.key,[]));
    assert.deepEqual(stale,initial);
  }
  for(const forged of [{...option.key,slot:1},{...option.key,target:'enemy'},{...option.key,key:k==='hero'?'ally':'hero'}])
    assert.throws(()=>B.advance(s,s.fight,foe,forged,[]));
  s.senses=[{id:'detect-magic',caster:k,until:600}];
  choose(s,id);
  assert.equal(a.slots[1],1);assert.equal(s.dice,2);assert.equal(s.clock,0);
  assert(s.fight.used&&!s.fight.bonus);assert(s.senses);assert.equal(images.current(s,k).images,3);
  assert.equal(imageMenu(s).length,0);
  const rows=[];E.tick(s,59,rows);assert(images.current(s,k));
  E.tick(s,1,rows);
  assert(!images.current(s,k));assert(!s.fight.effects[k].images);
  assert.equal(rows.length,1);assert.deepEqual(rows[0].audience,[k]);
  assert(s.senses);assert.equal(a.slots[1],1);
}
{
  const s=scene();
  assert.equal(E.canSee(s,'hero'),false); // The attacker can still see.
  for(const illusion of [undefined,()=>null,()=>({sees:true}),()=>({...seen,sees:false}),
    ()=>({...seen,reliesOnSight:false}),()=>({...seen,seesThrough:true}),()=>seen]){
    const q=structuredClone(s),p={...foe,illusion};
    if(illusion&&illusion()===seen)q.world.smoke=['yard'];
    assert.deepEqual(imageMenu(q,p),[]);
    const live=structuredClone(s);choose(live,id);
    live.world=structuredClone(q.world);
    const bare=structuredClone(live);delete bare.fight.effects.hero.images;
    assert.deepEqual(choose(live,'end',p),choose(bare,'end',p));
    assert.equal(live.dice,bare.dice);assert.equal(live.sheets.hero.hp,bare.sheets.hero.hp);
    assert.equal(images.current(live,'hero').images,3);
  }
}
{
  // Seed 1 starts 13/11, 18/9, 11/16 after initiative. Three image hits,
  // then an ordinary attack. Do not charge HP or on-hit riders for images.
  const s=scene(),p={...foe,multi:4},a=s.sheets.hero,hp=a.hp;
  choose(s,id,p);
  const rows=choose(s,'end',p),events=attacks(rows);
  assert.deepEqual(events.map(r=>[r.threshold,r.remaining]),[[6,2],[8,1],[11,0]]);
  assert(events.every(r=>r.ac===10+C.profile(a).mods.dex));
  assert(!images.current(s,'hero'));
  const summary=rows.find(r=>r.cause.startsWith('foe.')).data;
  assert.equal(summary.hits,1);assert.equal(summary.loss,hp-a.hp);assert(summary.loss>0);
  assert.equal(s.dice,10);
}
{
  // Natural 1 and 20 against an image, even with a high attack modifier.
  const s=scene('cleric','hero',3025),p={...foe,multi:2,attack:30};
  choose(s,id,p);
  s.fight.effects.hero.grab=true;
  s.buffs=[{target:'hero',caster:'hero',spell:'armor-of-agathys',hp:5,left:10,slot:1}];
  const rows=choose(s,'end',p);
  assert.deepEqual(attacks(rows).map(r=>[r.hit,r.remaining]),[[false,3],[true,2]]);
  assert.equal(s.fight.hp[0],foe.hp);assert.equal(s.buffs[0].hp,5);assert.equal(s.dice,6);
  choose(s,'dismiss-mirror-image',p);
  assert(!images.current(s,'hero'));assert(s.fight.used);assert.equal(s.sheets.hero.slots[1],1);
}
{
  const s=scene(),p={...foe,wisSave:-20};
  choose(s,id,p);
  s.buffs=[{target:'hero',caster:'hero',spell:'sanctuary',left:10}];
  // The Trickery domain doesn't prepare Sanctuary. Use a valid Life ally.
  const d=K.defaults('cleric');d.picks['class-prepared'][0]='sanctuary';
  s.sheets.ally=K.members(K.party(K.defaults('fighter'),{...K.adjust(d),name:'Pip'})).ally;
  s.buffs[0].caster='ally';
  assert.equal(attacks(choose(s,'end',p)).length,0);
  assert.equal(s.dice,3);assert.equal(images.current(s,'hero').images,3);
}
{
  // Seed 36 gives 2 (body), 10+5 (hit), then 13 and 12+5 against a
  // duplicate. Shield protects only the body. The resume uses the held hit.
  const s=scene('sorcerer','hero',36),p={...foe,multi:2,attack:5},a=s.sheets.hero,hp=a.hp;
  choose(s,id,p);
  assert.deepEqual(attacks(choose(s,'end',p)),[{roll:2,threshold:6,redirected:false}]);
  assert.equal(s.dice,4);assert.equal(s.fight.reaction.roll.total,15);
  const held=structuredClone(s),declined=structuredClone(s);
  const rows=choose(s,'shield',p);
  assert.deepEqual(choose(held,'shield',p),rows);assert.deepEqual(held,structuredClone(s));
  assert.equal(s.dice,6);assert.equal(a.hp,hp);assert.equal(a.slots[0],3);
  assert.deepEqual(attacks(rows),[{roll:13,threshold:6,redirected:true,ac:12,total:17,hit:true,remaining:2}]);
  const refused=choose(declined,'decline',p);
  assert.equal(declined.dice,7);assert.equal(declined.sheets.hero.slots[0],4);
  assert(declined.sheets.hero.hp<hp);assert.equal(attacks(refused).length,1);
}
{
  // Actual opaque House quote, cancel, confirm and cold replay, including
  // a turn whose first attack consumes an image.
  const {yard}=require('./spell-house-return.cjs');
  const dm=yard(s=>Object.assign(s,scene()),{
    options:(s,push)=>B.options(s,foe,push),status:()=> 'Practice round',
    perform(s,c,rows){B.advance(s,s.fight,foe,c.key,rows)}
  });
  const {seed,play,partyBuild}=scene(),start=dm.start({seed,play,partyBuild});
  const go=(s,name)=>dm.choose(s,{head:dm.head(s),id:dm.scene(s).actions.find(q=>
    q.op===name||q.target?.action===name).id});
  const cold=s=>dm.restore(JSON.parse(JSON.stringify(s)),dm.head(s));
  const pending=go(start,id),kept=go(pending,'cancel');
  assert.equal(kept.play.sheets.hero.slots[1],2);assert(!images.current(kept.play,'hero'));
  const paid=go(cold(pending),'confirm');
  assert.equal(paid.play.sheets.hero.slots[1],1);
  const done=go(go(cold(paid),'end'),'confirm');
  assert.equal(images.current(done.play,'hero').images,2);
  assert.deepEqual(cold(done),done);
  const falseCount=structuredClone(done);falseCount.play.fight.effects.hero.images.images++;
  assert.throws(()=>dm.restore(falseCount,dm.head(done)));
}
{
  const {edge}=require('./overnight-warding-flare.cjs');
  const {place,to,from}=edge(),source=require('../campaign/dm-house-sources43.cjs');
  const profile=source.perception(source.sources().profiles);
  const s=scene(),m=s.members.hero;
  Object.assign(s.fight,{place,origins:[to]});Object.assign(m,{place,position:from});
  for(const row of Object.values(profile)){
    const p={...foe,...row,illusion:undefined,seesThrough:false};
    assert.equal(imageMenu(s,p).length,row.vision==='darkvision'?1:0);
    for(const change of [{visionFeet:4},{seesThrough:true},{seesThrough:undefined}])
      assert(!imageMenu(s,{...p,...change}).length);
  }
}
console.log('PASS Mirror Image · Trickery and Coast, both seats, source veto, 6/8/11, duplicate AC, Sanctuary, Shield resume/decline, dismissal and expiry.',
  {learned});
