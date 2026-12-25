'use strict';
// Source-only replay of the public supplies handoff. Never open a player slot.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {consumer}=require('../campaign/dm-transactions.cjs');
const source=['renderer','navigation','spell-data','spell-practice','dm-rules','player-content','characters',
 'party-ledger','party','combat','wolf-rules','wolf-duel','tactics-map','tactics','explore','bell-save','bell-quest','area']
 .map(name=>fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8')).join('\n;\n');
const boot=new vm.Script(source+'\n;({Explore,BellSave,BellQuest,Party,Characters,Tactics,TacticsMap})');
const fresh=()=>boot.runInNewContext({TextEncoder});
const game=fresh(),{BellQuest:Q,BellSave:S,Characters:C,Party:P,Explore:E,Tactics:T,TacticsMap:M}=game;
const copy=o=>JSON.parse(JSON.stringify(o));
const stats={reads:0,refusals:0,settlements:0,restores:0,retained:0,merchant:0,mara:0,reports:0,direct:0};
const act=(action,extra={})=>({kind:'act',aim:{action,...extra}});
const choose=require('./choose-turn.cjs')(T,M,act);
function deny(fn){assert.throws(fn,/^Error: Witness summary unavailable\.$/);stats.refusals++;}
function play(seed){
  const data=new Map();
  const disk={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const initial=E.upgrade(P.upgrade(P.attach(Q.create(null,null,seed),C.create(C.defaults('wizard')))));
  let head=S.save(disk,null,initial);
  const context={slot:'demo',writer:'app',epoch:0,observer:'hero',audience:[]};
  const current=()=>({...context,head});
  const view=consumer(game,current);
  function read(observer,audience=[]){
    Object.assign(context,{observer,audience});
    const before=JSON.stringify([...data]);
    const scope=view.prepare(),result=view.summary(scope);
    const next=fresh(),other=consumer(next,()=>({...context,head:next.BellSave.load(disk)}));
    assert.deepEqual(other.summary(scope),result);
    assert.equal(before,JSON.stringify([...data]));
    assert(Object.isFrozen(result)&&Object.isFrozen(result.transfers)&&Object.isFrozen(result.reports));
    for(const entry of result.transfers)assert.deepEqual(Object.keys(entry),['kind','item','actorId','from','to','count','price']);
    for(const report of result.reports)assert.deepEqual(Object.keys(report),['topic','by']);
    stats.restores++;stats.reads++;
    return result;
  }
  function send(kind,extra={}){
    const s=head.state;
    const command={kind,run:s.run,revision:s.revision,encounter:s.encounter,...extra};
    head=S.save(disk,head,Q.step(s,command));
    assert.equal(Q.step(head.state,command),head.state);
    assert.equal(head.state.revision,s.revision+1);
  }
  function go(kind,extra={}){
    send('explore',{actorId:extra.actorId??'hero',area:head.state.world.place,intent:{kind,...extra}});
    if(head.state.world.walk)go('arrive');
  }
  const tactic=intent=>send('tactic',{actorId:T.owner(head.state.battle),intent});
  function fight(){
    for(let i=0;i<120&&head.state.battle;i++)tactic(choose(head.state.battle));
    assert.equal(head.state.result,'victory');send('ack');
  }
  function until(predicate){
    for(let i=0;i<150;i++){
      const b=head.state.battle;
      if(!b.pending&&b.active==='hero'&&predicate(b.units.ally))return;
      tactic(b.pending?b.pending.kind==='tie'?{kind:'tie',target:'hero'}:{kind:'react',accept:false}:
        b.active==='wolf'||!b.units[b.active].hp?{kind:'auto'}:act('end'));
    }
    assert.fail();
  }
  return {send,go,tactic,fight,until,read,current,context,view,get s(){return head.state}};
}
function security(run){
  run.read('merchant');
  const scope=run.view.prepare(),snapshot=run.current();
  const alternative=patch=>consumer(game,()=>({...snapshot,...patch}));
  for(const patch of [{observer:'mara'},{audience:['mara']},{slot:'other'},{epoch:1},{writer:'chat'},
    {head:{...snapshot.head,recovered:true}},{head:{...snapshot.head,token:'broken'}}]){
    deny(()=>alternative(patch).summary(scope));
  }
  for(const audience of [['merchant'],['hero','hero'],['outsider'],['__proto__']])
    deny(()=>alternative({audience}).prepare());
  function altered(mutate){
    const changed=copy(snapshot.head);
    mutate(changed.state);
    deny(()=>alternative({head:changed}).summary(scope));
    const body=JSON.stringify(changed.state);
    changed.token=JSON.stringify({body,sum:S.digest(body)});
    const unsafe=alternative({head:changed});
    deny(()=>unsafe.summary(scope));
    deny(()=>unsafe.summary(unsafe.prepare()));
  }
  const find=(s,what)=>s.world.events.find(x=>x.what===what);
  altered(s=>find(s,'buy').witnesses.push('mara'));
  altered(s=>find(s,'merchant').recipients.push('mara'));
  altered(s=>find(s,'tell').recipients.push('merchant'));
  altered(s=>find(s,'report').witnesses=['hero']);
  altered(s=>find(s,'sell').recipients=[]);
  altered(s=>find(s,'buy').id='other/1/0');
  altered(s=>find(s,'sell').witnesses.push('hero'));
  altered(s=>find(s,'give').to='mara');
  const alias=copy(snapshot.head);
  alias.state.run='other';
  deny(()=>alternative({head:alias}).summary(scope));
  let n=0;
  const late=consumer(game,()=>n++?{...snapshot,writer:'chat'}:snapshot);
  deny(()=>late.summary(scope));
}
const main=play(3);
const {go,send,tactic,until,fight,view,read}=main;
send('recruit');send('shortRest');
send('equip',{actorId:'hero',kit:'cloak'});send('equip',{actorId:'ally',kit:'great'});
send('talk');send('accept');
for(const k of ['enter','up','box'])go(k);
go('loot',{item:'tally'});go('loot',{item:'coins'});go('down');go('exit');go('give',{item:'tally'});
send('choice');go('trail',{route:'gate',choice:'safe'});go('engage');
until(a=>a.hp<a.maxHp);tactic(act('potion',{target:'ally'}));fight();go('tower');
assert.deepEqual(read('merchant'),{transfers:[],reports:[]});
const quote=view.prepare();
go('buy',{item:'potions'});deny(()=>view.summary(quote));
go('buy',{item:'goods'});go('give',{item:'goods'});go('sell',{item:'goods',actorId:'ally'});
go('deliver',{actorId:'ally'});
assert.equal(main.s.revision,40);
const cart=read('merchant');
assert.deepEqual(cart.transfers.map(t=>[t.kind,t.item,t.actorId,t.price]),[
 ['buy','potions','hero',50],['buy','goods','hero',25],['sell','goods','ally',12],['deliver','tally','ally',0]]);
assert.deepEqual(read('merchant',['hero','ally']),cart);
const empty={transfers:[],reports:[]};
assert.deepEqual(read('mara'),empty);
assert.deepEqual(read('merchant',['mara']),empty);
go('home');
const before=view.prepare();
go('tell');deny(()=>view.summary(before));
assert.deepEqual(read('mara'),{transfers:[],reports:[{topic:'delivery',by:'hero'}]});
assert.equal(main.s.world.trust,1);
send('talk');send('report');send('leave');
const news=read('mara');
assert.deepEqual(news,{transfers:[],reports:[{topic:'delivery',by:'hero'},{topic:'quest',by:'hero'}]});
assert.deepEqual(read('mara',['hero','ally']),news);
assert.deepEqual(read('merchant'),cart);
assert.deepEqual(read('hero',['mara','merchant']),empty);
assert.deepEqual(read('hero',['merchant']),cart);
assert.deepEqual(read('hero',['ally']),read('ally'));
assert.deepEqual(read('hero',['mara']),news);
security(main);
send('advance',{actorId:'hero'});send('advance',{actorId:'ally',choice:'str'});
go('patrol');go('engage');until(a=>!a.hp&&!a.dead);
tactic({kind:'aim',aim:{action:'potion',target:'ally'}});
deny(()=>view.prepare());tactic({kind:'cancel'});
tactic({kind:'aim',aim:{action:'potion',target:'ally'}});tactic({kind:'confirm'});
tactic(act('withdraw'));send('ack');send('shortRest');send('heal',{actorId:'ally'});
if(main.s.camp.healing)send('endRest');
const prior=read('hero');
assert.equal(prior.transfers.length,10);
assert.deepEqual(prior.transfers.slice(-1),[{kind:'potion',item:'potions',actorId:'hero',from:'hero',to:'ally',count:1,price:0}]);
const previous=view.prepare();
go('patrol');go('engage');until(a=>a.dead);
deny(()=>view.prepare());
const finances=()=>[main.s.world.bags.hero.copper,main.s.world.bags.ally.copper,main.s.world.shop.copper];
assert.deepEqual(finances(),[0,12,113]);
tactic(act('withdraw'));deny(()=>view.summary(previous));
assert.equal(main.s.revision,113);
assert.deepEqual([main.s.invitation,...main.s.members,...finances()],['fallen','hero',12,0,113]);
assert.deepEqual(read('hero'),prior);
assert.deepEqual(read('mara'),news);
assert.deepEqual(read('merchant'),cart);
deny(()=>read('ally'));deny(()=>read('merchant',['ally']));
stats.settlements++;
send('ack');send('longRest');go('patrol');go('engage');fight();
assert.equal(main.s.revision,128);
assert.deepEqual(read('hero'),prior);
assert.deepEqual(read('merchant'),cart);assert.deepEqual(read('mara'),news);
stats.retained=prior.transfers.length;stats.merchant=cart.transfers.length;
stats.mara=news.transfers.length;stats.reports=news.reports.length;
// A missed deadline can lead to a direct transfer without a report. An
// absent companion cannot learn a receipt by rejoining after it occurred.
const late=play(1832);
late.send('recruit');late.send('talk');late.send('accept');
late.go('enter');late.go('up');late.go('box');late.go('loot',{item:'tally'});
late.go('down');late.go('exit');late.go('wait',{minutes:30});late.send('waitHere');
deny(()=>late.read('ally'));
late.go('deliver');
const accepted=late.read('mara');
assert.deepEqual(accepted,{transfers:[{kind:'deliver',actorId:'hero',item:'tally',from:'hero',to:'mara',count:1,price:0}],reports:[]});
late.send('rejoin');
assert.deepEqual(late.read('mara',['ally']),empty);
assert.deepEqual(late.read('mara',['hero']),accepted);
assert.deepEqual(late.read('merchant'),empty);
stats.direct=accepted.transfers.length;
console.log(JSON.stringify(stats));
