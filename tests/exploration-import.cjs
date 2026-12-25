// Optional release test. Use the signed 0.10 APK's assets/ANDND-Play.html
// as ANDND_ARCHIVE_DIR/0.10.html. Every save below lives in a private mock.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const archive=process.env.ANDND_ARCHIVE_DIR;
const root=path.resolve(__dirname,'..');
const copy=x=>JSON.parse(JSON.stringify(x));
const eq=(a,b)=>assert.deepEqual(copy(a),copy(b));
const exportsText='\n;({C:Characters,P:Party,M:TacticsMap,T:Tactics,Q:BellQuest,S:BellSave,Bell})';
const modules=['renderer','navigation','spell-data','spell-practice','characters','party','combat',
 'wolf-rules','wolf-duel','tactics-map','tactics','explore','bell-save','bell-quest','bell-ui'];
const current=new vm.Script(modules.map(n=>fs.readFileSync(path.join(root,'game',n+'.js'),'utf8')).join('\n;\n')+exportsText);
function archived(){
 const html=fs.readFileSync(path.join(archive,'0.10.html'),'utf8');
 const sha=createHash('sha256').update(html).digest('hex');
 const manifest=fs.readFileSync(path.join(root,'ANDND-0.10-SHA256.txt'),'utf8');
 assert(manifest.includes(sha+'  ANDND-Play.html'),'Expected the exact published 0.10 game');
 const start=html.indexOf('const SpellData = ['),end=html.indexOf('const el=id=>document.getElementById(id);',start);
 assert(start>0&&end>start);
 console.log('0.10 game SHA-256',sha);
 return new vm.Script(html.slice(start,end)+exportsText);
}
function run(program,bytes={}){
 const writes=[];
 const localStorage={getItem:k=>bytes[k]??null,setItem(k,v){writes.push(k);bytes[k]=v}};
 const api=program.runInNewContext({localStorage,story:0,hero:{},game:{steps:[]},paused:'',window:{}});
 function boot(){
   const before=copy(bytes),count=writes.length;
   api.Bell.boot();
   assert(!api.Bell.failed);
   assert.equal(writes.length,count,'Boot must not write even an identical token');
   eq(bytes,before);
   return api.Bell.state;
 }
 function send(kind,fields){
   const {run,revision}=api.Bell.state;
   const previous=api.S.key+'.'+revision%2,token=bytes[previous],count=writes.length;
   assert(api.Bell.send(kind,fields));
   const next=api.Bell.state;
   assert.equal(next.run,run);
   assert.equal(next.revision,revision+1);
   assert.equal(writes.length,count+1);
   assert.equal(bytes[previous],token,'Preserve the earlier generation');
   eq(api.S.load(localStorage).state,next);
   return next;
 }
 const turn=intent=>send('tactic',{actorId:api.T.owner(api.Bell.state.battle),intent});
 return {...api,localStorage,bytes,boot,send,turn};
}
const old=archive&&archived();
function street(cls,seed,joined=false){
 const x=run(old);
 const draft=x.C.create(x.C.defaults(cls));
 const start=x.P.upgrade(x.P.attach(x.Q.create(null,null,seed),draft));
 x.S.save(x.localStorage,null,start);x.boot();
 if(joined)x.send('recruit');
 x.send('talk');x.send('accept');
 assert.equal(x.Bell.state.scene,'street');
 return x;
}
function engage(x,map){
 x.send('choice');x.send('engage',{map});
 assert(x.Bell.state.battle.tactical);
 return x;
}
function reopen(x,version){
 // Cold boot twice from separate VM contexts and both real 0.10 slot tokens.
 const before=copy(x.Bell.state);
 assert.equal(before.version,3);
 assert.equal(Object.keys(x.bytes).length,2);
 const y=run(current,copy(x.bytes)),s=y.boot();
 eq(run(current,copy(y.bytes)).boot(),s);
 assert.equal(s.version,version);
 if(version===4){
   const {world,...rest}=s;
   eq(rest,{...before,version:4});
   assert.equal(world.place,'lane');
   assert.equal(world.deadline-world.clock,s.story===1?1800:0);
   for(const id of Object.keys(s.actors))assert.equal(world.bags[id].potions,s.actors[id].potions);
 }else eq(s,before);
 eq(y.bytes,x.bytes);
 return y;
}
const act=(action,extra)=>({kind:'act',aim:{action,...extra}});
const imported=(name,body)=>test(name,{skip:archive?false:'Set ANDND_ARCHIVE_DIR to the extracted APK assets'},body);
imported('street and choice · no migration writes, one full timer, first action commits v4',()=>{
 const x=street('fighter',1832,true),y=reopen(x,4);
 const at=y.send('choice');
 assert.equal(at.version,4);
 eq(run(current,copy(y.bytes)).boot(),at);
 x.send('choice');
 const z=reopen(x,4);
 const route=z.send('explore',{area:'lane',actorId:'hero',intent:{kind:'trail',route:'gate',choice:'safe'},encounter:x.Bell.state.encounter});
 assert.equal(route.world.deadline-route.world.clock,600);
 eq(run(current,copy(z.bytes)).boot(),route);
});
imported('gate · pending Shield resumes the same attack, spending a slot exactly once',()=>{
 const x=engage(street('wizard',1),'gate');
 const waiting=x.turn({kind:'auto'});
 assert.equal(waiting.battle.pending.kind,'shield');
 const y=reopen(x,3),react={kind:'react',accept:true};
 const answered=y.turn(react);
 eq(answered,x.turn(react));
 eq(answered.battle.rolls,waiting.battle.rolls);
 assert.equal(answered.actors.hero.slots[0],waiting.actors.hero.slots[0]-1);
 eq(run(current,copy(y.bytes)).boot(),answered);
});
imported('yard · companion movement preview keeps the exact path, initiative and dice',()=>{
 const x=engage(street('wizard',2,true),'yard');
 const aimed=x.turn({kind:'aim',aim:{action:'move',cell:{q:-1,r:1}}});
 assert.equal(aimed.battle.active,'ally');
 assert(aimed.battle.aim.path.length);
 const y=reopen(x,3),confirm={kind:'confirm'};
 const moved=y.turn(confirm);
 eq(moved,x.turn(confirm));
 eq(moved.battle.rolls,aimed.battle.rolls);
 assert(moved.battle.units.ally.move<aimed.battle.units.ally.move);
 eq(run(current,copy(y.bytes)).boot(),moved);
});
imported('yard · potion and withdrawal persist through acknowledgement and a second encounter',()=>{
 const x=engage(street('fighter',1),'yard');
 x.turn({kind:'auto'});x.turn({kind:'auto'});
 const hp=x.Bell.state.hp;
 const healed=x.turn(act('potion',{target:'hero'}));
 assert(healed.hp>hp);assert.equal(healed.actors.hero.potions,0);
 const y=reopen(x,3),withdraw=act('withdraw');
 const end=x.turn(withdraw);
 assert.equal(end.result,'withdrawal');
 eq(y.turn(withdraw),end);
 const z=reopen(x,3),lane=z.send('ack');
 assert.equal(lane.version,4);
 x.send('ack');
 eq(reopen(x,4).Bell.state,lane);
 assert.equal(lane.world.bags.hero.potions,0);
 assert.equal(lane.withdrawals,1);
 z.send('choice');
 const go=intent=>z.send('explore',{area:z.Bell.state.world.place,actorId:'hero',encounter:z.Bell.state.encounter,intent});
 go({kind:'trail',route:'yard',choice:'safe'});
 const next=go({kind:'engage'});
 assert.equal(next.battle.units.hero.potions,0);
 eq(next.enemies,end.enemies);
 assert.equal(next.encounter,end.encounter+1);
 eq(run(current,copy(z.bytes)).boot(),next);
});
imported('reported victory · reward, journal, claim and closed search survive import',()=>{
 const x=engage(street('fighter',1832,true),'gate');
 const choose=require('./choose-turn.cjs')(x.T,x.M,act);
 for(let i=0;i<80&&x.Bell.state.battle;i++)x.turn(choose(x.Bell.state.battle));
 assert.equal(x.Bell.state.result,'victory');
 x.send('ack');x.send('talk');x.send('report');x.send('leave');
 const paid=x.send('advance',{actorId:'hero',choice:'str'});
 const y=reopen(x,4),s=y.Bell.state;
 assert.equal(s.story,3);assert(s.maraKnows);
 eq(s.milestone.claimed,['hero']);
 assert.equal(s.journal.filter(t=>t.includes('told Mara')).length,1);
 assert.throws(()=>y.Q.step(s,{kind:'advance',actorId:'hero',choice:'str'}));
 const claimed=y.send('advance',{actorId:'ally'});
 eq(claimed.milestone.claimed,['hero','ally']);
 eq(claimed.actors.hero,paid.actors.hero);
 eq(run(current,copy(y.bytes)).boot(),claimed);
});
