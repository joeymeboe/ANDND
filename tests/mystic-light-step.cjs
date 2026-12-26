'use strict';
// UA Mystic (2017), p.27 and the registered ua-powers/talents.cjs entry.
// Exercise the actual earned and starting paths without loading a player save.
const assert=require('node:assert/strict'),path=require('node:path');
const load=file=>require(path.resolve(file+'.cjs')),camp=file=>load('campaign/'+file);
const C=camp('game-runtime').Characters,K=C.house43.creator;
const B=camp('dm-house-battle43'),T=camp('encounter-turns'),E=camp('dm-house-events43');
const id='light-step',talent='mystic-talents',light=a=>a.target?.mode===id;
const make=(name,first)=>K.adjust({...K.defaults('mystic'),name,origin:'Elf',picks:{[talent]:[first]}});
const party=(first=id,second=id)=>K.party(make('Wren',first),make('Tess',second));
const plain=x=>JSON.parse(JSON.stringify(x));
const choose=(dm,state,a)=>dm.choose(state,{head:dm.head(state),id:a.id});
const act=(f,action)=>f.act(f.offers().find(a=>a.target?.action===action));
function project(dm,state,move,ready){
 const {play,revision,partyBuild:draft,actor}=state.play;
 const engine=camp('offline/sync/engine').bind(dm,camp('offline/pack/read').generation);
 const snapshot={play,adapter:dm.revision,draft,head:dm.head(state),state,effects:dm.verifiedEffects(state)};
 const cp=engine.wrap(play,{revision,snapshot},{v:1,revision:0,values:{}});
 const {view,stamp,state:loaded}=engine.inspect(plain(cp));
 const scene=dm.scene(loaded),map=camp('house-board-data').map();
 const grid=camp('game-runtime').Square.map(map).get(map.encounter.floor);
 const out=camp('session-desktop40').combatProjection(loaded.play,scene,{...view,stamp,revision,encounter:true},view.head,cp.prefs,grid);
 assert.equal(out.units.find(u=>u.id===actor).move,move);
 const powers=scene.actions.filter(light);
 assert.equal(powers.length,+ready);
 if(ready)assert.deepEqual(out.targets.filter(v=>v.id===powers[0].id),[{id:powers[0].id,unit:actor}]);
}
function mine(){
 const f=load('tools/architecture_audit/code/journey54').fixture({partyBuild:party('energy-beam','mind-thrust'),seed:2});
 f.train((_a,step)=>{if(step.level===3)step.picks[talent]=[id]});
 f.reach('mine-den-patrol-charge');
 const {dm}=f,base=f.state.play,actor=base.actor,cmd=f.offers().find(light);
 assert.equal(actor,'hero');
 assert.match(cmd.label,/Light Step .*\+10 ft walking speed this turn .*0 psi .*Bonus action/);
 assert.equal(cmd.target.key,actor);
 const pending=choose(dm,f.state,cmd),restored=dm.restore(plain(pending),dm.head(pending));
 const cancel=choose(dm,restored,dm.scene(restored).actions.find(a=>a.op==='cancel'));
 assert.deepEqual([cancel.play.sheets,cancel.play.fight,cancel.play.dice],[base.sheets,base.fight,base.dice]);
 const speed=T.speed(base,actor);
 project(dm,f.state,speed,true);
 const destinations=new Set(f.offers().filter(a=>a.target?.action==='move').map(a=>String(a.target.key)));
 f.act(cmd);
 const boosted=f.state.play;
 project(dm,f.state,speed+10,false);
 assert.equal(T.remaining(boosted,actor),speed+10);assert(!boosted.fight.used&&boosted.fight.bonus);
 assert.equal(T.speed(boosted,'ally'),T.speed(base,'ally'));
 assert.equal(boosted.dice,base.dice);assert.deepEqual(boosted.sheets,base.sheets);
 assert(!f.offers().some(light));assert.throws(()=>choose(dm,f.state,cmd));
 const further=f.offers().find(a=>a.target?.action==='move'&&!destinations.has(String(a.target.key)));
 assert(further,'new legal destination in the gained walking range');
 const cold=camp('dm-house43').open();
 assert.deepEqual(cold.restore(plain(f.state),dm.head(f.state)),f.state);
 const stale=plain(f.state);stale.play.fight.turns.lightStep=30;
 assert.throws(()=>cold.restore(stale,dm.head(f.state)));
 const moved=choose(dm,f.state,further);
 const arrived=moved.play.pending?choose(dm,moved,dm.scene(moved).actions.find(a=>a.op==='confirm')):moved;
 assert.deepEqual(arrived.play.members[actor].position,further.target.key);
 assert(arrived.play.fight.turns.spent>speed);
 act(f,'dash');assert.equal(T.remaining(f.state.play,actor),2*(speed+10));
 act(f,'end');
 assert.equal(f.state.play.actor,'ally');assert(!f.state.play.fight.turns.lightStep);
 const other=T.speed(f.state.play,'ally');
 act(f,'dash');f.act(f.offers().find(light));
 assert.equal(T.remaining(f.state.play,'ally'),2*(other+10));
 assert.equal(f.state.play.sheets.ally.resources.psi,27);
 f.resume();dm.verifiedEffects(f.state);
 console.log('PASS Mine · earned for both seats, real long move, Dash in both orders, action/bonus, cancel, stale, turn expiry and cold restore');
 return {base,cmd:cmd.target};
}
function field({base,cmd}){
 const p=camp('shared-world/index').catalog().profiles[base.fight.id];
 const offers=s=>{const list=[];B.options(s,p,(_,c)=>{if(c.mode===id)list.push(c)});return list};
 const advance=(s,c)=>{const rows=[];B.advance(s,s.fight,p,c,rows,()=>{});return rows};
 const refuse=(s,c)=>{const prior=structuredClone(s);assert.throws(()=>advance(s,c));assert.deepEqual(s,prior)};
 for(const edit of [
  s=>s.fight.bonus=true,s=>s.fight.effects.hero.frozen=1,s=>s.fight.effects.hero.grab=1,
  s=>s.fight.index=s.fight.order.indexOf('ally'),
  s=>s.members.hero.exhaustion=5,s=>s.sheets.hero=K.actor(K.defaults('mystic'),'hero')
 ]){
  const s=structuredClone(base);edit(s);assert.equal(offers(s).length,0);refuse(s,cmd);
 }
 for(const edit of [{cost:1},{recover:true},{key:'ally'},{bonus:100},{granted:1}])
  refuse(structuredClone(base),{...cmd,...edit});
 for(const [fatigue,borrowed,delta] of [[0,false,10],[2,false,5],[0,true,20],[2,true,10]]){
  const s=structuredClone(base),g=s.fight,k=s.actor;
  s.sheets[k].resources.psi=0;
  s.members[k].exhaustion=fatigue;
  if(borrowed)g.effects[k].borrowed=true;
  const before=T.speed(s,k);
  g.turns.spent=before;
  const rows=advance(s,cmd);
  assert.equal(T.remaining(s,k),delta);
  assert.equal(g.turns.spent,before);
  assert.equal(s.sheets[k].resources.psi,0);
  assert(!rows.some(r=>r.cause==='mystic.spend'));
  assert.deepEqual(rows.find(r=>r.cause==='mystic.light-step').data,{actor:k,speed:before+delta,remaining:delta});
  assert(!offers(s).length);refuse(s,cmd);
 }
 console.log('PASS room · zero psi, prior movement, fatigue, Borrowed Time, immobility, duplicate, out-of-turn and forged choices');
}
function landing(){
 const dm=camp('dm-house43').open(),x=camp('dm-house-sources43').sources();
 let state=dm.start({play:'c'.repeat(32),seed:1,partyBuild:party()});
 const pick=match=>{const c=dm.scene(state).actions.find(match);assert(c);state=choose(dm,state,c)};
 pick(c=>c.verb==='follow');
 for(const name of ['Portico','Foyer','Main hall','Upper hall','Third-floor landing']){
  pick(c=>c.verb==='go'&&x.rules.rooms[c.destination].name===name);pick(c=>c.verb==='confirm');
 }
 const original=state.play,speed=original.fight.board.units.hero.move;
 assert.equal(original.actor,'hero');
 project(dm,state,speed,true);
 pick(light);pick(c=>c.verb==='confirm');
 project(dm,state,speed+10,false);
 const u=state.play.fight.board.units.hero;
 assert(u.action&&!u.bonus);assert.equal(u.move,speed+10);assert.equal(u.resources.psi,4);
 const cold=camp('dm-house43').open();assert.deepEqual(cold.restore(plain(state),dm.head(state)),state);
 const handle=match=>{pick(match);if(state.play.pending)pick(c=>c.verb==='confirm')};
 handle(c=>c.target?.aim?.action==='dash');
 assert.equal(state.play.fight.board.units.hero.move,2*(speed+10));
 handle(c=>c.label==='End Turn');
 assert(!state.play.fight.board.units.hero.lightStep);assert.equal(state.play.actor,'ally');
 const ally=state.play.fight.board.units.ally.move;
 handle(c=>c.target?.aim?.action==='dash');handle(light);
 assert.equal(state.play.fight.board.units.ally.move,2*(ally+10));
 assert.deepEqual(cold.restore(plain(state),dm.head(state)),state);
 const board=camp('dm-house-board43').bind(camp('combat-space').read().x.profiles.profiles.armor);
 const participant=s=>s.fight.board.units.hero;
 const get=(s,action)=>{const list=[];board.options(s,(_,c,label)=>{
  if(c.mode===action||c.aim?.action===action)list.push({c,label})});return list[0]};
 const apply=(s,action)=>{const o=get(s,action);assert(o);board.advance(s,o.c,[]);return participant(s)};
 const down=()=>{const s=structuredClone(original);participant(s).prone=true;return s};
 const s=down();s.sheets.hero.resources.psi=participant(s).resources.psi=0;
 const stepped=apply(s,id);
 assert(stepped.prone);stepped.move=0;
 assert.match(get(s,'stand').label,/Light Step .*0 ft/);
 const risen=apply(s,'stand');assert(!risen.prone);assert.equal(risen.move,0);assert.equal(risen.resources.psi,0);
 risen.prone=true;assert(!get(s,'stand'));risen.move=speed+10;
 assert.match(get(s,'stand').label,/Half speed/);assert.equal(apply(s,'stand').move,Math.ceil((speed+10)/2));
 const prior=down();apply(prior,'stand');const late=apply(prior,id);late.prone=true;
 assert.match(get(prior,'stand').label,/Half speed/);
 const pinned=down();participant(pinned).psiRooted=true;assert(!get(pinned,id));assert(!get(pinned,'stand'));
 const rooted=down();apply(rooted,id).psiRooted=true;assert(!get(rooted,'stand'));
 console.log('PASS landing · both seats, level one, bonus action, Dash, stand once at 0 ft, subsequent stand at half speed, roots and restore');
}
function join(){
 // Same measured trigger as tests/unified-combat.cjs. Stage one legal
 // arrival marker. The normal movement, join and cost writers handle it.
 const space=camp('combat-space'),{geo,x,world,records}=space.read();
 const atlas=camp('continuous-space').index(geo),I=camp('dm-house-incidents43').bind(x,world);
 const place=(s,k,at)=>{
  const place=atlas.cell(at).place;
  Object.assign(s.members[k],{position:at,place,light:{kind:'test',until:600},seen:[place],visited:[place]});
 };
 const list=s=>{const out=[];I.options(s,(op,key,label)=>out.push({op,key,label}));return out};
 for(const first of ['dash',id]){
  const s=E.start(x,{play:'b'.repeat(32),seed:17,partyBuild:party()}),rows=[];
  s.spatial=2;
  const placeID=records.armor.places[0],cells=geo.places[placeID].cells;
  place(s,'hero',cells[0].at);place(s,'ally',cells[1].at);
  s.members.hero.last=atlas.edges(placeID)[0].token;
  I.trigger(s,'armor',rows);
  const k=s.actor,f=s.fight,b=f.board;
  assert(f.spatial.unified&&!b.pending);
  const speed=b.units[k].move;
  I.perform(s,list(s).find(v=>(v.key?.mode??v.key?.aim?.action)===first),rows);
  const mark=records.pack.trigger,near=atlas.cell(mark).neighbors[0],u=f.board.units[k];
  place(s,k,near);Object.assign(u,space.codec(geo).pos(near));
  const left=u.move;
  const walk=list(s).find(c=>c.key?.aim?.action==='move'&&String(space.world(f,c.key.aim.cell))===String(mark));
  assert(walk);I.perform(s,walk,rows);
  assert.deepEqual(f.groups?.map(v=>v.id),['armor','pack']);assert.equal(T.remaining(s,k),left-5);
  const offer=list(s).find(v=>first===id?v.key?.action==='dash':v.key?.mode===id);
  assert(offer);I.perform(s,offer,rows);
  assert.equal(T.remaining(s,k),2*(speed+10)-5);assert(f.used&&f.bonus);
 }
 console.log('PASS incident · earlier Dash or Light Step carried across the armor-to-field join with movement already spent');
}
field(mine());landing();join();
