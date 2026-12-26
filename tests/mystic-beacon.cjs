'use strict';
// UA Mystic 3, p.27. Test both saved character seats, a Human in an
// unlit surveyed room and the actual Mine and armor command adapters.
const path=require('node:path'),assert=require('node:assert/strict');
const load=f=>require(path.resolve(f+'.cjs')),camp=f=>load('campaign/'+f);
const C=camp('game-runtime').Characters,K=C.house43.creator;
const E=camp('dm-house-events43'),S=camp('dm-house-subjects43');
const snapshot=v=>JSON.parse(JSON.stringify(v));
const first=(name,origin,initial)=>K.adjust({...K.defaults('mystic'),name,origin,picks:{'mystic-talents':[initial]}});
const pair=(origin='Human',id='beacon')=>K.party(first('Wren',origin,id),first('Tess',origin,id));
const which=v=>v.target?.id==='beacon'||v.target?.mode==='beacon';
const color=name=>v=>which(v)&&v.target.color===name;
const dismiss=v=>which(v)&&v.target.dismiss===true;
const colors=['white','red','orange','yellow','green','blue','violet'];
const source=camp('character-build/mystic/ua-powers/index').preview({id:'beacon',level:1,intelligence:16});
assert.deepEqual(source.effect,{bright:20,dimBeyond:20,color:'choice',dismiss:'bonus'});
assert.equal(source.timing,'bonus');assert.equal(source.duration,3600);assert.equal(source.cost,0);
function projection(dm,state){
 const {play,revision,partyBuild:draft,actor}=state.play;
 const engine=camp('offline/sync/engine').bind(dm,camp('offline/pack/read').generation);
 const snapshot={play,adapter:dm.revision,draft,head:dm.head(state),state,effects:dm.verifiedEffects(state)};
 const cp=engine.wrap(play,{revision,snapshot},{v:1,revision:0,values:{}});
 const {view,stamp,state:loaded}=engine.inspect(cp),scene=dm.scene(loaded);
 const map=camp('house-board-data').map(),grid=camp('game-runtime').Square.map(map).get(map.encounter.floor);
 const out=camp('session-desktop40').combatProjection(loaded.play,scene,{...view,stamp,revision,encounter:true},view.head,cp.prefs,grid);
 const options=scene.actions.filter(which);assert(options.length>=colors.length);
 for(const row of options)assert.deepEqual(out.targets.filter(v=>v.id===row.id),[{id:row.id,unit:actor}]);
}
function house(origin='Human'){
 const dm=camp('dm-house43').open(),rooms=camp('dm-house-sources43').sources().rules.rooms;
 let state=dm.start({partyBuild:pair(origin),play:'c'.repeat(32),seed:1});
 const choices=()=>dm.scene(state).actions;
 function pick(fn){
  const a=choices().find(fn);assert(a,'missing '+String(fn));
  state=dm.choose(state,{head:dm.head(state),id:a.id});
 }
 const act=fn=>{pick(fn);if(state.play.pending)pick(a=>a.verb==='confirm')};
 const go=name=>act(a=>a.verb==='go'&&rooms[a.destination].name===name);
 const cold=()=>{
  const reader=camp('dm-house43').open(),next=reader.restore(snapshot(state),dm.head(state));
  assert.deepEqual(next,state);reader.verifiedEffects(next);
 };
 act(a=>a.verb==='follow');
 return {dm,choices,pick,act,go,cold,get state(){return state},get s(){return state.play}};
}
function bounds(base){
 const {x,geo}=camp('combat-space').read();
 const probe=structuredClone(base),m=probe.members.hero,v=probe.members.ally;
 m.place=v.place='test';m.position=[0,0,0];v.position=[0,0,4];
 const g={status:'measured',barriers:[],floor:'floor',cells:Array.from({length:9},(_,i)=>({
  at:[0,0,i],solid:false,neighbors:[[0,0,i-1],[0,0,i+1]]}))};
 const target=S.bind(x,{...geo,places:{test:g},floors:{floor:{fit:{feet:5}}}});
 const level=()=>target.beacon(probe,'hero','ally');
 const valid=m.beacon.until;
 for(const until of [null,undefined,probe.clock,probe.clock+3601]){m.beacon.until=until;assert(!level())}
 m.beacon.until=valid;
 assert.deepEqual(level(),{level:'bright',color:'blue'});
 for(const n of [5,8]){v.position=[0,0,n];assert.deepEqual(level(),{level:'dim',color:'blue'})}
 g.cells.push({at:[0,0,9],solid:false,neighbors:[[0,0,8]]});assert(!level());g.cells.pop();
 const lost=g.cells[3].neighbors.pop();assert(!level());g.cells[3].neighbors.push(lost);
 g.barriers.push({});assert(!level());g.barriers.pop();
 g.cells[1].solid=true;assert(!level());g.cells[1].solid=false;
 v.position=[1,0,1];assert(!level());
 v.position=m.position;v.place='other';assert(!level());
 v.place=m.place;m.fallen=true;assert(!level());delete m.fallen;
 m.visited=['test'];assert.equal(target.sensory(probe,'hero',m.position,true),false);
 g.cells.length=3;assert.equal(target.sensory(probe,'hero',m.position,true),true);
 console.log('PASS survey · 20/25/40/45 ft, missing reverse edge, barrier, solid, floor, room, pit and prior 10 ft spell');
}
function exploration(){
 const h=house();h.go('Portico');const start=h.s,k=start.actor,m=start.members[k];
 assert.equal(k,'hero');assert(!E.canSee(start,k));assert(!E.canSee(start,'ally'));
 const exits=()=>h.choices().filter(a=>a.verb==='go').length;
 const count=exits();
 const options=h.choices().filter(which);assert.deepEqual(options.map(a=>a.target.color),colors);
 assert(options.every(a=>a.label.includes('20 ft bright + 20 ft dim')&&a.label.includes('0 psi · Bonus action')));
 const old=h.state;
 h.pick(color('blue'));h.cold();assert(!h.s.members[k].beacon);
 h.pick(a=>a.verb==='cancel');
 assert.deepEqual([h.s.members,h.s.clock,h.s.sheets,h.s.dice],[start.members,start.clock,start.sheets,start.dice]);
 h.act(color('blue'));h.cold();
 const active=h.s,lit=active.members.hero.beacon;
 assert.deepEqual(lit,{color:'blue',bright:20,dimBeyond:20,until:start.clock+source.duration});
 assert.equal(active.clock,start.clock+6);assert.equal(active.sheets.hero.resources.psi,4);
 assert.deepEqual(active.members.hero.equipment,m.equipment);assert.equal(active.members.hero.light,m.light);
 assert(E.canSee(active,k)&&E.canSee(active,'ally'));assert(exits()>count);
 assert.equal(h.dm.unlit(h.state),false);assert(h.dm.unlit(old));
 const bad=snapshot(h.state);bad.play.members.hero.beacon.until++;assert.throws(()=>h.dm.restore(bad,h.dm.head(h.state)));
 const far=structuredClone(active);
 far.members.ally.place='other';assert(!E.canSee(far,'ally'));
 const smoke=structuredClone(active);smoke.world.smoke=[m.place];assert(!E.canSee(smoke,k));
 const blind=structuredClone(active);blind.members[k].conditions={blinded:{until:active.clock+1}};
 assert(!E.canSee(blind,k)&&E.canSee(blind,'ally'));
 assert(!E.canSee({...active,clock:lit.until},k));assert(E.canSee({...active,clock:lit.until-1},k));
 bounds(active);
 const timed=structuredClone(active),rows=[];
 timed.members[k].light={kind:'torch',until:lit.until+10};
 E.tick(timed,lit.until-timed.clock-1,rows);assert(timed.members[k].beacon);
 E.tick(timed,1,rows);assert(!timed.members[k].beacon&&E.canSee(timed,k));
 assert.equal(rows.filter(x=>x.cause==='mystic.beacon-expired'&&x.data.at===lit.until).length,1);
 E.tick(timed,10,rows);assert(!E.canSee(timed,k));assert(!timed.members[k].light);
 h.pick(dismiss);h.cold();h.pick(a=>a.verb==='cancel');assert.deepEqual(h.s.members.hero.beacon,lit);
 h.act(dismiss);assert(h.dm.unlit(h.state));assert(!h.choices().some(dismiss));h.cold();
 h.act(color('red'));const previous=h.s.members.hero.beacon;
 h.act(color('green'));assert.equal(h.s.members.hero.beacon.until,previous.until+6);
 assert.equal(h.s.members.hero.beacon.color,'green');h.act(a=>a.verb==='switch');
 assert(!h.choices().some(dismiss));h.act(color('yellow'));h.act(dismiss);
 assert.equal(h.s.members.hero.beacon.color,'green');assert(E.canSee(h.s,'ally'));
 h.act(a=>a.op==='rest'&&a.target.kind==='short'&&a.target.id==='begin');
 assert(!h.s.members.hero.beacon);assert(h.s.clock>previous.until);assert(h.dm.unlit(h.state));h.cold();
 console.log('PASS dark room · both Human roles, save, cancellation, newly visible route, color, dismissal, smoke, blindness, torch, exact expiry and short rest');
}
function field(){
 const f=load('tools/architecture_audit/code/journey54').fixture({partyBuild:pair('Elf','light-step'),seed:2});
 f.train((_a,step)=>{if(step.level===3)step.picks['mystic-talents']=['beacon']});
 f.reach('mine-den-patrol-charge');
 const base=f.state.play,B=camp('dm-house-battle43'),p=camp('shared-world/index').catalog().profiles[base.fight.id];
 const cmd=f.offers().find(color('white')).target;
 const run=(s,c)=>B.advance(s,s.fight,p,c,[],()=>{});
 for(const extra of [{color:'#111111'},{color:'toString'},{dismiss:true},{key:'ally'},{cost:1},{recover:true}]){
  const s=structuredClone(base);assert.throws(()=>run(s,{...cmd,...extra}));assert.deepEqual(s,base);
 }
 for(const edit of [s=>s.fight.bonus=true,s=>s.fight.effects.hero.frozen=true,s=>s.fight.index=s.fight.order.indexOf('ally'),
   s=>s.sheets.hero=K.actor(K.defaults('mystic'),'hero')]){
  const s=structuredClone(base);edit(s);const before=structuredClone(s);
  assert.throws(()=>run(s,cmd));assert.deepEqual(s,before);
 }
 const empty=structuredClone(base);empty.sheets.hero.resources.psi=0;
 empty.fight.effects.hero.energyDrain={tier:1,until:9};run(empty,cmd);
 assert.equal(empty.sheets.hero.resources.psi,0);assert.equal(empty.fight.effects.hero.energyDrain.until,9);
 assert.throws(()=>run(empty,cmd));
 for(const [actor,tint] of [['hero','orange'],['ally','violet']]){
  const s=f.state.play;
  assert.equal(s.actor,actor);
  projection(f.dm,f.state);
  assert.deepEqual(f.offers().filter(which).map(v=>v.target.color),colors);
  f.act(f.offers().find(color(tint)));const now=f.state.play;
  assert(now.fight.bonus&&!now.fight.used);assert.equal(now.members[actor].beacon.color,tint);
  assert.equal(now.members[actor].beacon.until,s.clock+3600);
  assert(!f.offers().some(a=>which(a)||a.target?.mode==='light-step'));
  assert.equal(now.sheets[actor].resources.psi,27);assert.equal(now.dice,s.dice);
  if(actor==='hero')f.act(f.offers().find(v=>v.target?.action==='end'));
 }
 f.resume();
 console.log('PASS Mine · both earned roles, bonus, zero psi, preserved concentration, stale and malformed choice refusal, restore');
}
function board(){
 const h=house('Elf');
 for(const room of ['Portico','Foyer','Main hall','Upper hall','Third-floor landing'])h.go(room);
 const initial=h.s;assert.equal(initial.actor,'hero');
 projection(h.dm,h.state);
 const list=h.choices().filter(which);assert.deepEqual(list.map(v=>v.target.color),colors);
 const armor=camp('combat-space').read().x.profiles.profiles.armor,B=camp('dm-house-board43').bind(armor);
 const test=structuredClone(initial),bad={...list[0].target,color:'unknown'};
 assert.throws(()=>B.advance(test,bad,[]));assert.deepEqual(test,initial);
 h.pick(color('red'));h.cold();h.pick(a=>a.verb==='cancel');assert(!h.s.members.hero.beacon);
 h.act(color('red'));
 const hero=h.s.fight.board.units.hero;
 assert.equal(hero.resources.psi,4);assert(hero.action&&!hero.bonus);
 assert.equal(h.s.members.hero.beacon.color,'red');h.cold();
 h.act(a=>a.label==='End Turn');assert.equal(h.s.actor,'ally');assert(!h.choices().some(dismiss));
 h.act(color('blue'));assert.equal(h.s.members.ally.beacon.color,'blue');h.cold();
 const turn=structuredClone(h.s),rows=[];
 turn.members.hero.beacon.until=turn.clock+6;
 const end=h.choices().find(a=>a.label==='End Turn').target;
 B.advance(turn,end,rows);
 assert.equal(turn.clock,h.s.clock+6);assert(!turn.members.hero.beacon);
 assert.equal(rows.filter(r=>r.cause==='mystic.beacon-expired').length,1);
 assert.equal(turn.members.ally.beacon.color,'blue');
 h.act(a=>a.label==='End Turn');assert.equal(h.s.actor,'hero');
 assert(h.choices().some(dismiss));projection(h.dm,h.state);h.act(dismiss);assert(!h.s.members.hero.beacon);
 assert.equal(h.s.members.ally.beacon.color,'blue');h.cold();
 console.log('PASS armor · bonus confirmation and refusal, both colors, one-round expiry, dismissal and restore');
}
exploration();field();board();
