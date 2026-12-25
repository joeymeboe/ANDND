'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const c=n=>require(process.cwd()+'/campaign/'+n+'.cjs');
const width=390,play='b'.repeat(32),base={play,width},dm=c('dm-house43').open();
const K=c('game-runtime').Characters.house43.creator;
const {generation}=c('offline/pack/read'),engine=c('offline/sync/engine').bind(dm,generation);
const draft=K.party(K.defaults('wizard'),K.defaults('tarocchi'));
let cp=engine.entry(null,{...base,op:'new',seed:2,draft,operation:'1'.repeat(32),
 optionalRules:{v:1,values:{carry:'increased'}}}).next;
function choose(verb){
 const {stamp,view}=engine.inspect(cp),a=view.actions.find(a=>a.verb===verb);assert(a);
 cp=engine.entry(cp,{...base,op:'choose',stamp,choice:a.id,routine:0,operation:(cp.revision+2).toString(16).padStart(32,'0')}).next;
}
const id=process.cwd()+'/campaign/session-desktop40.cjs',req=require('node:module').createRequire(id),mod={};
const store={read:k=>{assert.equal(k,play);return cp},close(){}},prefs={ensure:()=>cp.prefs,close(){}};
const mocks={'./session-journal40.cjs':{open:()=>store},'./session-rule-preferences.cjs':{open:()=>prefs}};
vm.compileFunction(fs.readFileSync(id,'utf8'),['module','require','__dirname'])(mod,n=>mocks[n]??req(n),require('node:path').dirname(id));
const session=mod.exports.open(null,dm,c('room-house43').open(dm)),{zeroTier}=c('reply-limits');
const flags={graphics:true,orbit:2,routine:false};
const shell={};
vm.compileFunction(c('offline/runtime/bundle').build(),['globalThis'])(shell);
const {bytes,manifest}=c('offline/pack/index').compile();
const app=shell.HouseRuntime.install(new Uint8Array(bytes),manifest);
function check(){
 const {state,stamp}=engine.inspect(cp),before=JSON.stringify(cp),s=state.play;
 const v=session.handle({...base,op:'resume'},true,2,zeroTier);
 const peer=s.actor==='hero'?'ally':'hero',a=s.sheets[peer],m=v.companion;
 assert.deepEqual(Object.keys(m).sort(),['hp','max','role','sheet']);
 assert.equal(v.actor,s.actor);assert.equal(v.stamp,stamp);
 assert.equal(m.hp,m.sheet.hp);assert.equal(m.max,m.sheet.max);assert.equal(m.role,a.cls);
 assert.deepEqual(m.sheet.scores,a.scores);assert.equal(m.sheet.carry.mode,'increased');
 assert.equal(m.sheet.carry.limit,m.sheet.carry.base*2);
 assert(!m.sheet.effects.some(t=>/^Hand|Illusory Script|Kitty/.test(t)));
 for(const key of ['position','place','facts','journal','bag','notes','picks','members','actions','history','spells','cards'])assert(!Object.hasOwn(m.sheet,key));
 const local=app.resume(cp,width,flags);
 assert.deepEqual(local.companion,m);assert.equal(local.stamp,stamp);assert.equal(local.actor,v.actor);
 assert.equal(JSON.stringify(cp),before);
 const {companion,...rest}=v;
 console.log('joined',v.together,'pending',v.pending,'actor',v.actor,'extra bytes',Buffer.byteLength(JSON.stringify(v))-Buffer.byteLength(JSON.stringify(rest)));
 return v;
}
const first=check();assert(first.together);
choose('go');assert(check().pending);
choose('confirm');const separated=check();assert(!separated.together);
const legacy=session.handle({...base,op:'resume'},true,true,zeroTier);
assert(!legacy.companion);assert.deepEqual(legacy.actions,separated.actions);
const timed=structuredClone(engine.inspect(cp).state.play);
timed.buffs=[{target:'ally',spell:'longstrider',left:10}];
timed.members.ally.script={reader:null,until:timed.clock+3600};
const safe=c('session-powers43').describe(timed,'ally',true);
assert(safe.some(x=>x.startsWith('Longstrider')));
assert(!safe.some(x=>x.includes('Illusory Script')||x.startsWith('Hand')));
choose('switch');const switched=check();assert.equal(switched.actor,'ally');assert(!switched.together);
assert(switched.sheet.effects.some(t=>t.startsWith('Hand')));
const plain=({effects,...sheet})=>sheet;
assert.deepEqual(plain(separated.companion.sheet),plain(switched.sheet));
assert.deepEqual(plain(separated.sheet),plain(switched.companion.sheet));
app.close();session.close();
console.log('PASS opposite sheet, privacy, carry, stable stamp and immutable snapshot, desktop/worker parity');
