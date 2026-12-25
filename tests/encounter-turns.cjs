'use strict';
// Local, disposable 5e actors only. Derive the fixture from the same survey
// as play. Do not copy room identities, coordinates or private save data.
const A=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const B=require('../campaign/dm-house-battle43.cjs'),E=require('../campaign/dm-house-events43.cjs');
const prior=fn=>require('../campaign/dm-house-crossings43.cjs').withSurvey(2,fn);
const T=require('../campaign/encounter-turns.cjs'),P=require('../campaign/encounter-placement.cjs');
const {x,world}=require('../campaign/combat-space.cjs').read();
const traits=require('../campaign/dm-house-sources43.cjs').perception(x.profiles);
const profile=id=>({...x.profiles.profiles[id],...traits[id],wisSave:0});
const inventory=P.inventory();
function start(id,cls='fighter',links=true){
  const row=inventory.find(r=>r.id===id&&!r.reason),{slot,place}=row;
  const s=E.start(x,{play:'e'.repeat(32),seed:17,partyBuild:K.party(K.defaults(cls),{...K.defaults('fighter'),name:'Pip'})});
  s.actor='hero';
  const m=s.members.hero,p=profile(id);
  Object.assign(m,{place,position:row.fixed?row.anchors[0]:row.doors[0]||row.cells[0],light:{kind:'test',until:600},seen:[place],visited:[place]});
  if(links)for(const token of world.at(place)){
    const edge=world.side(token);
    m.known.push(token,edge.reverse);m.seen.push(edge.destination);
  }
  const f=s.fight={id,slot,place,party:['hero'],hp:Array(p.count).fill(p.hp),returnable:true};
  A.ok(P.begin(s,f,p));
  B.create(s,f,p);
  f.index=f.order.indexOf('hero');
  return {s,f,p,m,g:P.grid(f)};
}
function options({s,p}){
  const choices=[];
  B.options(s,p,(op,c,label)=>choices.push({...c,label}));
  return choices;
}
function go({s,f,p},action,key,rows=[]){
  const result=B.advance(s,f,p,{action,key},rows);
  return {result,rows};
}
const moves=v=>options(v).filter(c=>c.action==='move');
const exit=v=>moves(v).find(c=>v.g.place(P.pos(c.key))!==v.f.place&&T.path(v.s,'hero',c.key).length===1);
// 2.1–2.2. The action picker and writer agree even when several enemies
// share an initiative roll. An unseen target cannot be forged.
for(const id of ['pack','parents']){
  const v=start(id),{s,f,m,g,p}=v;
  const strikes=options(v).filter(c=>c.action==='strike').map(c=>c.key);
  const legal=f.hp.flatMap((hp,i)=>T.feet(s,'hero',i)===5?[i]:[]);
  A.ok(legal.length&&legal.length<f.hp.length);
  A.deepEqual(strikes,legal);
  A(f.hp.every((_,i)=>T.visible(s,'hero',i)));
  const hidden=prior(()=>f.hp.findIndex((_,i)=>!T.visible(s,'hero',i)));
  A.ok(hidden>=0);
  const unrevealed=f.origins[hidden].slice();
  A.equal(prior(()=>T.enemy(s,f,p,hidden,[])),undefined);
  A.deepEqual(f.origins[hidden],unrevealed);
  A.equal(f.turns.last[hidden],undefined);
  const old=structuredClone(s);
  A.throws(()=>go(v,'strike',f.hp.findIndex((_,i)=>!legal.includes(i))));
  A.throws(()=>go(v,'move',f.origins[legal[0]]));
  A.deepEqual(s,old);
  const opening=exit(v),first=m.position;
  A.ok(opening);
  const budget=T.remaining(s,'hero'),from=P.pos(first),to=P.pos(opening.key);
  const token=g.token(from,to),reverse=world.side(token).reverse;
  go(v,'disengage','hero');
  go(v,'move',opening.key);
  A.equal(m.place,g.place(to));A.deepEqual(m.position,opening.key);
  A.equal(m.steps,1);A.equal(m.last,reverse);A.ok(m.visited.includes(m.place));
  A.equal(T.remaining(s,'hero'),budget-g.length(from,to));
  A.deepEqual(T.path(s,'hero',first),[first]);
  go(v,'move',first);
  A.equal(m.last,token);A.equal(s.crossings,2);
  A.equal(T.remaining(s,'hero'),budget-g.length(from,to)-g.length(to,from));
  // Let the same opponents act and move without risking a real save.
  p.attack=-30;p.damage=[1,4,0];p.special=null;
  go(v,'end','hero');
  A.equal(f.round,2);A.equal(T.remaining(s,'hero'),budget);
  A.ok(!f.turns.disengaged);
  go(v,'dash','hero');A.equal(T.remaining(s,'hero'),budget*2);
}
// Shared contact is in reach, without authorizing a new exit. In the
// dark, legacy visibility differs while both allow an adjacent strike.
for(const id of ['swarm','copy']){
  const v=start(id,'fighter',false),{s,f,p,m}=v;
  A.deepEqual(f.origins[0],m.position);
  A.equal(T.feet(s,'hero',0),5);
  A.equal(T.enemy(s,f,p,0,[]),'hero');
  m.light=null;
  A.equal(prior(()=>T.visible(s,'hero',0)),false);
  A.equal(T.visible(s,'hero',0),true);
  A.ok(options(v).some(c=>c.action==='strike'));
  const light=options(v).find(c=>c.action==='light');
  A.ok(light);
  go(v,light.action,light.key);
  A.ok(T.visible(s,'hero',0)&&f.used);
}
// 2.3. One enemy approaches on a real measured footprint. It cannot strike
// from behind a corner or pursue an invisible party without a sighting.
{
  const v=start('mound'),{s,f,p,g}=v;
  const origin=f.origins[0].slice();
  A.ok(T.visible(s,'hero',0));A.equal(T.visibleCells(s,'hero',0).length,4);
  A.equal(options(v).some(c=>c.action==='strike'),false);
  s.buffs=[{target:'hero',spell:'invisibility',left:12}];
  const noSense={...p,vision:'darkvision'};
  A.equal(T.enemy(s,f,noSense,0,[]),undefined);A.deepEqual(f.origins[0],origin);
  delete s.buffs;
  const rows=[];
  T.enemy(s,f,p,0,rows);
  A.notDeepEqual(f.origins[0],origin);
  A.ok(g.fits(P.pos(f.origins[0]),2,[P.pos(s.members.hero.position)]));
  A.deepEqual(f.turns.last[0],s.members.hero.position);
}
// 2.4. Interrupt the next edge, restore while a defensive choice is open,
// and require the exact same die stream, reaction cost, event rows and step.
{
  const v=start('parents','wizard'),{s,f,p,m}=v;
  const dest=exit(v).key;
  p.attack=40;p.damage=[1,4,0];p.special=null;
  if(!s.sheets.hero.prepared.includes('shield'))s.sheets.hero.prepared.push('shield');
  const before=s.dice,origin=m.position;
  go(v,'move',dest);
  A.ok(f.reaction&&f.turns.intercept);
  A.equal(f.turns.spent,0);A.deepEqual(m.position,origin);A.equal(s.dice,before+1);
  A.ok(options(v).some(c=>c.action==='shield'));
  const cloned=JSON.parse(JSON.stringify(s));
  const result=go(v,'decline','hero');
  const replay=go({s:cloned,f:cloned.fight,p},'decline','hero');
  A.deepEqual(result,replay);A.deepEqual(cloned,s);
  A.deepEqual(m.position,dest);A.ok(!f.reaction&&!f.turns.intercept);
  A.equal(f.turns.spent,5);A.equal(s.dice,before+2);
  A.equal(result.rows.filter(row=>row.cause.startsWith('battle.move.')).length,1);
}
console.log('Encounter turns · two rosters, targeting, movement, footprint, sight and reaction replay passed');
// Damage before Rage counts in the same turn, even with no expedition.
// When no engagement occurs an idle turn cannot extend the effect.
for(const active of [false,true]){
 const v=start('pack','barbarian'),{s,f}=v,cmd={};
 A(!s.journey);
 const tracking=require('../campaign/field-casting.cjs');
 tracking.track(s,cmd);
 if(active){
  const old=structuredClone(s);
  tracking.track(old,null);
  B.hurt(old,'hero',1,'slashing',[]);
  A(!old.fight.effects.hero.engaged);
  B.hurt(s,'hero',1,'slashing',[]);
  A.equal(cmd.stance,1);A(f.effects.hero.engaged);
 }
 const startUses=s.sheets.hero.resources.rage;
 A(options(v).some(x=>x.action==='rage'));
 go(v,'rage','hero');
 A.equal(s.sheets.hero.resources.rage,startUses-1);
 A(f.effects.hero.rageUntil);
 go(v,'end','hero');
 A.equal(!!f.effects.hero.rageUntil,active);
}
console.log('House engagement, prior reader and Rage expiry passed');
