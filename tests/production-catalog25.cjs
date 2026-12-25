// Verify coverage against enabled IDs, independently of the tree statuses.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const read=p=>fs.readFileSync(p,'utf8'),report=p=>read('evidence/production/'+p);
const edition=process.argv.includes('--release27')?'27':process.argv.includes('--release26')?'26':'25';
const current=edition!=='25',routes=edition==='27'?'31':'30';
const game=require('./pinned-android-html.cjs')('0.'+edition),hash=crypto.createHash('sha256').update(game).digest('hex');
for(const path of ['31/signed',routes+'/primary',routes+'/recovery','03/casting',current?'26/contrast':'26/board'].map(id=>id+edition+'.log'))
 assert(report(path).includes(hash),path);
const actions=report('10/actions.log'),linked=report('10/state.log');
const names=new Set();
for(const m of actions.matchAll(/^PASS (?:public board|synthetic class) action IDs (\d+) (.+)$/gm)){
 const ids=m[2].trim().split(' ');
 assert.equal(ids.length,+m[1]);for(const id of ids)names.add(id);
}
assert.equal(names.size,44);
for(const term of ['surprise','missile shield','counterspell','pickup','fall','silence'])
 assert(linked.toLowerCase().includes(term),term);
assert.match(linked,/\d+ authority and replay refusals/);
const recent=report('03/interrupts'+edition+'.log')+report('26/board25.log');
for(const term of ['free pickup','Feather Fall','Counterspell','Shield','duplicate refusal','forged reaction slots'])
 assert(recent.includes(term),term);
for(const id of ['pick-up','counterspell','missile-shield','feather-fall'])names.add(id);
const direct=report('03/mixed'+edition+'.log');
assert.match(direct,/hero end /);assert.match(direct,/verified commands/);names.add('end');
// Use only the pinned package for this release. A later edit to the
// development checkout must not change the recorded catalog.
const modules=game.split('\n;\n');
function section(parts,index,marker){
 const content=parts[index],start=content.indexOf(marker);
 assert(start>=0,marker);
 return content.slice(start);
}
const source=section(modules,18,'function createTactics');
const programmed=new Set([...source.slice(source.indexOf(' function actions('),source.indexOf(' function preview(')).matchAll(/add\('([a-z-]+)'/g)].map(m=>m[1]));
for(const id of ['dash','disengage','dodge'])programmed.add(id);
const reactions=[...source.matchAll(/pending=\{kind:'([a-z-]+)'/g)].map(m=>m[1]);
const spells=[...section(modules,1,'const SpellData = [').matchAll(/id: '([a-z-]+)'/g)].map(m=>m[1]);
assert.equal(spells.length,13);
const cast=report('03/casting'+edition+'.log');
for(const id of spells.concat(['pack-lantern-1-gleam'])){
 if(!['counterspell','shield','feather-fall','mage-hand'].includes(id))assert(cast.includes('PASS '+id+' levels'),id);
}
assert.match(report('03/hand25.log'),/30 ft legal, 35 ft/);
assert.match(report('03/focus25.log'),/concentration success and failure/);
assert.match(report('03/fatigue25.log'),/medicine used both dice/);
assert.match(report('03/regression25.tap'),/# fail 0/);
assert.match(report('32/story'+edition+'.log'),/PASS pugilist story/);
if(current){
 const ref=require('./pinned-android-html.cjs')('0.25');
 const prior=ref.split('\n;\n');
 for(const [index,marker] of [[1,'const SpellData = ['],[18,'function createTactics'],[2,'const SpellPractice'],[37,'const DMTactics=']]){
   assert(section(prior,index,marker)===section(modules,index,marker),marker);
 }
 assert.match(report(routes+'/recovery'+edition+'.log'),/withdrawal, cold re-entry/);
 assert.match(report('16/boundaries26.log'),/Confirmed shield exactly once/);
 assert.match(report('06/camp'+edition+'.log'),/12 s combat/);
 assert.match(report('28/reader'+edition+'.log'),/two-die shared skill check/);
}
const enabled=new Set([...programmed,...reactions,...spells,'pack-lantern-1-gleam','close','passage','walk','take','engage']);
assert.deepEqual(enabled,names);
console.log('Game SHA-256',hash);
console.log('PASS',names.size,'distinct supported IDs, including 13 spell entries, one pack spell, out-of-turn prompts and public map commands.');
console.log('PASS every enabled ID has evidence, with paired replay and refusals for typed controls and separate coverage for direct End Turn.');
console.log([...names].sort().join(' '));
console.log('Scope is the finite public catalog. No claim for alternate clubs, unimplemented levels, arbitrary source abilities or real-device accessibility.');
