// Compare desktop checks with the released public controller in an isolated VM.
// No UI, disk-backed save, real build draft or campaign input is used.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
const html=process.env.GAME_HTML?fs.readFileSync(process.env.GAME_HTML,'utf8'):require('./pinned-android-html.cjs')('0.26');
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const digest=sha(html);
assert.equal(digest,'5096605e66acb595e551941991614bcc540e8a0444eddae27cfbf3222ec65d88');
// The working game can advance while the released controller stays fixed.
// Match each 0.26 input by its frozen digest, including any superseded source.
const hashes=new Set(html.split('\n;\n').map(sha));
const inputs=[...read('evidence/production/02/isolated26.log').matchAll(/^SHA-256 (game\/[-a-z]+\.js) (\w+)$/gm)];
assert.equal(inputs.length,16);
for(const [,name,sum] of inputs){
  if(hashes.has(sum))continue;
  const src=read(name);
  assert(sha(src)===sum&&html.includes(src),name+' unavailable in release');
}
const segment=(start,end)=>{
  const a=html.indexOf(start),b=html.indexOf(end,a);
  assert(a>=0&&b>a);
  return html.slice(a,b);
};
const program=new vm.Script(segment('const SpellData = [','const CharacterUI=')+'\n;'+segment('const Area=(()=>{','const AreaDM=')+
  '\n;({M:TacticsMap,C:Characters,Q:BellQuest,P:Party,E:Explore,T:Tactics,S:BellSave,L:PartyLedger,R:DMRules})');
const fresh=()=>program.runInNewContext({window:{},hero:{},game:{steps:[]},story:0,paused:'',TextEncoder});
const {C,Q,P,E,T,S,L,M,R}=fresh();
const {Characters}=require('../campaign/game-runtime.cjs');
const {createRules}=require('../campaign/production-rules.cjs');
const rules=createRules(Characters);
const copy=x=>JSON.parse(JSON.stringify(x));
const equal=(x,y)=>assert.deepEqual(copy(x),copy(y));
const choose=require('./choose-turn.cjs')(T,M,(action,fields={})=>({kind:'act',aim:{action,...fields}}));
const spec={id:'bell',revision:1,level:5,classes:['wizard','fighter'],capacity:2,packs:[]};
const actor=L.actor(spec,C.defaults('wizard'));
let state=E.upgrade(P.upgrade(P.attach(Q.create({story:0},null,3),actor)));
const rows=new Map(),disk={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)};
let head=S.save(disk,null,copy(state)),checks=0,refused=0,reopens=0;
const command=(kind,more)=>({kind,run:state.run,revision:state.revision,encounter:state.encounter,...more});
function send(kind,more={}){
  const cmd=command(kind,more);
  state=Q.step(state,cmd);
  head=S.save(disk,head,copy(state));
  equal(S.load(disk).state,state);
  equal(Q.step(state,cmd),state);
}
function deny(kind,more){
  const old=copy(state),stored=[...rows];
  assert.throws(()=>Q.step(state,command(kind,more)));
  equal(state,old);assert.deepEqual([...rows],stored);
  refused++;
}
function walk(kind,extra={}){
  send('explore',{actorId:'hero',area:state.world.place,intent:{kind,...extra}});
  if(state.world.walk)walk('arrive');
}
function compare(id,level,kit){
  const a=copy(state.actors[id]),sheet=rules.sheet(a),actual=C.profile(a);
  assert.equal(a.kit,kit);assert.equal(a.level,level);assert.equal(a.id,id);
  assert.equal(a.background,'Traveler');
  const skills=['Perception','Survival',...a.skills],saves=id==='hero'?['int','wis']:['str','con'];
  assert.equal(sheet.saveBonus,Number(kit==='cloak'));
  assert.equal(sheet.stealthDisadvantage,id==='ally');
  const mod=k=>Math.floor((a.scores[k]-10)/2);
  function trial(request,bonus,disadvantage=false){
    const faces=disadvantage?[14,8]:[11],chosen=disadvantage?8:11;
    const out=rules.compare(a,request,faces);
    equal(R.resolve(R.fromCharacter(C,a),request,faces),out);
    assert.equal(out.modifier,bonus);
    assert.equal(out.selected,chosen);
    assert.equal(out.total,chosen+bonus);
    assert.equal(out.success,chosen+bonus>=request.dc);
    checks++;
  }
  for(const ability of ['str','dex','con','int','wis','cha']){
    const value=mod(ability)+(saves.includes(ability)?3:0)+Number(kit==='cloak');
    assert.equal(actual.saves[ability],value);
    trial({kind:'save',ability,dc:13},value);
  }
  for(const [skill,ability] of Object.entries(R.skills)){
    const value=mod(ability)+(skills.includes(skill)?3:0);
    assert.equal(actual.skills[skill],value);
    trial({kind:'skill',ability,skill,dc:13},value,skill==='Stealth'&&id==='ally');
  }
  return actual;
}
function checkpoint(level,kit='cloak',other='great'){
  const cold=fresh().S.load(disk);
  assert(!cold.recovered);equal(cold.state,state);
  state=cold.state;head=cold;reopens++;
  return [compare('hero',level,kit),compare('ally',level,other)];
}
console.log('Game SHA-256',digest);
send('recruit');
const [base,shield]=checkpoint(5,'focus','guard');
deny('equip',{actorId:'hero',kit:'great'});
deny('equip',{actorId:'ally',kit:'cloak'});
send('equip',{actorId:'hero',kit:'cloak'});
send('equip',{actorId:'ally',kit:'great'});
const [protectedMage,heavy]=checkpoint(5);
for(const key of Object.keys(base.saves)){
  assert.equal(protectedMage.saves[key],base.saves[key]+1);
  assert.equal(heavy.saves[key],shield.saves[key]);
}
send('talk');send('insight',{actorId:'ally'});
const insight=state.insight;
assert.equal(insight.actorId,'ally');assert.equal(insight.dc,12);
const confirmed=rules.compare(copy(state.actors.ally),{kind:'skill',ability:'wis',skill:'Insight',dc:12},[insight.die]);
equal([insight.bonus,insight.total,insight.passed],[confirmed.modifier,confirmed.total,confirmed.success]);
deny('insight',{actorId:'hero'});
send('accept');send('choice');walk('trail',{route:'gate',choice:'safe'});walk('engage');
deny('equip',{actorId:'hero',kit:'wand'});
for(const id of ['hero','ally']){
  const profile=state.battle.units[id].profile;
  equal(profile.saves,C.profile(state.actors[id]).saves);
  equal(profile.skills,C.profile(state.actors[id]).skills);
}
for(let i=0;state.battle&&i<100;i++)
  send('tactic',{actorId:T.owner(state.battle),intent:choose(state.battle)});
assert.equal(state.result,'victory');
send('ack');walk('tower');walk('home');send('talk');send('report');send('leave');
checkpoint(5);
const before=state.actors.ally.scores.str;
send('advance',{actorId:'hero'});
send('advance',{actorId:'ally',choice:'str'});
deny('advance',{actorId:'hero'});deny('advance',{actorId:'ally',choice:'con'});
assert.equal(state.actors.ally.scores.str,before+2);
checkpoint(6);
send('shortRest');checkpoint(6);
assert.equal(checks,240);
console.log('PASS 16 recorded runtime inputs match the approved HTML. Independent modifiers agree at recruit, equipped, returned, advanced and short-rest boundaries.');
console.log('PASS',checks,'save and skill outcomes, both gear changes, confirmed companion Insight, combat profiles, milestone 5 to 6,',reopens,'cold reopens and',refused,'refusals.');
