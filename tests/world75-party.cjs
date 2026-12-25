'use strict';
// Archived QA and disposable fixtures only. Never print a save, character,
// journal line or trace of a private adventure in a public test receipt.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const {create}=require('../game/pack-adventure66.js'),Area=require('../game/area.js');
const pack=require('../campaign/adventures/pool-road-preview/pack.json'),game=create(pack);
const fixture=require('./world75-house-fixture.cjs');
const json=JSON.stringify,clone=v=>JSON.parse(json(v));
function check(ok){if(!ok)throw Error('Party verification failed')}
function reject(fn){try{fn()}catch{return}throw Error('Invalid origin accepted')}
function replay(s){
 const raw=json(game.save(s)),out=game.restore(raw);
 check(equal(s,out)&&json(game.save(out))===raw);
 return out;
}
function backup(...states){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'party75-'));
 try{
  const store=require('../campaign/party73-sync.cjs').open(dir);
  for(const state of states){
   const world=game.save(state),looks={hero:{pick:'fixture'},ally:{pick:'fixture'}};
   const digest=Area.hash(json({world,looks})),bytes=Buffer.from(json({world,looks,digest}));
   const total=bytes.length,size=21*1024,sha=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
   for(let offset=0;offset<total;offset+=size){
    const chunk=bytes.subarray(offset,offset+size).toString('base64');
    const r=store.handle('fixture',{op:'expedition-backup',v:1,storage:'andnd.adventure.1.'+pack.id,
      run:'c'.repeat(32),sha,total,offset,chunk});
    check(r.state===(offset+size>=total?'stored':'continue'));
   }
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function synthetic(first,second='pugilist',level=3){
 const h={version:1,play:'c'.repeat(32),revision:90,head:'a'.repeat(64),digest:'0'.repeat(63)+'1',
   clock:50217,resolution:'refusal',ending:'Escaped',actor:'hero',options:{carry:'unlimited'},
   partyBuild:K.party(K.defaults(first),K.defaults(second)),sheets:{},profiles:{},members:{},loads:{},
   awards:{members:{}},owners:{},counts:{},loot:{},log:[{revision:1,rows:[{line:'Witnessed'}]}]};
 for(const [id,cls] of Object.entries({hero:first,ally:second})){
   let a=K.actor(K.defaults(cls),id);
   for(let i=2;i<=level;i++){
     const step={level:i,picks:C.house43.level(a,i).picks};
     a=C.growth.apply(a,step,{level:a.level,queue:[{level:i,actor:id,cause:'fixture'}]});
   }
   a.hp--;a.hitDice--;a.wind=0;a.surge=0;
   for(const k in a.resources)if(a.resources[k])a.resources[k]--;
   a.slots=a.slots.map(n=>Math.max(0,n-1));
   if(a.cls==='mystic'){a.triplePsi=true;a.resources.psi=3;h.options.triplePsi=true;a.ammo={bolts:7}}
   if(a.cls==='pugilist'&&level>=2){a.tripleMoxie=true;a.resources.moxie=2;a.pugilist.tempHp=4;h.options.tripleMoxie=true}
   h.sheets[id]=a;h.profiles[id]=C.profile(a);h.loads[id]={load:h.profiles[id].loadHundredths};
   h.members[id]={status:'alive',emerged:true,equipment:{},strain:0,drain:0};
   h.awards.members[id]={level,queue:[]};
 }
 return clone(h);
}
function arrival(source){
 const before=json(source),s=game.fromHouse(source);
 check(json(source)===before&&json(s.house75)===before&&s.active===source.actor&&s.areaId===pack.start);
 check(s.clock===source.clock&&s.world.time===s.clock&&!s.done.length&&!s.commands.length);
 check(equal(s.actors.find(a=>a.id===s.active).at,[99,45]));
 check(s.actors.every(a=>s.grid[a.at[1]][a.at[0]]==='.')&&new Set(s.actors.map(a=>String(a.at))).size===s.actors.length);
 for(const a of s.actors){
   const original=source.sheets[a.id],p=source.profiles[a.id];
   check(a.hp===original.hp+(source.aid?.extra[a.id]||0)&&a.name===original.name&&a.cls===original.cls&&
     a.level===original.level&&a.hitDice===original.hitDice&&equal(a.resources,original.resources)&&
     a.sheet.load===source.loads[a.id].load&&equal(a.sheet.advances,original.advances||[])&&
     equal(a.sheet.prepared,original.prepared)&&equal(a.sheet.cantrips,original.cantrips)&&
     equal(a.sheet.ammo,original.ammo||p.ammoMax)&&a.primary.id===p.primary.id);
   for(const [i,n] of original.slots.entries())check(n===(a.slots[i+1]||0));
   for(const [id,owner] of Object.entries(source.owners))if(a.id===owner)
     check((a.sheet.inventory.find(i=>i.id==='house-'+id)?.quantity||0)===source.counts[id]);
 }
 check(game.view(s).actions.some(a=>a.kind==='walk'));
 return replay(s);
}
function route(s){
 for(const id of ['e2','enter','pray','back-enter',...Array.from({length:19},(_,i)=>'leg-'+(i+1)),'fire','tale','insult'])
   s=game.act(s,id);
 check(s.mode==='combat');
 return replay(s);
}
function exercise(source){
 const s=arrival(source),next=game.act(s,'e2',{operationId:'first'});
 const step=game.view(s).actions.find(a=>a.kind==='walk'&&a.path.length===2);
 const walked=replay(game.act(s,step.id));
 check(walked.clock===s.clock+1&&equal(walked.actors.find(a=>a.id===s.active).at,step.at)&&
   equal(walked.house75,s.house75)&&equal(walked.done,s.done));
 check(equal(next,game.act(next,'e2',{operationId:'first'}))&&equal(next.house75.awards,source.awards));
 reject(()=>game.act(next,'e2',{operationId:'other'}));
 reject(()=>game.act(next,'walk:99:45',{operationId:'first'}));
 const battle=route(s),turn=game.act(battle,'end');
 check(equal(replay(turn).house75,source)&&equal(game.restore(game.save(next)),next));
 backup(s,next);
 for(const change of [x=>x.house75.clock++,x=>x.house75.log.pop(),x=>x.party[0].level++,x=>x.house75.head='f'.repeat(64),
   x=>x.seed++,x=>x.house75.version++,x=>delete x.house75,x=>x.house75.ending='Defeat',x=>x.house75.members[x.house75.actor].status='lost']){
   const bad=game.save(next);change(bad);reject(()=>game.restore(bad));
 }
 return Buffer.byteLength(json(game.save(s)));
}
function main(){
 const dm=require('../campaign/dm-house43.cjs').open();
 const engine=require('../campaign/offline/sync/engine.cjs').bind(dm,'a'.repeat(64));
 const {cp}=fixture.seed(dm,engine,null),source=clone(fixture.departure(dm,engine,cp));
 const bytes=exercise(source);
 const alternate=fixture.branch(engine,fixture.seed(dm,engine,null,'B',5).cp,'survivor');
 const one=clone(fixture.departure(dm,engine,alternate.cp)),single=arrival(one);
 check(single.active==='ally'&&single.actors.length===1&&single.initial[0].inactive);
 backup(single,replay(game.act(single,'e2')));
 const old=name=>Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname,'../private/world74/play',name+'.json'))))
   .find(([k])=>k.startsWith('andnd.adventure.1.'+pack.id+'.run.1.')&&!k.endsWith('.previous'))[1];
 const prior=game.restore(JSON.parse(old('old')).world);
 check(json(game.save(prior))===json(JSON.parse(old('old')).world)&&
   json(game.save(game.act(prior,'e2')))===json(JSON.parse(old('old-ismark')).world));
 for(const cls of Object.keys(K.classes))arrival(synthetic(cls,cls==='pugilist'?'wizard':'pugilist'));
 const veterans=synthetic('mystic','pugilist',5),entered=arrival(veterans);
 for(const state of [entered,replay(game.act(entered,'e2'))]){
   const [m,p]=state.actors;
   check(m.cls==='mystic'&&p.cls==='pugilist'&&m.sheet.limits.psi===81&&p.sheet.limits.moxie===9&&
     m.resources.psi===3&&p.resources.moxie===2&&equal(state.house75.awards,veterans.awards));
   for(const a of state.actors){
     check(a.level===5&&a.sheet.rules.triplePsi&&a.sheet.rules.tripleMoxie&&
       equal(a.sheet.advances.map(step=>step.level),[2,3,4,5])&&
       equal(a.sheet.advances,veterans.sheets[a.id].advances));
   }
 }
 const h=synthetic('mystic');h.owners={thing:'hero',empty:'ally'};h.counts={thing:4,empty:0};
 h.loot={thing:{name:'Recovered item',weightHundredths:2},empty:{name:'Spent item',weightHundredths:null}};
 h.loads.hero.load+=8;h.lastLong=h.clock-20;
 const duo=arrival(h);
 check(duo.actors[1].tempHp===4&&duo.actors[0].sheet.ammo.bolts===7);
 check(!game.view(duo).actions.some(a=>a.id==='rest:long'));
 let battle=route(arrival(synthetic('mystic')));
 battle=replay(game.act(battle,'pug-dash-moxie'));
 check(battle.actors[1].resources.moxie===1);
 battle=game.act(battle,'end');
 battle=replay(game.act(battle,'psi:blast:2:foe'));
 check(battle.actors[0].resources.psi===1&&battle.actors[1].resources.moxie===1);
 const given=replay(game.act(duo,'give:house-thing'));
 check(given.actors[1].sheet.inventory.some(i=>i.id==='house-thing'&&i.owner==='ally'&&i.quantity===4));
 const rest=replay(game.act(duo,'rest:short'));
 check(rest.actors[0].resources.psi===3&&rest.actors[1].resources.moxie===rest.actors[1].sheet.limits.moxie);
 const kit=synthetic('fighter','wizard',1);kit.members.hero.equipment.torch=3;
 const fighter=arrival(kit);
 check(!fighter.actors[0].wind&&!fighter.actors[0].surge&&fighter.actors[0].sheet.inventory.flatMap(i=>i.contents||[]).find(i=>i.type==='torch').quantity===3);
 check(!game.act(fighter,'rest:short').actors[0].surge);
 const enhanced=synthetic('wizard','fighter');
 enhanced.aid={extra:{hero:2},sources:[{rank:2,target:'hero',until:enhanced.clock+3}]};
 enhanced.buffs=[{target:'hero',spell:'longstrider',left:2},{target:'hero',spell:'false-life',hp:4,left:2}];
 const enchanted=arrival(enhanced),normal=replay(game.act(enchanted,'rest:short'));
 check(enchanted.actors[0].tempHp===4&&!normal.actors[0].tempHp&&normal.actors[0].speed===enchanted.actors[0].speed-10&&
   normal.actors[0].maxHp===enchanted.actors[0].maxHp-5&&normal.actors[0].hp===enchanted.actors[0].hp-5);
 const exhausted=synthetic('pugilist','wizard',4),pug=exhausted.sheets.hero;
 const fullMaxHp=exhausted.profiles.hero.maxHp;
 C.creator2.setFatigue(pug,4);exhausted.members.hero.exhaustion=4;
 exhausted.profiles.hero=clone({...C.profile(pug),fullMaxHp});
 const tired=arrival(exhausted),slept=replay(game.act(tired,'rest:long'));
 check(slept.actors[0].maxHp===fullMaxHp&&slept.actors[0].pugilist.exhaustion===3);
 const gear=synthetic('mystic');
 gear.sheets.hero.loadout={readyWeapon:'crossbow'};
 gear.profiles.hero=clone(C.profile(gear.sheets.hero));
 const armed=arrival(gear).actors[0];
 check(armed.sheet.inventory.find(i=>i.type==='crossbow').equipped&&
   !armed.sheet.inventory.find(i=>i.type==='spear').equipped&&armed.primary.id==='crossbow');
 const solo=synthetic('fighter','wizard');solo.members.hero.status='lost';solo.actor='ally';solo.ending='One survivor';
 const survivor=arrival(solo);
 check(survivor.actors.length===1&&survivor.initial[0].inactive&&!game.view(survivor).actions.some(a=>a.kind==='switch'));
 exercise(solo);
 const weak=clone(solo);weak.sheets.ally.hp=0;reject(()=>game.fromHouse(weak));
 const pending=clone(h);pending.awards.members.hero.queue.push({level:4});reject(()=>game.fromHouse(pending));
 reject(()=>create(require('../campaign/compiler64/control.json')).fromHouse(h));
 console.log('World75 party · archived QA upgrade, all '+Object.keys(K.classes).length+' classes, solo ally, combat, replay, backup, legacy controls passed · QA world bytes '+bytes);
}
main();
