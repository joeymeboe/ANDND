// Focused public 0.23 progression check. No actual saves or external services.
// The panel captures generated controls in memory. It does not measure layout.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const sha=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const html=fs.readFileSync('ANDND-Play.html','utf8');
const release=fs.readFileSync('ANDND-0.23-SHA256.txt','utf8');
assert.ok(release.includes(sha(html)+'  ANDND-Play.html'));
const area=fs.readFileSync('game/area.js','utf8').trim();
assert.ok(html.includes(area));
const start=html.indexOf('const SpellData = ['),end=html.indexOf('const TacticsUI=',start);
assert.ok(start>0&&end>start);
const script=new vm.Script(html.slice(start,end)+'\n;'+area+'\n;({C:Characters,P:Party,Q:BellQuest,S:BellSave,T:Tactics,M:TacticsMap,U:CharacterUI,B:Bell,E:Explore,Pack:PlayerContent})');
const clone=x=>JSON.parse(JSON.stringify(x)),same=(x,y)=>assert.deepEqual(clone(x),clone(y));
const raw=fs.readFileSync('examples/lantern-player.json','utf8');
function runtime(src={}){
  const disk=clone(src),localStorage={getItem:k=>disk[k]??null,setItem:(k,v)=>disk[k]=v};
  let panel='';
  const context={TextEncoder,localStorage,window:{},hero:{},game:{steps:[]},story:0,paused:'',
    el:()=>null,renderHUD(){},toast(){},button:(id,text)=>'<button id="'+id+'">'+text+'</button>',
    panel:(name,title,subtitle,body)=>{
      if(name==='storage')throw Error(body);
      context.paused=name;panel=title+' '+subtitle+' '+body;
    }};
  const api=script.runInNewContext(context),{B,S,U}=api;
  function boot(){
    const before=clone(disk);
    B.boot();assert.ok(!B.failed);same(before,disk);
  }
  function click(id){
    assert.ok(panel.includes('"'+id+'"'),'Missing control '+id);
    assert.ok(U.handle(id));assert.ok(!B.failed);
  }
  function send(kind,args={}){
    assert.ok(B.send(kind,args));return B.state;
  }
  function go(kind,args={}){
    const next=send('explore',{actorId:'hero',area:B.state.world.place,intent:{kind,...args}});
    return next.world.walk?go('arrive'):next;
  }
  if(Object.keys(disk).length)boot();
  function stage(s){
    const body=JSON.stringify(S.validate(s));
    localStorage.setItem(S.key+'.'+s.revision%2,JSON.stringify({body,sum:S.digest(body)}));
    boot();
  }
  return {...api,stage,click,send,go,disk,get s(){return B.state},get panel(){return panel}};
}
function report(cls){
  const x=runtime(),{C,E,P,Pack,Q,T,M,S}=x;
  const pack=Pack.read(raw),wiz=cls==='wizard';
  const picks={class:wiz?'keeper':'marshal',subclass:'lens',race:'reedfolk',subrace:'reedhill',
    background:'courier',feat:'endurance',item:'mantle',spell:'gleam'};
  const hero=C.create({...C.defaults(cls),custom:Pack.select(pack,cls,picks),
    skills:wiz?['Investigation','History']:['Athletics','Intimidation']});
  const s=Q.step(E.upgrade(P.upgrade(P.attach(Q.create(null,null,1832),hero))),{kind:'recruit'});
  // Authored pre-quest injuries and prior expenditure, validated by the real save reader.
  for(const a of Object.values(s.actors)){
    a.hp-=5;a.hitDice=2;
    a.wind=a.surge=a.recovery=0;
    if(a.cls==='wizard')a.slots=[2,2,1];
  }
  s.hp=s.actors.hero.hp;s.book.slots=s.actors.hero.slots.slice();
  x.stage(s);
  x.send('talk');x.send('accept');x.send('choice');x.go('trail',{route:'gate',choice:'safe'});x.go('engage');
  const choose=require('./choose-turn.cjs')(T,M,(action,a)=>({kind:'act',aim:{action,...a}}));
  for(let n=0;n<100&&x.s.battle;n++){
    const b=x.s.battle;
    x.send('tactic',{actorId:T.owner(b),intent:choose(b)});
  }
  assert.equal(x.s.result,'victory');
  x.send('ack');x.go('tower');x.go('home');x.send('talk');
  assert.throws(()=>P.levelPlan(x.s,'hero',wiz?undefined:'str'));
  const before=clone(x.s.actors);
  x.send('report');x.send('leave');same(x.s.actors,before);
  same(x.s.milestone.eligible,['hero','ally']);
  assert.ok(Object.values(before).every(a=>a.hp<C.profile(a).maxHp));
  assert.throws(()=>Q.step(x.s,{kind:'report'}));
  assert.ok(S.validate(x.s));
  return x;
}
function claim(x,id,raise){
  const {P,Q,C,U}=x,old=clone(x.s),a=old.actors[id],wiz=a.cls==='wizard',choice=wiz?undefined:raise;
  const before=clone(x.disk),other=id==='hero'?'ally':'hero';
  assert.equal(a.level,5);
  assert.throws(()=>P.levelPlan(x.s,id,wiz?'str':undefined));
  const plan=P.levelPlan(x.s,id,choice);
  U.open(id);x.click('levelUp');
  if(wiz)assert.match(x.panel,/prepare Scorching Ray/);
  else x.click('raise-'+raise);
  assert.ok(x.panel.includes('Maximum HP '+plan.old.maxHp+' → '+plan.next.maxHp));
  x.click('cancelLevel');same(x.s,old);same(x.disk,before);
  const y=runtime(x.disk);
  same(y.s,old);y.U.open(id);y.click('levelUp');
  if(!wiz)y.click('raise-'+raise);
  y.click('applyLevel');
  const after=y.s.actors[id],p=C.profile(after),q=C.profile(a);
  same(after,plan.after);same(y.s.actors[other],old.actors[other]);
  assert.equal(after.level,6);assert.equal(after.hitDice,3);
  assert.equal(p.maxHp-after.hp,q.maxHp-a.hp);
  for(const field of ['wind','surge','potions','recovery','inventory'])same(after[field],a[field]);
  assert.equal(y.s.seed,old.seed);assert.equal(y.s.world.clock,old.world.clock);
  same(after.custom??null,a.custom??null);
  if(wiz){
    assert.equal(p.maxHp,q.maxHp+6);
    assert.equal(p.ac,q.ac+(a.custom?1:0));
    same(after.slots,[a.slots[0],a.slots[1],a.slots[2]+1]);
    same(after.prepared,[...a.prepared,'scorching-ray']);
  }else{
    assert.equal(p.maxHp,q.maxHp+8+(raise==='con'?6:0)+(a.custom?4:0));
    assert.equal(p.attack,q.attack+(raise==='str'?1:0));
    assert.equal(after.scores[raise],a.scores[raise]+2);
  }
  const back=runtime(y.disk);
  same(back.s,y.s);
  const cmd={kind:'advance',run:old.run,revision:old.revision,id:old.run+':'+old.revision,actorId:id,choice};
  assert.equal(Q.step(back.s,cmd),back.s);
  assert.throws(()=>Q.step(back.s,{...cmd,id:'stale'}));
  assert.throws(()=>Q.step(back.s,{kind:'advance',actorId:id,choice}));
  assert.throws(()=>C.levelUp(after,choice));
  assert.equal(back.s.journal.filter(v=>v.includes(a.name+' reached level 6')).length,1);
  assert.ok(!y.panel.includes('"levelUp"'));
  return back;
}
function trialBoard(x,id,actor){
  const {T}=x;
  for(let seed=1;seed<50;seed++){
    const b=T.create({...x.s,seed,actors:{...x.s.actors,[id]:actor}},'gate');
    if(!b.pending&&T.owner(b)===id)return b;
  }
  assert.fail('No wizard turn');
}
function controller(before,after,wizard){
  const {T,C}=after,aim={action:'scorching-ray',slot:3,targets:['wolf']};
  const old=trialBoard(before,wizard,before.s.actors[wizard]);
  assert.ok(T.preview(old,aim).reason);
  const actor=after.s.actors[wizard];
  const cast=a=>{
    const b=trialBoard(after,wizard,a),preview=T.step(b,wizard,{kind:'aim',aim});
    same(preview.units[wizard].slots,a.slots);
    const paid=T.step(preview,wizard,{kind:'confirm'});
    assert.equal(paid.castId,'scorching-ray');
    assert.equal(paid.units[wizard].slots[2],a.slots[2]-1);
    return {...a,slots:[...paid.units[wizard].slots]};
  };
  const spent=cast(actor);
  same(C.shortRest(spent).slots,spent.slots);
  const rested=C.longRest(spent);
  same(rested.slots,[4,3,3]);
  assert.equal(cast(rested).slots[2],2);
  // These are intentionally detached combat boards. The actual quest writer
  // must decide whether this party can begin a second encounter.
  assert.ok(!after.Q.choices(after.s).includes('choice'));
  for(const route of ['gate','yard','quiet']){
    const intent={kind:'trail',route,choice:'safe'};
    assert.ok(after.E.reason(after.s,intent));
    assert.throws(()=>after.Q.step(after.s,{kind:'explore',actorId:'hero',area:'lane',run:after.s.run,revision:after.s.revision,intent}));
  }
  assert.throws(()=>after.Q.step(after.s,{kind:'engage',map:'gate'}));
}
console.log('SOURCE 0.23 HTML SHA-256 '+sha(html));
for(const cls of ['wizard','fighter']){
  const old=report(cls);
  for(const increase of ['str','con']){
    const a=claim(claim(runtime(old.disk),'hero',increase),'ally',increase);
    const b=claim(claim(runtime(old.disk),'ally',increase),'hero',increase);
    same(a.s.actors,b.s.actors);same(a.s.world,b.s.world);same(a.s.book,b.s.book);
    assert.equal(a.s.milestone.claimed.length,2);
    const summary=Object.values(a.s.actors).map(actor=>({
      id:actor.id,cls:actor.cls,hp:actor.hp,max:a.C.profile(actor).maxHp,dice:actor.hitDice,
      slots:actor.slots,ac:a.C.profile(actor).ac,attack:a.C.profile(actor).attack
    }));
    console.log('PASS '+cls+' hero, fighter +2 '+increase+' in either order, with cancellation, reopen and one grant per actor. '+JSON.stringify(summary));
    if(increase==='str')controller(old,a,cls==='wizard'?'hero':'ally');
    const time=a.s.world.clock;
    a.U.open('ally');a.click('rest');a.click('longRest');a.click('cancelRest');
    assert.equal(a.s.world.clock,time);
    a.click('longRest');a.click('takeLong');
    const rested=runtime(a.disk);
    assert.equal(rested.s.world.clock,time+28800);
    for(const actor of Object.values(rested.s.actors)){
      const profile=a.C.profile(actor);
      assert.equal(actor.hp,profile.maxHp);
      same(actor.slots,profile.maxSlots);
      assert.equal(actor.hitDice,6);
    }
    assert.throws(()=>a.Q.step(rested.s,{kind:'longRest'}));
  }
}
console.log('PASS newly prepared Scorching Ray available only after claim. Detached combat spent a slot once, short rest left it spent, long rest restored it and a second cast succeeded.');
console.log('PASS party rest panel cancelled without cost, then advanced 28,800 seconds once. Both sheets survived reopening.');
console.log('LIMIT after the report the live quest rejects gate, yard, quiet trail and direct encounter entry. No post-report combat was attached to the quest save.');
