// Run the offered Bell party from its initial creator receipts through
// the first battle and return. Reload both save generations after every move.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync(process.env.GAME_HTML||'ANDND-Play.html','utf8');
const game=html.slice(html.indexOf('const SpellData = ['),html.indexOf('const CharacterUI='));
const area=html.slice(html.indexOf('const Area=(()=>{'),html.indexOf('const AreaDM='));
const source=new vm.Script(game+'\n;'+area+'\n;({M:TacticsMap,C:Characters,Q:BellQuest,P:Party,E:Explore,T:Tactics,S:BellSave,L:PartyLedger})');
const cold=()=>source.runInNewContext({window:{},hero:{},game:{steps:[]},story:0,paused:'',TextEncoder});
const {M,C,Q,P,E,T,S,L}=cold(),hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x)),same=(x,y)=>assert.deepEqual(copy(x),copy(y));
const act=(action,fields={})=>({kind:'act',aim:{action,...fields}});
const choose=require('./choose-turn.cjs')(T,M,act);
console.log('Offline HTML SHA-256',hash(html));
for(const team of [false,true]){
 const spec={id:'bell',revision:1,level:5,classes:['wizard','fighter'],capacity:team?2:1,packs:[]};
 const draft={...C.defaults('fighter'),name:'Iris'},hero=L.actor(spec,draft);
 const data=new Map(),disk={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const initial=E.upgrade(P.upgrade(P.attach(Q.create({story:0},null,1832),hero)));
 const body=JSON.stringify(S.validate(initial));
 disk.setItem(S.key+'.'+initial.revision%2,JSON.stringify({body,sum:S.digest(body)}));
 let s=S.load(disk).state,steps=0;
 const trace=crypto.createHash('sha256'),roster=team?['hero','ally']:['hero'];
 const cmd=(kind,fields)=>({run:s.run,revision:s.revision,kind,...fields});
 function reject(kind,fields){
   const old=JSON.stringify(s);
   assert.throws(()=>Q.step(s,cmd(kind,fields)));
   assert.equal(JSON.stringify(s),old);same(S.load(disk).state,s);
 }
 function send(kind,fields={}){
   const order=cmd(kind,fields),prev=S.load(disk);
   same(prev.state,s);
   const next=Q.step(s,order);
   same(prev.state,s);
   const fresh=cold();
   fresh.S.save(disk,prev,next);
   s=fresh.S.load(disk).state;
   same(s,next);same(fresh.Q.step(s,order),s);
   same(fresh.Q.choices(s),Q.choices(next));
   assert.equal(s.actors.hero.name,hero.name);assert.equal(s.actors.hero.cls,hero.cls);
   same(s.actors.hero.skills,hero.skills);
   trace.update(JSON.stringify([order,s]));steps++;
 }
 function walk(kind,params={}){
   send('explore',{actorId:'hero',area:s.world.place,intent:{kind,...params}});
   if(s.world.walk)walk('arrive');
 }
 const other={...P.companionDraft(s),kit:'wand',background:'Scholar',scores:C.options('wizard').scores[1]};
 if(team){
   reject('recruit',{draft:{...other,cls:'fighter'}});
   send('recruit',{draft:other});reject('recruit');
   assert.equal(s.actors.ally.name,other.name);assert.equal(s.actors.ally.kit,'wand');
 }else{
   assert.throws(()=>L.actor(spec,other,null,'ally'));
   send('decline');
 }
 same(s.members,roster);
 send('talk');
 if(!team)reject('insight',{actorId:'ally'});
 const checker=team?'ally':'hero';
 send('insight',{actorId:checker});assert.equal(s.insight.actorId,checker);
 assert.equal(s.insight.total,s.insight.die+s.insight.bonus);
 reject('insight',{actorId:'hero'});send('accept');
 send('choice');walk('trail',{route:'gate',choice:'safe'});walk('engage');
 const turns=new Set();
 for(let i=0;s.battle&&i<100;i++){
   const actorId=T.owner(s.battle),intent=choose(s.battle);
   for(const id of roster){
     assert.equal(s.battle.units[id].name,s.actors[id].name);
     assert.equal(s.battle.units[id].cls,s.actors[id].cls);
   }
   if(!team)assert(!s.battle.units.ally);
   if(intent.kind==='act')turns.add(actorId);
   send('tactic',{actorId,intent});
 }
 same([...turns].sort(),[...roster].sort());
 assert.equal(s.result,'victory');send('ack');
 walk('tower');walk('home');
 if(team){
   const saved=copy(s.actors.ally);send('waitHere');same(s.members,['hero']);
   reject('explore',{intent:{kind:'give',item:'copper',count:1},area:s.world.place,actorId:'hero'});
   send('rejoin');same(s.actors.ally,saved);
 }else reject('rejoin');
 same(s.members,roster);send('talk');send('report');send('leave');
 const again=cold().S.load(disk).state;
 same(again,s);assert(P.canClaim(again,'hero'));assert.equal(!!P.canClaim(again,'ally'),team);
 console.log('PASS',team?'custom recruit → wait → rejoin':'declined → solo return','· Insight',checker,'· turns',turns.size,'· resumed milestone ·',steps,'durable changes ·',trace.digest('hex'));
}
