'use strict';
// A temporary file tree with real, statically resolved host modules.
// Neither Node's resolver nor any production module is patched at runtime.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),stage=path.join(root,'evidence/production/spells/overnight/mystic-release/stage');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-mystic-release-'));
const at=name=>path.join(tmp,name),local=name=>require(at('campaign/'+name+'.cjs'));
function prepare(){
  process.umask(0o077);
  for(const name of ['campaign','game']){
    fs.cpSync(path.join(root,name),at(name),{recursive:true,filter:f=>
      !['mystic','character-build','dm-session40.cjs','room-session40.cjs'].includes(path.basename(f))});
  }
  for(const name of ['dm-session40','room-session40'])
    fs.symlinkSync(path.join(root,'campaign',name+'.cjs'),at('campaign/'+name+'.cjs'));
  fs.mkdirSync(at('android'));fs.copyFileSync(path.join(root,'android/AndroidManifest.xml'),at('android/AndroidManifest.xml'));
  fs.cpSync(stage,tmp,{recursive:true});
  if(process.argv.includes('--ui')||process.argv.includes('--powers'))return;
  for(const file of [
    ...['inventory','profiles','conditions','rules','wisdom','subjects'].map(k=>'production-source/house/'+k+'43.json'),
    ...['full','proximity','fittings','directions','geometry','surface'].map(k=>'production-maps/house43/'+k+'.json')]){
    const dest=at('private/campaigns/'+file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.copyFileSync(path.join(root,'private/campaigns',file),dest);
  }
  // The pinned 0.62 package supplies the original reader-9 code. Only
  // the test instance writes journals, exclusively to a new directory.
  fs.mkdirSync(at('private/zerotier44'),{recursive:true});
  fs.symlinkSync(path.join(root,'private/zerotier44/release62a'),at('private/zerotier44/release62a'));
}
function host(){
  const original=n=>require(path.join(root,'private/zerotier44/release62a/campaign',n+'.cjs'));
  const old=original('dm-house43').open(),world=original('room-house43').open(old);
  const K9=original('game-runtime').Characters.house43.creator;
  assert(!K9.classes.mystic);
  const {Characters:C}=local('game-runtime'),K=C.house43.creator,dm=local('dm-house43').open();
  assert.notEqual(dm.revision,old.revision);
  const directory=at('journals'),desktop=local('session-desktop40');
  const earlier='a'.repeat(32),width=320;
  let db=original('session-desktop40').open(directory,old,world);
  let before;
  try{
    const start=db.handle({op:'new',width,play:earlier,draft:K9.party(K9.defaults('fighter'),K9.defaults('wizard'))});
    before=db.handle({op:'choose',width,play:earlier,choice:start.actions.find(c=>c.verb==='finish').id,
      stamp:start.stamp,operation:'1'.repeat(32)});
    assert(before.pending);
  }finally{db.close()}
  const play='b'.repeat(32);
  const hero=K.defaults('mystic'),ally=K.adjust({...hero,name:'Fern',picks:{...hero.picks,'mystic-order':['faceless']}});
  const draft=K.party(hero,ally);
  db=desktop.openPlaytest(directory);
  let stamp;
  try{
    const prior=db.handle({op:'resume',play:earlier,width});
    assert.equal(prior.stamp,before.stamp);assert.deepEqual(prior.actions,before.actions);
    for(const change of [{level:3},{picks:{...hero.picks,'mystic-order':['unbound']}},{ability:K.defaults('fighter').ability}]){
      assert.throws(()=>db.handle({op:'new',width,play,draft:{...draft,...change}}));
    }
    let v=db.handle({op:'new',width,play,draft});
    for(const [n,verb] of ['ability','confirm'].entries()){
      const c=v.actions.find(item=>item.verb===verb&&item.label.includes('Exaltation')&&item.label.includes('1 psi'));
      assert(c,verb);
      v=db.handle({op:'choose',width,play,choice:c.id,operation:(n+2).toString().repeat(32),stamp:v.stamp});
    }
    stamp=v.stamp;
  }finally{db.close()}
  db=desktop.openPlaytest(directory);
  try{
    const v=db.handle({op:'resume',play,width});
    assert.equal(v.stamp,stamp);assert.equal(v.sheet.counters.find(x=>x.id==='psi').left,3);
  }finally{db.close()}
  console.log('Reader 9 pending preserved. Reader 10 native selection, validation, confirmation and reopened debit passed.');
}
function earned(){
  const {Characters:C}=local('game-runtime'),K=C.house43.creator;
  const dm=local('dm-house43').open();
  const {route,regroup}=require('./overnight-mystic-house-route.cjs');
  const w=K.defaults('wizard');w.picks['gear-pack']=['explorer'];
  const trip=route({dm},K.party(K.adjust(w),K.defaults('mystic')));
  regroup(trip);
  let state=trip.s();
  const choose=(verb,rest={})=>{
    const action=dm.view(state).actions.find(a=>a.verb===verb&&(verb!=='ability'||a.label.startsWith('Exaltation')&&a.label.includes('1 psi')));
    assert(action,verb);
    state=dm.choose(state,{head:dm.head(state),id:action.id,...rest});
  };
  assert.equal(state.play.actor,'ally');
  choose('ability');choose('confirm');
  const picks=C.house43.level(state.play.sheets.ally,2).picks;
  choose('advance',{advance:{level:2,picks}});
  assert.equal(state.play.sheets.ally.resources.psi,5);
  assert.equal(state.play.sheets.hero.level,1);
  assert.equal(state.play.awards.members.ally.level,2);
  assert.equal(state.play.awards.members.ally.queue.length,0);
  const rebuilt=local('dm-house43').open().restore(structuredClone(state),dm.head(state));
  assert.equal(rebuilt.play.sheets.ally.resources.psi,5);
  console.log('Reader 10 earned companion advance consumed once and preserved the earlier psi debit on full replay.');
}
async function run(){
  prepare();process.env.ANDND_MYSTIC10='1';
  if(process.argv.includes('--ui'))return require('./overnight-mystic-release-ui.cjs')(tmp);
  if(process.argv.includes('--powers'))return require('./overnight-mystic-release-powers.cjs')(local);
  if(process.argv.includes('--earned'))return earned();
  host();
}
run().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
