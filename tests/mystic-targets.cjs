'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const load=p=>require(path.resolve(p+'.cjs'));
function route(seed=7){
 const C=load('campaign/game-runtime').Characters,K=C.house43.creator;
 const rogue=K.defaults('rogue');rogue.picks['bg-tool-replacement']=['smith'];
 const mystic=K.adjust({...K.defaults('mystic'),origin:'Elf',picks:{
  'mystic-order':['faceless'],'mystic-bonus':['exp-mastery-of-stars'],'mystic-disciplines':['exp-mastery-of-life-and-death']}});
 const f=load('tools/architecture_audit/code/journey54').fixture({seed,partyBuild:K.party(rogue,mystic)});
 const go=id=>f.reach('mine-'+id);
 f.train();go('den-patrol-sneak');go('den-vault-pick');assert(f.state.play.journey.flags.unlocked);
 go('powder');load('tools/architecture_audit/code/route54').resolve(f);
 go('cistern');go('cistern-dies-salvage');
 for(const step of ['fill5','pour5','empty3','pour5','fill5','pour5','place5'])go('cistern-basin-'+step);
 go('smith');
 go('smith-construct-signal');
 for(let i=0;f.state.play.actor!=='ally'&&i<6;i++)f.act(f.offers().find(v=>['end','decline'].includes(v.target?.action)));
 assert.equal(f.state.play.actor,'ally');return f;
}
// The reviewed Mine binding supplies one animated armor and a variable
// number of Small animated objects. The encounter is reached through play.
const f=route(),{dm,state}=f,base=state.play;
const B=load('campaign/dm-house-battle43'),T=load('campaign/encounter-turns'),E=load('campaign/dm-house-events43');
const catalog=load('campaign/shared-world/index').catalog(),id=base.fight.id,p=catalog.profiles[id];
const roster=catalog.encounters[id].roster;
assert.equal(roster[0].cls,'armor');assert(roster.slice(1).every(v=>v.cls==='tool'&&v.flying));
assert.deepEqual(roster.slice(0,2).map(q=>[q.ac,Math.floor((q.dex-10)/2)]),[[18,0],[16,2]]);
const options=s=>{const out=[];B.options(s,p,(_,c)=>{if(c.action==='mystic')out.push(c)});return out};
const choice=(s,mode,index)=>options(s).find(v=>v.mode===mode&&v.key===index);
const act=(s,c)=>{
 const out=[];B.advance(s,s.fight,p,c,out,()=>{});return out.map(v=>v.line).join('\n');
};
const make=()=>structuredClone(base);
const pos='exp-energy-burst-positive',neg='exp-energy-burst-negative',mote='exp-astral-mote',flare='exp-solar-flare';
for(const mode of [pos,neg]){
 const s=make();
 s.fight.hp[1]-=7;
 assert(!choice(s,mode,2));assert(!choice(s,mode,4));
 const hp=[...s.fight.hp],before=s.sheets.ally.resources.psi;
 const line=act(s,choice(s,mode,0));
 assert.deepEqual(s.fight.hp,hp);assert.equal(s.sheets.ally.resources.psi,before-5);
 assert(!line.includes(roster[0].name)&&!line.includes(roster[1].name));
}
const flareCase=make();
const text=act(flareCase,choice(flareCase,flare,1));
assert(text.includes(roster[0].name+' · DEX 13 vs DC 15'));
assert(text.includes(roster[1].name+' · DEX 16 vs DC 15'));
assert.deepEqual(flareCase.fight.hp.slice(0,2),[10,14]);
// At this range two points of cover apply. A total of 18 hits the tool
// and would miss against the leader's AC. Retain the actual dice source.
const target=make(),i=2;
assert.equal(T.cover(target,'ally',i),2);
assert(T.disadvantaged(target,'ally',i,null));
for(let n=0;n<1024;n++){
 const probe={...target,dice:n};
 if(Math.min(E.die(probe),E.die(probe))===11){target.dice=n;break}
}
const immune=structuredClone(target);immune.fight.profiles[i].immune=['radiant'];
assert.match(act(target,choice(target,mote,i)),/Attack 11 \+ 7 = 18/);
assert(target.fight.hp[i]<base.fight.hp[i]);
act(immune,choice(immune,mote,i));assert.deepEqual(immune.fight.hp,base.fight.hp);
const bad=make();
delete bad.fight.profiles[i].ac;delete bad.fight.profiles[i].dex;
assert(!choice(bad,mote,i));assert(!choice(bad,flare,i));assert(choice(bad,flare,1));
console.log('PASS forge · AC, cover, individual DEX and half damage, immunity, both bursts, missing defenses');
const cmd=(reader,s,a)=>reader.choose(s,{head:reader.head(s),id:a.id});
const find=(r,s,op)=>r.scene(s).actions.find(v=>v.op===op);
dm.withPriorTargets(old=>{
 const offer=old.scene(state).actions.find(a=>a.target?.mode===neg&&a.target.key===2);
 assert(!f.offers().some(v=>v.id===offer.id));
 assert.throws(()=>cmd(dm,state,offer));
 const pending=cmd(old,state,offer);
 const confirm=find(old,pending,'confirm'),done=cmd(old,pending,confirm);
 const restored=dm.restore(structuredClone(done),old.head(done));
 assert.deepEqual(restored,done);
 assert.deepEqual(dm.scene(pending).actions.map(v=>v.op),['cancel']);
 assert.throws(()=>cmd(dm,pending,confirm));
 const cancelled=cmd(dm,pending,find(dm,pending,'cancel'));
 assert.deepEqual(cancelled.play.fight,state.play.fight);
 assert.deepEqual(cancelled.play.sheets,state.play.sheets);
});
f.act(f.offers().find(a=>a.target?.mode===flare&&a.target.key===1));
assert.equal(f.state.play.history.at(-1).rosterTargets,1);
assert.deepEqual(f.state.play.fight.hp.slice(0,2),[10,14]);
f.resume();
console.log('PASS companion activation, old center recovery, rejection and cancellation, current cold restore');
