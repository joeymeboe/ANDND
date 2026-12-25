// W13 boundary audit. Run with "regional" or "lane" to isolate one writer.
// No generated plays are installed. All stock, storage and travel are local.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {Area:A,AreaPlay:P,Square:S,AreaStore:V,Characters:C}=require('../campaign/game-runtime.cjs');
const {engage,memory}=require('../campaign/autoplay-linked.cjs');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const html=process.env.TRAVEL_SOURCE==='1'?null:read(process.env.GAME_HTML||'ANDND-Play.html');
const copy=x=>JSON.parse(JSON.stringify(x)),eq=(x,y)=>a.deepEqual(copy(x),copy(y));
const modules=list=>list.map(file=>{
 const code=read('game/'+file+'.js');
 if(html)a(html.includes(code),'Game build out of date for '+file);
 return code;
}).join('\n;\n');
const mode=process.argv[2];
a(!mode||['regional','lane'].includes(mode));
console.log(html?'Public engine comparison, HTML SHA-256 '+hash(html):'Current modules only');

async function regional(){
 const code=modules(['spell-data','spell-practice','dm-rules','player-content','characters',
   'tactics-map','tactics','square-map','square','area','area-dm','dm-narrator','area-play','dm-tactics','area-store','dm-link']);
 const fixture=A.copy(A.read(read('evidence/production/06/Post-Road.andnd')));
 a.equal(fixture.digest,'8a6d415b236070a6486f21e7f67569f303fd16bc74d487e259a1184d54309862');
 delete fixture.digest;
 fixture.campaign='post-road-watch';
 fixture.encounter={map:require('../campaign/lockhouse-map.json'),at:'south.start',
   label:'Inspect the lockhouse',victoryFact:'stable'};
 fixture.heroes={classes:['wizard'],packs:[]};
 fixture.facts.push({id:'stable',knows:[],text:'The gate is secure.'});
 const area=A.read(A.pack(fixture)),map=area.encounter.map;
 const build={...C.defaults('wizard'),name:'Rowan'};
 const start='north.start',south='south.start',ticket='north.ticket';
 const disk=memory();let vault=V.open(disk);
 const play=P.create(area,{play:'6'.repeat(24),seed:7,rng:2,partyBuild:build});
 vault.commit(V.add(vault.data,{area,play,board:null,draft:''}));
 const r={get slot(){return vault.current},get s(){return vault.current.play},get board(){return vault.current.board},
   send(x){
     const b=S.step(map,this.board,{...x,revision:this.board.revision});
     vault.commit(V.update(vault.data,V.advanceBoard(this.slot,b),'board'));
   }};
 const rewind=[];
 function cold(label){
   const before=vault.data;
   vault=V.open(disk);a(!vault.recovered);eq(vault.data,before);
   V.inspect(r.slot,true);
   rewind.push([label,r.s.at.hero,r.s.elapsed,r.s.trip?.left||0]);
 }
 function act(verb,id){
   const cmd=P.request(area,r.s,id?{verb,id}:{verb});
   vault.send(cmd);
   const rev=vault.revision;vault.send(cmd);
   a.equal(vault.revision,rev);
 }
 function deny(verb,id){
   const original=vault.data;
   a.throws(()=>act(verb,id));a.equal(vault.data,original);
 }
 function at(here,time,fare){
   eq(r.s.at,{hero:here,ally:here});a.equal(r.s.elapsed,time);
   a.equal(r.s.owners[ticket],fare);a.notDeepEqual(r.s.positions.hero,r.s.positions.ally);
   a.equal(P.view(area,r.s).actor,build.name);a.equal(P.view(area,r.s).other,'Nell');
 }
 a(!P.view(area,r.s).encounter);
 a(!P.scene(area,r.s).links.some(l=>l.label.includes('bridge')));
 a(!P.view(area,r.s).actions.some(l=>l.label.includes('bridge')));
 deny('go','link.1');
 act('group');act('inspect','north.watch');act('take',ticket);at(start,0,'hero');
 act('go','north.climb');cold('loft');at('north.loft',0,'hero');
 act('go','link.2');cold('fare');act('cancel');at('north.loft',0,'hero');
 act('go','link.2');act('confirm');cold('lift');at('south.porch',45,null);
 deny('go','link.2');act('go','south.path');at(south,45,null);
 a(P.view(area,r.s).encounter);a.equal(vault.data.mode,'read');
 const board=S.create(map,r.s.seed,build.cls,build);
 vault.commit(V.update(vault.data,{...r.slot,board},'board'));
 function cross(id){
   r.send({kind:'passage',id});if(r.board.walk)r.send({kind:'finish'});
 }
 a.equal(engage(r),'victory');
 cross('enter');r.send({kind:'take'});if(r.board.walk)r.send({kind:'finish'});
 cross('ascend');cold('board-loft');
 a.equal(engage(r),'victory');
 cross('descend');cross('leave');a(S.complete(map,r.board));
 vault.commit({...vault.data,mode:'read'});cold('won');
 a.equal(r.s.cleared,true);a.equal(r.board.encounters,2);
 eq(r.s.history.filter(h=>h.action.verb==='victory').map(h=>h.audience),[['hero','ally']]);
 eq(r.s.known,{hero:['north.found','stable'],ally:['stable']});
 const settled=r.board,rounds=settled.effects.reduce((n,e)=>n+e.round,0);
 a(rounds>0);a.notDeepEqual(settled.actors.hero.slots,board.actors.hero.slots);
 eq(settled.heroBuild,r.s.partyBuild);
 console.log('Regional modules',hash(code),'area',area.digest,'format',area.format,'play',r.s.version);
 console.log('PASS one story vault, gated bridge withheld, grouped ascent, fare canceled then consumed once, two wins and one witnessed receipt.');
 a.equal(rounds,2);at(south,57,null);
 a.equal(r.s.battleSeconds,12);
 eq(r.s.history.filter(h=>h.action.verb==='battleTime').map(h=>h.action.clock),[1,1]);
 console.log('PASS 45 s ride and',rounds,'combat rounds produce',r.s.elapsed,'s, one clock receipt per resolved round.');
 // An adventure without a rest grant cannot acquire one from a board.

 deny('shortRest');deny('longRest');deny('advance');
 a(!P.options(area,r.s).some(o=>/rest|level up/i.test(o.label)));
 act('go','link.1');act('confirm');cold('interrupt');at(south,60,null);
 a.equal(r.s.trip.left,117);
 const imported=await V.restore(await V.backup(r.slot),undefined,[area]);
 eq(imported,r.slot);eq(V.fork(imported).play.trip,r.s.trip);eq(r.s.scheduled.map(e=>e.id),['bell','merchant']);
 deny('go','south.path');deny('switch');deny('take',ticket);
 act('resume','link.1');cold('home');at(start,177,null);
 eq(r.s.scheduled.map(e=>e.id),['bell','merchant','change']);
 a.equal(r.s.trip,null);a.equal(r.s.history.filter(h=>h.action.verb==='victory').length,1);
 eq(r.board,settled);a(!P.view(area,r.s).encounter);V.inspect(V.fork(r.slot),true);
 const tampered=copy(r.slot);tampered.play.elapsed+=rounds*6;
 a.throws(()=>V.inspect(tampered,true));
 console.log('PASS exact cold itinerary [checkpoint, room, journey seconds, remaining]',JSON.stringify(rewind));
 console.log('PASS imported interrupted return with 117 s left, exactly one resume, 177 s home. Unauthored rest and advance unavailable.');
}


function lane(){
 const code=modules(['renderer','navigation','spell-data','spell-practice','dm-rules','player-content',
   'characters','party-ledger','party','combat','wolf-rules','wolf-duel','tactics-map','tactics','explore',
   'bell-save','bell-quest','area']);
 const api=new vm.Script(code+'\n;({P:Party,Q:BellQuest,C:Characters,E:Explore,B:BellSave,T:Tactics,M:TacticsMap})');
 const fresh=()=>api.runInNewContext({TextEncoder});
 const {Q,C,P,E,B,T,M}=fresh();
 const choose=require('./choose-turn.cjs')(T,M,(action,x={})=>({kind:'act',aim:{action,...x}}));
 const mem=new Map(),disk={getItem:key=>mem.get(key)??null,setItem:(key,v)=>mem.set(key,v)};
 let s=E.upgrade(P.upgrade(P.attach(Q.create({story:1},null,154),C.create(C.defaults('wizard')))));
 const body=JSON.stringify(B.validate(s));
 disk.setItem(B.key+'.'+s.revision%2,JSON.stringify({body,sum:B.digest(body)}));
 let saved=B.load(disk);
 const seen=[];
 function cold(mark,place,clock){
   const actual=fresh().B.load(disk);
   a(!actual.recovered);eq(actual.state,s);
   a.equal(s.world.place,place);a.equal(s.world.clock,clock);
   a.equal(s.camp.hours,Math.floor(clock/3600));eq(s.members,['hero','ally']);
   seen.push([mark,place,clock,s.revision]);
   saved=actual;s=saved.state;
 }
 function send(kind,x={}){
   const cmd={kind,run:s.run,revision:s.revision,encounter:s.encounter,...x};
   const before=JSON.stringify(s);
   const next=Q.step(s,cmd);
   a.equal(JSON.stringify(s),before);
   saved=B.save(disk,saved,next);s=saved.state;
   eq(Q.step(s,cmd),s);
 }
 function go(kind,x={}){
   send('explore',{intent:{kind,...x},actorId:x.actorId||'hero',area:s.world.place});
   if(s.world.walk)go('arrive');
 }
 send('recruit');cold('start','lane',0);
 go('enter');cold('inside','bakery',0);go('up');cold('up','loft',0);
 a(!Object.hasOwn(E.view(s),'tally'));go('box');go('loot',{item:'tally'});go('loot',{item:'coins'});
 go('down');go('exit');go('give',{item:'tally'});
 cold('return','lane',0);a.equal(s.world.tally,'ally');
 send('choice');go('trail',{route:'yard'});cold('trail','yard',1200);go('engage');
 let budget=200;
 while(s.battle){
   a(--budget>0);
   send('tactic',{actorId:T.owner(s.battle),intent:choose(s.battle)});
 }
 a.equal(s.result,'victory');send('ack');go('tower');cold('fight','tower',1224);
 go('buy',{item:'goods'});go('give',{item:'goods'});go('sell',{item:'goods',actorId:'ally'});
 a.throws(()=>go('deliver'));go('deliver',{actorId:'ally'});
 cold('trade','tower',1224);
 const trade=E.transactions(s,'merchant');
 eq(trade.map(x=>[x.kind,x.actorId,x.price]),[['buy','hero',25],['sell','ally',12],['deliver','ally',0]]);
 go('home');send('talk');send('report');send('leave');
 send('advance',{actorId:'hero'});send('advance',{actorId:'ally',choice:'str'});
 cold('milestone','lane',1224);
 eq(s.milestone.claimed,['hero','ally']);a.equal(s.actors.hero.level,6);a.equal(s.actors.ally.level,6);
 const bags=copy(s.world.bags),preview=P.restPlan(s,'longRest');
 send('longRest');cold('rest','lane',30024);
 for(const {id,after} of preview.roster)eq(s.actors[id],after);
 eq(s.world.bags,bags);
 a.throws(()=>send('longRest'));a.throws(()=>send('advance',{actorId:'hero'}));
 eq(s.world.events.filter(x=>x.what==='bell').map(x=>x.at),[1800]);
 go('visit');cold('revisit','tower',30024);a(!E.view(s).cart);a(!E.view(s).shop);
 a.throws(()=>go('buy',{item:'goods'}));
 go('home');go('enter');go('up');cold('loft again','loft',30024);
 a.throws(()=>go('loot',{item:'coins'}));a.throws(()=>go('loot',{item:'tally'}));
 go('down');go('exit');cold('home','lane',30024);
 eq(E.transactions(s,'merchant'),trade);eq(s.world.bags,bags);
 a.equal(s.world.tally,'merchant');a.equal(s.camp.history.filter(x=>x.kind==='longRest').length,1);
 console.log('Lane modules',hash(code),'save version',s.version);
 console.log('PASS paired cold records [checkpoint, place, seconds, revision]',JSON.stringify(seen));
 console.log('PASS market handoff, two level grants, eight-hour rest, timely bell at 1800, closed cart on revisit, no re-loot or duplicate transaction.');
 console.log('LIMIT the rest resolved atomically. This local scenario has no Post Road region crossing and no interrupted rest decision.');
}
(async()=>{
 if(!mode||mode==='regional')await regional();
 if(!mode||mode==='lane')lane();
})().catch(error=>{console.error(error);process.exitCode=1});
