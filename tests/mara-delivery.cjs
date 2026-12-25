// Exercise Mara's shortcuts through the real controller and two-slot journal.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=['renderer','navigation','spell-data','spell-practice','characters','party','combat',
 'wolf-rules','wolf-duel','tactics-map','tactics','explore','bell-save','bell-quest','bell-ui']
 .map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;\n');
const program=new vm.Script(source+'\n;({C:Characters,P:Party,E:Explore,Q:BellQuest,S:BellSave,Bell,T:Tactics,M:TacticsMap})');
const {C,P,E,Q,S,T,M}=program.runInNewContext({});
const choose=require('./choose-turn.cjs')(T,M,(action,opts)=>({kind:'act',aim:{action,...opts}}));
function carrying(){
 let s=E.upgrade(P.upgrade(P.attach(Q.create(null,null,1832),C.create(C.defaults('fighter')))));
 const send=(kind,extra)=>s=Q.step(s,{kind,run:s.run,revision:s.revision,...extra});
 function go(kind,opts={}){
   send('explore',{area:s.world.place,actorId:opts.actorId??'hero',intent:{kind,...opts}});
   if(s.world.walk)go('arrive');
 }
 send('recruit');send('talk');send('accept');
 go('door');go('enter');go('up');go('box');go('loot',{item:'tally',actorId:'ally'});go('down');go('exit');
 return {send,go,get s(){return s}};
}
function open(s){
 const bytes={},body=JSON.stringify(s);
 bytes[S.key+'.'+s.revision%2]=JSON.stringify({body,sum:S.digest(body)});
 const localStorage={getItem:k=>bytes[k]??null,setItem:(k,v)=>{bytes[k]=v}};
 const modal={},page={localStorage,hero:{},mara:{},hud:{},modal,paused:'',story:0,
   el:id=>id==='speak'?null:{},icon:()=>'',button:(id,t)=>id+' '+t,roundBtn:()=>'',toast(){},
   stopMoving(){},cancelInput(){},panel(id,title,area,text){page.paused=id;modal.innerHTML=text}};
 const {Bell}=program.runInNewContext(page);
 Bell.boot();Bell.resume();
 return {Bell,modal,load:()=>S.load(localStorage).state};
}
test('late tally requires a present carrier and confirmation, leaving Mara’s main quest untouched',()=>{
 const r=carrying();
 r.send('talk');assert.doesNotMatch(open(r.s).modal.innerHTML,/maraTally/);
 r.send('leave');r.go('wait',{minutes:30});r.send('waitHere');r.send('talk');
 assert.doesNotMatch(open(r.s).modal.innerHTML,/maraTally/);
 r.send('leave');r.send('rejoin');r.send('talk');
 assert.throws(()=>r.go('wait',{minutes:5}),/unavailable/);
 const {Bell,modal,load}=open(r.s);
 assert.match(modal.innerHTML,/maraTally/);
 Bell.handle('maraTally');assert.match(modal.innerHTML,/confirmTally/);
 Bell.back();assert.match(modal.innerHTML,/maraTally/);
 Bell.handle('maraTally');Bell.handle('cancelTally');
 assert.equal(load().revision,r.s.revision);
 Bell.handle('maraTally');Bell.handle('confirmTally');Bell.handle('confirmTally');
 const n=load();
 assert.equal(n.scene,'dialogue');assert.equal(n.revision,r.s.revision+1);
 assert.equal(n.story,1);assert.equal(n.milestone,null);assert.equal(n.world.trust,1);
 const e=n.world.events.at(-1);
 assert.equal(e.what,'mara');assert.equal(e.actorId,'ally');
 assert.deepEqual([...e.witnesses],['hero','ally']);assert.deepEqual([...e.recipients],['mara']);
 assert.doesNotMatch(open(n).modal.innerHTML,/maraTally/);
});
test('reporting a cart delivery after the quest preserves the award and tells Mara once',()=>{
 const r=carrying();
 r.send('choice');r.go('trail',{route:'gate',choice:'safe'});r.go('engage');
 for(let i=0;i<160&&r.s.battle;i++)r.send('tactic',{actorId:T.owner(r.s.battle),intent:choose(r.s.battle)});
 assert.equal(r.s.result,'victory');r.send('ack');r.go('tower');r.go('deliver',{actorId:'ally'});
 r.go('home');r.send('talk');r.send('report');
 const {Bell,modal,load}=open(r.s);
 assert.match(modal.innerHTML,/maraTally/);
 Bell.handle('maraTally');Bell.handle('maraTally');
 const n=load();
 assert.equal(n.scene,'dialogue');assert.equal(n.story,3);assert.deepEqual(n.milestone,r.s.milestone);
 assert.equal(n.world.tally,'merchant');assert.equal(n.world.trust,1);assert.equal(n.revision,r.s.revision+1);
 assert.equal(n.world.events.filter(e=>e.what==='tell').length,1);
 assert.doesNotMatch(open(n).modal.innerHTML,/maraTally/);
});
