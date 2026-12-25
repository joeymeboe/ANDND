'use strict';
// N33. Public flat variant of the square fixture and disposable preferences.
// Never use the low-level price lookup to decide whether an edge is legal.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const T=require('./class-board54.cjs');
const {Square:S,createTactics,Characters:C}=require('../campaign/game-runtime.cjs');
const preferences=require('../campaign/session-rule-preferences.cjs');
const base=require('../campaign/square.json'),copy=structuredClone;
const src=n=>fs.readFileSync(path.join(__dirname,'../game',n+'.js'),'utf8');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-diagonals-'));
const cell=(q,r)=>({q,r}),aim=(q,r)=>({action:'move',cell:cell(q,r)});
function map(blocks=[],rise=0){
  const d=copy(base),f=d.floors[0];
  f.rows=Array(6).fill('......');d.start={hero:[0,5],ally:[1,5]};d.encounter.at=[5,0];
  for(const [x,y,t='#'] of blocks)f.rows[y]=f.rows[y].slice(0,x)+t+f.rows[y].slice(x+1);
  if(rise){f.heights=Array.from({length:6},()=>Array(6).fill(0));f.heights[1][1]=rise}
  return d;
}
const floor=d=>S.map(d).get(d.entry);
const edge=(g,b,p)=>g.neighbors(b.units.hero).some(n=>n.q===p.q&&n.r===p.r)?g.stepCost(b,'hero',p):Infinity;
function edges(){
  const g=floor(map()),hero={id:'hero',q:0,r:0,hp:10,cls:'fighter'},b={units:{hero}};
  const costs=[1,2,3].map(i=>g.route(b,'hero',cell(i,i)).cost);
  assert.deepEqual(costs,[5,10,15]);assert.equal(edge(g,b,cell(1,0)),5);
  const target=cell(1,1);
  for(const wall of [[2,1],[3,0]]){
    const start={units:{hero:{...hero,q:2}}},end=cell(3,1);
    const blocked=floor(map([wall]));
    assert.equal(edge(blocked,start,end),Infinity);
    assert.equal(blocked.route(start,'hero',end).cost,10);
  }
  const rough=floor(map([[1,1,'~']]));
  assert.equal(edge(rough,b,target),10);hero.prone=true;
  assert.equal(edge(g,b,target),10);assert.equal(edge(rough,b,target),15);delete hero.prone;
  b.units.ally={...target,id:'ally',hp:1,cls:'wizard'};
  assert.equal(edge(rough,b,target),10);assert.equal(g.route(b,'hero',target),null);delete b.units.ally;
  assert.equal(edge(floor(map([],5)),b,target),5);
  const climb=floor(map([],10));assert.equal(edge(climb,b,target),Infinity);
  hero.fly=true;assert.equal(edge(climb,b,target),10);delete hero.fly;
  const wolf={id:'guardian',q:4,r:4,cls:'wolf',hp:10,move:15};
  b.units.guardian=wolf;
  const ai=g.ai(b,wolf.id);assert.equal(ai.target,'hero');assert.equal(ai.path.length,3);
  assert.equal(g.route(b,wolf.id,ai.path.at(-1)).cost,15);
  const hex=vm.runInNewContext(src('tactics-map')+';TacticsMap');
  assert.equal(hex.distance(hero,target),10);assert.equal(hex.distance(hero,cell(1,-1)),5);
  assert.equal(g.distance(hero,target),5);
  if(process.argv.includes('--public'))return {costs,cardinalEdges:'private survey excluded'};
  const geo=require('../campaign/room-geometry43.cjs'),rooms=geo.load(geo.full);
  let checked=0;
  for(const room of Object.values(rooms.places))for(const p of room.cells)for(const n of p.neighbors||[]){
    assert.equal(Math.abs(n[1]-p.at[1])+Math.abs(n[2]-p.at[2]),1);checked++;
  }
  assert(checked>0);
  return {costs,cardinalEdges:checked};
}
function start(d){
  const k=C.creator2,party=k.party(k.defaults('wizard'),k.defaults('fighter'));
  let s;
  for(let seed=1;seed<60;seed++){
   s=T.engage(d,T.actors(d,seed,'wizard',party));
   if(!s.battle.pending&&s.battle.active==='hero')break;
  }
  if(s.battle.pending?.kind==='tie')s=command(d,s,{kind:'tie',target:'hero'});
  assert.equal(s.battle.active,'hero');return s;
}
const command=(d,s,intent)=>T.roll(d,s,{actorId:'hero',revision:s.revision,intent});
function movement(){
  const d=map(),s=start(d),t=createTactics(S.map(d).adapter(s));
  const x=aim(3,3),preview=t.preview(s.battle,x);
  assert.equal(preview.cost,15);assert.match(preview.text,/15 ft/);
  assert.equal(preview.path.filter((p,i,a)=>{const prev=i?a[i-1]:s.positions.hero;return prev.q!==p.q&&prev.r!==p.r}).length,2);
  for(const move of [14,15]){
    const b=copy(s.battle);b.units.hero.move=move;
    const previous=copy(b),p=t.preview(b,x),intent={kind:'act',aim:x};
    if(move===14){assert(p.reason);assert.throws(()=>t.step(b,'hero',intent))}
    else {assert(!p.reason);assert.equal(t.step(b,'hero',intent).units.hero.move,0)}
    assert.deepEqual(b,previous);
  }
  const queued=command(d,s,{kind:'aim',aim:x});
  const blocked=map([[0,4]]),prior=start(blocked),blockedAim=aim(1,4);
  const route=command(blocked,prior,{kind:'aim',aim:{...blockedAim,path:[blockedAim.cell]}});
  assert.equal(route.battle.aim.path.length,2);
  const forged=copy(route);forged.battle.aim.path=[blockedAim.cell];
  assert.throws(()=>T.verify(copy(blocked),forged));
  const arrived=command(blocked,route,{kind:'confirm'});
  assert.equal(prior.battle.units.hero.move-arrived.battle.units.hero.move,15); // via occupied ally
  assert(!floor(blocked).neighbors(prior.battle.units.hero).some(p=>p.q===1&&p.r===4));
  const direct=command(d,s,{kind:'act',aim:x});
  assert.equal(s.battle.units.hero.move-direct.battle.units.hero.move,preview.cost);
  const restored=()=>{
    const cold=copy(queued);T.verify(copy(d),cold);
    const done=command(copy(d),cold,{kind:'confirm'});T.verify(copy(d),copy(done));
    assert.deepEqual(done.battle.units.hero,direct.battle.units.hero);
    assert.equal(done.battle.units.hero.move,direct.battle.units.hero.move);
    return done;
  };
  const before=restored();return ()=>assert.deepEqual(restored(),before);
}
function menu(){
  let raw=src('optional-rules'),editor=src('optional-rules-ui');
  // Test the actual shipped settings without injecting a historical patch.
  let page,selected,applied;
  const control={setAttribute:(k,v)=>{selected=v},querySelector:()=>({})};
  const {api,parse}=vm.runInNewContext(raw+';'+editor+';({api:OptionalRulesUI,parse:JSON.parse})',{document:{getElementById:id=>
    id==='session-rules-value-fiveFootDiagonals'?control:id==='session-rules-value-carry'?{}:null}});
  const rules=api({show:(_,h)=>{page=h},page:(_,h)=>h,esc:String});
  return (value,effects)=>{
    rules.open({value:parse(JSON.stringify(value)),effects,onApply:r=>{applied=JSON.parse(JSON.stringify(r))},onBack(){}});
    assert.match(page,/Standard on square battle maps either way/);
    assert.equal(selected,String(!!value.values.fiveFootDiagonals));
    rules.act('rules-value-fiveFootDiagonals');rules.act('rules-apply');return applied;
  };
}
let prefs;
try{
  const coverage=edges(),unchanged=movement(),edit=menu();
  const a='1'.repeat(32),b='2'.repeat(32),off={v:1,values:{}};
  prefs=preferences.open(dir);prefs.prepare(a,off);prefs.prepare(b,off);
  const on=edit(off,true);assert.equal(on.values.fiveFootDiagonals,true);
  prefs.change(a,0,'3'.repeat(32),on);prefs.close();prefs=preferences.open(dir);
  const one=prefs.ensure(a,off);
  assert.deepEqual(one.values,on.values);assert.deepEqual(prefs.ensure(b,off).values,off.values);unchanged();
  assert.throws(()=>prefs.change(a,0,'4'.repeat(32),off));
  const disabled=edit({v:1,values:one.values},false);
  assert.deepEqual(prefs.change(a,1,'5'.repeat(32),disabled).values,off.values);
  console.log('PASS',JSON.stringify(coverage),'mixed 15, 14 refused, exact debit, blocked detour, two preference revisions, cold replay');
}finally{prefs?.close();fs.rmSync(dir,{recursive:true,force:true})}
