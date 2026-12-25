'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const map=require('../campaign/square.json'),doc={...map,rest:true};
const files=['spell-data','spell-practice','dm-rules','player-content','characters','tactics-map','tactics','square-map','square','area'];
const code=new vm.Script(files.map(n=>fs.readFileSync(path.join(__dirname,'../game',n+'.js'),'utf8')).join('\n;\n')+
 '\n;({S:Square,C:Characters})');
const fresh=()=>code.runInNewContext({TextEncoder});
const {S,C}=fresh(),copy=x=>JSON.parse(JSON.stringify(x)),eq=(x,y)=>assert.deepEqual(copy(x),copy(y));
const step=(s,kind,extra={})=>S.step(doc,s,{kind,revision:s.revision,...extra});
const tactic=(s,intent)=>step(s,'tactic',{actorId:s.battle.pending?.actorId||s.battle.active,intent});
const act=(s,action,opts={})=>tactic(s,{kind:'act',aim:{action,...opts}});
const camp=(s,duration,at)=>step(s,'camp',{duration,at});
const enter=(seed=1832)=>step(S.create(doc,seed,'wizard'),'engage');
const skip=s=>{
 const b=s.battle,p=b.pending;
 if(p)return tactic(s,p.kind==='tie'?{kind:'tie',target:'hero'}:{kind:'react',accept:false});
 return b.active==='guardian'||!b.units[b.active].hp?tactic(s,{kind:'auto'}):act(s,'end');
};
// Opt-in only. No saves, random seeds or resource amounts are injected.
const {test}=require('node:test');
const time=(s,at,seconds)=>step(s,'time',{at,seconds});
const source=()=>S.create(doc,1832,'wizard');
function cold(s,mapDoc=doc){
 const reader=fresh().S;
 const loaded=reader.validate(copy(mapDoc),copy(s));
 eq(loaded,s);
 let replay=reader.create(mapDoc,s.startSeed,s.heroClass);
 for(const h of s.history)replay=reader.replayStep(mapDoc,replay,copy(h));
 eq(replay,s);return loaded;
}
function unavailable(s){
 const before=copy(s);
 assert.throws(()=>camp(s,'short',5));assert.throws(()=>camp(s,'long',5));
 assert.throws(()=>time(s,5,1));eq(s,before);
}
const focused=()=>act(act(enter(),'invisibility',{slot:3,targets:['hero','ally']}),'withdraw');

test('opt-in entry only, strict intervals, no optional purchases or stale revisions',()=>{
 const baseline=S.create(map,1832,'wizard'),s=source();
 eq(s,baseline);cold(baseline,map);
 for(const rest of [false,1,'true',{},null,undefined])assert.throws(()=>S.map({...map,rest}));
 for(const k of ['camp','time']){
   const cmd={kind:k,at:13,...(k==='camp'?{duration:'short'}:{seconds:15})};
   assert.throws(()=>S.step(map,baseline,{...cmd,revision:0}));
   assert.throws(()=>S.step(doc,s,cmd));assert.throws(()=>S.step(doc,s,{...cmd,revision:1}));
   for(const x of [{at:-1},{at:1.5},{at:'0'},{at:Number.MAX_SAFE_INTEGER},{dice:1},{slots:[1]},{recover:[1]}])
     assert.throws(()=>S.step(doc,s,{...cmd,revision:0,...x}));
 }
 for(const d of ['day',false,null,3600])assert.throws(()=>camp(s,d,0));
 for(const n of [0,-1,'1',1.1,31536001])assert.throws(()=>time(s,0,n));
 eq(time(s,0,31536000).actors,s.actors);eq(source(),s);
 unavailable(enter());unavailable(step(s,'wait'));
 const walk=step(s,'passage',{id:'enter'});assert(walk.walk);
 unavailable(walk);unavailable(step(walk,'finish'));
});
test('short rest refreshes eligible resources, long restores health, no rolls, one benefit per day',()=>{
 let b=enter(1);
 for(let n=0;n<20&&!(b.battle.active==='ally'&&!b.battle.pending&&b.actors.hero.hp<32);n++)b=skip(b);
 const injured=act(act(act(b,'dash'),'surge'),'withdraw');
 eq([injured.actors.hero.hp,injured.actors.ally.surge],[25,0]);
 const elapsed=time(injured,100,600);
 eq(elapsed.actors,injured.actors);assert(!Object.hasOwn(elapsed,'lastLong'));
 const short=camp(cold(elapsed),'short',100);
 eq([short.actors.hero.hp,short.actors.ally.surge,short.seed],[25,1,injured.seed]);
 eq(short.actors.hero,injured.actors.hero);
 eq(short.actors.ally,C.shortRest(injured.actors.ally));
 assert.throws(()=>camp(short,'long',3699));assert.throws(()=>time(short,3699,10));
 const long=camp(cold(short),'long',3700);
 eq([long.actors.hero.hp,long.lastLong,long.seed],[32,32500,injured.seed]);
 eq(long.actors.hero,C.longRest(injured.actors.hero));
 eq(long.actors.ally,C.longRest(short.actors.ally));
 const after=camp(cold(long),'short',32500);
 assert.equal(after.lastLong,32500);
 assert.throws(()=>camp(after,'long',90099));
 const next=camp(after,'long',90100);
 assert.equal(next.lastLong,118900);cold(next);
 const invalid=copy(next);invalid.lastLong--;assert.throws(()=>fresh().S.validate(doc,invalid));
 const forged=copy(next);forged.history.at(-1).at--;assert.throws(()=>fresh().S.validate(doc,forged));
 assert.throws(()=>fresh().S.validate(map,copy(next)));
});
test('partial travel seconds survive cold replay and initiative, expire exactly, clear on replacement and rest',()=>{
 const start=focused(),left=start.concentration.left;
 eq([left,start.actors.hero.slots],[599,[4,3,1]]);
 const split=time(cold(time(start,9,2)),11,3);
 eq(split.concentration,{...start.concentration,seconds:5});
 const full=time(split,14,1);eq(full.concentration,time(start,9,6).concentration);
 eq(full.concentration,{...start.concentration,left:left-1});
 const last=time(full,15,(left-1)*6-1);
 eq([last.concentration.left,last.concentration.seconds],[1,5]);
 const ended=time(cold(last),9+left*6-1,1);
 assert(!ended.concentration&&!ended.focusSeconds);eq(ended.actors,start.actors);cold(ended);
 const fight=step(split,'engage');assert.equal(fight.focusSeconds,5);cold(fight);
 const out=act(fight,'withdraw');assert.equal(out.concentration.seconds,5);
 assert.equal(time(out,30,1).concentration.left,out.concentration.left-1);
 const replaced=act(act(fight,'invisibility',{slot:2,target:'hero'}),'withdraw');
 assert(!replaced.concentration.seconds&&!replaced.focusSeconds);cold(replaced);
 const short=camp(split,'short',9),long=camp(split,'long',9);
 for(const b of [short,long]){
   assert(!b.concentration&&!b.focusSeconds);
   eq([b.seed,b.book,b.positions,b.foe,b.effects],[start.seed,start.book,start.positions,start.foe,start.effects]);
   cold(b);
 }
 eq(short.actors.hero.slots,[4,3,1]);eq(long.actors.hero.slots,[4,3,2]);
 assert.equal(long.lastLong,28809);
 const forged=copy(split);forged.concentration.seconds=4;assert.throws(()=>fresh().S.validate(doc,forged));
});
test('defeat forbids camp and time, a dead member cannot be restored',()=>{
 let b=enter(1);
 for(let i=0;i<120&&b.battle;i++)b=skip(b);
 assert.equal(b.outcome,'defeat');unavailable(b);
 const alt={...doc,start:{hero:[2,5],ally:[3,2]}};
 const move=(s,kind,fields={})=>S.step(alt,s,{kind,...fields,revision:s.revision});
 const combat=(s,intent)=>move(s,'tactic',{actorId:s.battle.pending?.actorId||s.battle.active,intent});
 let state=move(S.create(alt,1,'wizard'),'engage');
 for(let i=0;i<100&&state.battle;i++){
   const z=state.battle,p=z.pending;
   if(!p&&z.active==='hero'&&z.units.ally.dead)break;
   state=combat(state,p?(p.kind==='tie'?{kind:'tie',target:'hero'}:{kind:'react',accept:false}):
     z.active==='guardian'||!z.units[z.active].hp?{kind:'auto'}:{kind:'act',aim:{action:'end'}});
 }
 const survivor=combat(state,{kind:'act',aim:{action:'withdraw'}});
 eq(survivor.members,['hero']);assert(survivor.actors.ally.dead);
 const rested=move(survivor,'camp',{duration:'long',at:300});
 eq(rested.actors.ally,survivor.actors.ally);assert.equal(rested.actors.ally.hp,0);
 cold(rested,alt);
});
