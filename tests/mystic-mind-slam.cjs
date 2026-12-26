'use strict';
// Run from the checkout root. All characters and saves are disposable.
const path=require('node:path'),assert=require('node:assert/strict');
const load=file=>require(path.resolve(file+'.cjs')),camp=file=>load('campaign/'+file);
const C=camp('game-runtime').Characters,K=C.house43.creator;
const rules=camp('mystic10/powers-rules'),UA=camp('character-build/mystic/ua-powers/index');
const E=camp('dm-house-events43'),B=camp('dm-house-battle43'),T=camp('encounter-turns');
const id='mind-slam',talent='mystic-talents',legal=['energy-beam','mind-thrust',id,'light-step','beacon'];
const make=(name,first,order='avatar')=>K.adjust({...K.defaults('mystic'),name,origin:'Elf',
 picks:{[talent]:[first],'mystic-order':[order]}});
const draft=(hero,ally)=>K.party(make('Wren',hero),make('Tess',ally));
const field=plan=>plan.fields.find(f=>f.id===talent);
const apply=(a,step)=>C.growth.apply(a,step,{level:a.level,queue:[{level:step.level,cause:'fixture',actor:a.id}]});
const plain=x=>JSON.parse(JSON.stringify(x));
const slam=v=>v.target?.mode===id;
const choose=(dm,state,action)=>dm.choose(state,{id:action.id,head:dm.head(state)});
const op=(dm,state,kind)=>dm.scene(state).actions.find(v=>v.op===kind);
function projected(dm,state,spent=false){
 const {play,revision,partyBuild:draft}=state.play;
 const engine=camp('offline/sync/engine').bind(dm,camp('offline/pack/read').generation);
 const snapshot={play,adapter:dm.revision,draft,head:dm.head(state),state,effects:dm.verifiedEffects(state)};
 const cp=engine.wrap(play,{revision,snapshot},{v:1,revision:0,values:{}});
 const {view,stamp,state:loaded}=engine.inspect(plain(cp));
 const scene=dm.scene(loaded),s=loaded.play,map=camp('house-board-data').map();
 const grid=camp('game-runtime').Square.map(map).get(map.encounter.floor);
 const out=camp('session-desktop40').combatProjection(s,scene,{...view,stamp,revision,encounter:!!s.fight},view.head,cp.prefs,grid);
 const offers=scene.actions.filter(slam);
 assert.equal(offers.length===0,spent);
 for(const offered of offers){
  const unit=s.fight.board?'guardian':T.foeId(offered.target.key);
  assert(out.units.some(v=>v.id===unit));
  assert.deepEqual(out.targets.filter(v=>v.id===offered.id),[{id:offered.id,unit}]);
 }
 assert.equal(!!out.unavailable?.some(v=>v.name==='Mind Slam'&&v.reason==='Action spent.'),spent);
}
function builds(){
 for(const seat of ['hero','ally'])for(const first of legal)for(const second of legal.filter(x=>x!==first)){
  const d=make('Wren',first);
  assert.deepEqual(Object.keys(field(K.options(d)).options),legal);
  let a=K.actor(d,seat);
  for(let level=1;level<=5;level++){
   if(level>1){
    const plan=C.house43.level(a,level,{[talent]:[second]});
    const step={level,picks:plan.picks};
    if(level===3){
     assert.deepEqual(Object.keys(field(plan).options),legal.filter(v=>v!==first));
     assert.deepEqual(step.picks[talent],[second]);
     const s={actor:seat,sheets:{[seat]:a},awards:{members:{[seat]:{level:2,queue:[{level:3}]}}}};
     for(const invalid of [[],[first],[second,first],['bogus'],undefined]){
      const bad={level,picks:{...step.picks,[talent]:invalid}};
      assert.throws(()=>rules.choices(C,s,bad));assert.throws(()=>apply(a,bad));
     }
     assert.throws(()=>rules.choices(C,{...s,awards:{members:{[seat]:{level:2,queue:[]}}}},step));
     rules.choices(C,s,step);
    }else assert(!field(plan)&&!Object.hasOwn(step.picks,talent));
    C.house43.checkAdvance(a,step);
    a=apply(a,step);
   }
   const sheet=rules.profile(C,a),list=level<3?[first]:[first,second];
   assert.deepEqual(sheet.learning.talents,list);
   assert.deepEqual(C.profile(plain(a)).mystic,C.profile(a).mystic);
   for(const key of legal){
    if(!list.includes(key)){assert.throws(()=>rules.power(sheet,key,null,0));continue}
    const source=UA.preview({id:key,level,intelligence:a.scores.int}),p=rules.power(sheet,key,null,0);
    assert.deepEqual(p,{timing:source.timing,info:{name:source.name,dc:source.dc,target:source.target,effect:source.effect}});
    assert.throws(()=>rules.power(sheet,key,null,1));
   }
  }
 }
 const d=make('Wren','mind-thrust','clairvoyant');
 assert.deepEqual(Object.keys(field(K.options(d)).options),legal.slice(0,2));
 const a=K.actor(d,'hero'),two=apply(a,{level:2,picks:C.house43.level(a,2).picks});
 assert(!field(C.house43.level(two,3)));
 const bad=draft(id,id);bad.ally.picks[talent]=[id,id];assert.throws(()=>rules.party(C,bad));
 console.log('PASS creator and advancement · both seats, all '+legal.length*(legal.length-1)+' pairs to L5, source power parity, award and malformed choice refusals, prior defaults');
}
function mine(){
 const f=load('tools/architecture_audit/code/journey54').fixture({partyBuild:draft(...legal),seed:2});
 f.train((_a,step)=>{if(step.level===3)step.picks[talent]=[id]});
 f.reach('mine-den-patrol-charge');
 const {dm}=f,base=f.state.play,first=f.offers().find(slam);
 assert.match(first.label,/Mind Slam .*2d6 force .*Prone on damage .*CON save .*0 psi .*Action/);
 const pending=choose(dm,f.state,first);
 assert(op(dm,pending,'confirm').label.includes(first.label));
 const resumed=dm.restore(plain(pending),dm.head(pending));
 const cancelled=choose(dm,resumed,op(dm,resumed,'cancel'));
 assert.deepEqual([cancelled.play.dice,cancelled.play.fight,cancelled.play.sheets],[base.dice,base.fight,base.sheets]);
 for(const seat of ['hero','ally']){
  assert.equal(f.state.play.actor,seat);
  const who=f.state.play.sheets[seat],other=seat==='hero'?'ally':'hero';
  const peer=plain(f.state.play.sheets[other]);
  assert.equal(who.level,5);assert.deepEqual(who.advances[1].picks[talent],[id]);
  const cmd=f.offers().find(slam);projected(dm,f.state);
  f.act(cmd);
  projected(dm,f.state,true);
  const s=f.state.play;
  assert(s.fight.used&&!s.fight.bonus);assert(!f.offers().some(slam));
  assert.equal(s.sheets[seat].resources.psi,27);
  assert.deepEqual(s.sheets[other],peer);
  assert.throws(()=>choose(dm,f.state,cmd));
  const rows=dm.verifiedEffects(f.state).events.filter(v=>v.revision===s.revision);
  const row=rows.find(v=>v.cause==='mystic.attack');
  assert.equal(row.data.mode,id);assert.equal(row.data.cost,0);assert.equal(row.data.actor,seat);
  assert.equal(row.data.type,'force');assert.equal(row.data.rolls.length,row.data.saved?1:3);
  assert(!rows.some(v=>v.cause==='mystic.spend'));
  if(seat==='hero')f.act(f.offers().find(v=>v.target?.action==='end'));
 }
 const cold=camp('dm-house43').open();
 assert.deepEqual(cold.restore(plain(f.state),dm.head(f.state)),f.state);
 const altered=plain(f.state);altered.play.sheets.ally.advances[1].picks[talent]=['energy-beam'];
 assert.throws(()=>cold.restore(altered,dm.head(f.state)));
 console.log('PASS Mine · both roles earned at L3 and used at L5, preview, cancellation, save/resume, cost, one action, stale and altered save refusals');
 return {base,cmd:first.target};
}
function cases({base,cmd}){
 const i=cmd.key,p=camp('shared-world/index').catalog().profiles[base.fight.id];
 const offers=s=>{const out=[];B.options(s,p,(_,c,label)=>{if(c.mode===id&&c.key===i)out.push({c,label})});return out};
 const advance=(s,c)=>{const rows=[];B.advance(s,s.fight,p,c,rows,()=>{});return rows};
 const refuse=(s,c)=>{const before=structuredClone(s);assert.throws(()=>advance(s,c));assert.deepEqual(s,before)};
 for(const edit of [
  s=>s.fight.used=true,s=>s.fight.hp[i]=0,s=>s.fight.effects.hero.charmedBy=i,
  s=>s.fight.effects[T.foeId(i)]={invisible:true},s=>s.sheets.hero=K.actor(K.defaults('mystic'),'hero'),
  s=>delete s.fight.profiles[i].size,s=>delete s.fight.profiles[i].proneImmune,
  s=>delete s.fight.profiles[i].scores.con
 ]){
  const s=structuredClone(base);edit(s);assert.equal(offers(s).length,0);refuse(s,cmd);
 }
 for(const edit of [{cost:1},{recover:true},{key:'hero'},{element:'fire'},{prone:true}])
  refuse(structuredClone(base),{...cmd,...edit});
 for(const trait of ['tiny','small','medium','large','huge','gargantuan','proneImmune','immune','temp','resist','saved','dead']){
  const s=structuredClone(base),g=s.fight,t=g.profiles[i],a=s.sheets.hero;
  a.resources.psi=0;
  t.size=['tiny','small','medium','large','huge','gargantuan'].includes(trait)?trait:'medium';
  t.proneImmune=trait==='proneImmune';
  t.hp=g.hp[i]=trait==='dead'?1:80;
  if(trait==='temp')g.tempHp={[i]:80};
  if(['immune','resist'].includes(trait))t[trait]=['force'];
  const dc=C.profile(a).mystic.dc;
  // At this face, the registered CON save and the unmodified score
  // produce different outcomes. The registered save takes priority.
  for(s.dice=0;s.dice<1000;s.dice++)if(E.die({...s})===dc-1)break;
  assert(s.dice<1000);
  t.conSave=Number(trait==='saved');
  const probe={...s};E.die(probe);
  const raw=trait==='saved'?0:E.die(probe,6)+E.die(probe,6);
  const damage=trait==='immune'?0:trait==='resist'?Math.floor(raw/2):raw;
  const loss=trait==='temp'?0:Math.min(damage,g.hp[i]);
  const prone=damage>0&&!['huge','gargantuan','proneImmune','dead'].includes(trait);
  assert.equal(offers(s).length,1);
  const prev=g.hp[i],rows=advance(s,cmd);
  assert.equal(s.dice,probe.dice);assert.equal(a.resources.psi,0);assert(g.used&&!g.bonus);
  assert.equal(g.hp[i],prev-loss);assert.equal(!!g.prone?.[i],prone,trait);
  assert.equal(rows.some(v=>v.line?.includes('Falls prone.')),prone);
  if(trait==='temp')assert.equal(g.tempHp[i],80-damage);
 }
 console.log('PASS room · zero psi, size boundaries, CON tie, prone immunity, force defenses, temporary HP, defeat, visibility and forged command refusals');
}
function landing(){
 const dm=camp('dm-house43').open(),source=camp('dm-house-sources43'),x=source.sources();
 const {size,proneImmune,canStand}=source.perception(x.profiles).armor;
 assert.deepEqual([size,proneImmune,canStand],['medium',false,true]);
 let state=dm.start({play:'c'.repeat(32),seed:1,partyBuild:draft(id,id)});
 const pick=match=>{const c=dm.scene(state).actions.find(match);assert(c);state=choose(dm,state,c)};
 pick(c=>c.verb==='follow');
 for(const name of ['Portico','Foyer','Main hall','Upper hall','Third-floor landing']){
  pick(c=>c.verb==='go'&&x.rules.rooms[c.destination].name===name);pick(c=>c.verb==='confirm');
 }
 const initial=state.play,actor=initial.sheets.hero;
 projected(dm,state);
 const first=dm.scene(state).actions.find(slam);
 assert.match(first.label,/1d6 force .*Prone on damage .*CON save .*0 psi .*Action/);
 pick(slam);pick(c=>c.verb==='confirm');
 projected(dm,state,true);
 const b=state.play.fight.board;
 assert(b.units.guardian.prone&&b.units.guardian.slipped&&!b.units.hero.action);
 assert.equal(b.units.hero.resources.psi,actor.resources.psi);
 const dice=b.rolls.filter(v=>v.kind===id);
 assert.equal(dice.length,1);assert.equal(dice[0].sides,6);
 assert.equal(b.units.guardian.hp,33-dice[0].value);
 const fresh=camp('dm-house43').open();assert.deepEqual(fresh.restore(plain(state),dm.head(state)),state);
 pick(c=>c.label==='End Turn');if(state.play.pending)pick(c=>c.verb==='confirm');
 const next=state.play.fight.board;
 assert(!next.units.guardian.prone&&!next.units.guardian.slipped);
 assert.equal(state.play.actor,'ally');pick(slam);pick(c=>c.verb==='confirm');
 assert.equal(state.play.sheets.ally.resources.psi,4);
 assert.deepEqual(fresh.restore(plain(state),dm.head(state)),state);
 const armor=camp('combat-space').read().x.profiles.profiles.armor;
 for(const trait of [{proneImmune:true},{conSave:30},{immune:['force']}]){
  const s=structuredClone(initial),d=camp('dm-house-board43').bind({...armor,...trait});
  const list=[];d.options(s,(_,c)=>{if(c.mode===id)list.push(c)});
  if(trait.immune){assert.equal(list.length,0);continue}
  d.advance(s,list[0],[]);
  assert(!s.fight.board.units.guardian.prone);
  assert.equal(s.fight.board.units.guardian.hp===33,!!trait.conSave);
 }
 console.log('PASS landing · both heroes, L1 starting talent, CON and force, prone armor stands on its turn, cold restore, saves and immunities');
}
builds();cases(mine());landing();
