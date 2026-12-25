'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-orders-'));
const evidence=path.join(root,'evidence/production/spells/overnight/mystic-more');
const at=f=>path.join(tmp,f),local=name=>require(at('campaign/'+name+'.cjs'));
function setup(){
  assert.equal(process.env.ANDND_MYSTIC10,'1');
  for(const name of ['campaign','game'])fs.cpSync(path.join(root,name),at(name),
    {recursive:true,filter:f=>!['mystic','character-build'].includes(path.basename(f))});
  fs.cpSync(path.join(evidence,'stage'),tmp,{recursive:true});
  fs.mkdirSync(at('android'));fs.copyFileSync(path.join(root,'android/AndroidManifest.xml'),at('android/AndroidManifest.xml'));
}
function compare(){
  const {Characters:C,CreatorCasting43:casting}=local('game-runtime'),K=C.house43.creator;
  const H=local('mystic10/powers-rules'),E=local('dm-house-events43'),B=local('dm-house-battle43');
  const ref=require('../campaign/mystic/more-starters.cjs');
  const pos=x=>[1,x,0],cells=[0,1].map(i=>({at:pos(i),neighbors:[pos(1-i)]}));
  local('room-geometry43').load=()=>({places:{lab:{status:'measured',cells}}});
  const foe={hp:100,dex:0,ac:12,label:'Training opponent',immune:[],resist:['psychic']};
  function options(s,p=foe){
    const out=[];
    B.options(s,p,(op,cmd)=>{if(cmd.action==='mystic')out.push(cmd)});
    return out;
  }
  const states={};
  const seed=K.defaults('mystic');
  const menu=K.options(seed).fields.find(x=>x.id==='mystic-order').options;
  assert.equal(Object.keys(menu).length,10);
  const author=ref.author();
  let n=0;
  for(const [id,spec] of Object.entries(ref.opts)){
    if(spec.hold){
      assert(!Object.hasOwn(menu,id));
      assert.throws(()=>K.actor({...seed,picks:{...seed.picks,'mystic-order':[id]}}));
      continue;
    }
    const k=n++%2?'hero':'ally',other=K.defaults('fighter');
    const d=H.starter(C,'Jay',{order:id,discipline:id==='wu-jen'?'psychic-assault':'psionic-restoration'});
    const partyBuild=k==='hero'?K.party(d,other):K.party(other,d);
    H.party(C,partyBuild);
    const s=E.start({inventory:{entry:'lab'}},{play:'c'.repeat(32),seed:12,partyBuild});
    s.actor=k;s.members[k].position=pos(0);s.members[k].light={kind:'test',until:600};
    let a=s.sheets[k];
    const expected=ref.starter(author,id,k).row;
    assert.equal(a.subclass,id);
    assert.deepEqual(a.inventory,expected.actor.inventory);
    assert.deepEqual(C.profile(a).trained,expected.profile.trained);
    assert.equal(C.profile(a).ac,expected.profile.ac);
    if(id==='ascetic')assert.equal(C.profile(a).ac,15);
    const known=C.profile(a).mystic.learning;
    assert.equal(new Set(known.disciplines).size,known.disciplines.length);
    if(id==='ascetic')assert.equal(known.origins[0].via,'fixed');
    if(id==='immortal')assert.equal(a.hp,11);
    const forged=structuredClone(d);forged.picks['mystic-bonus']=['exp-mastery-of-time'];
    assert.throws(()=>K.actor(forged,k));
    a.resources.psi--;
    for(const level of [2,3]){
      const step={level,picks:C.house43.level(a,level).picks},member=s.awards.members[k];
      assert.throws(()=>C.growth.apply(a,step,member));
      member.queue.push({level,cause:'earned-'+level});H.choices(C,s,step);
      a=s.sheets[k]=C.growth.apply(a,step,member);
      local('dm-house-awards43').accept(s.awards,k,step);
    }
    assert.equal(a.resources.psi,13);assert.throws(()=>C.house43.level(a,4));
    const f=s.fight={party:[k],slot:'test',place:'lab',origins:[pos(1)],hp:[100]};
    B.create(s,f,foe);f.index=f.order.indexOf(k);
    B.advance(s,f,foe,null,[]);
    assert(options(s).some(o=>o.mode==='energy-beam'));
    states[id]=s;
  }
  const s=states.immortal,k=s.actor;
  assert.equal(s.buffs[0].hp,3);
  assert.equal(B.hurt(s,k,2,'fire',[]),0);
  assert.equal(s.buffs[0].hp,1);
  const board={units:{[k]:{id:k,profile:C.profile(s.sheets[k])}}};
  casting.resume(board,{members:[k],actors:s.sheets,buffs:s.buffs});
  assert.equal(casting.absorb(board.units[k],3),1);
  assert.throws(()=>casting.resume(structuredClone(board),{members:[k],actors:s.sheets,buffs:[{...s.buffs[0],hp:4}]}));
  const w=states['wu-jen'],menu1=options(w),plain={...foe,resist:[]};
  assert.deepEqual(menu1,options(w,plain));
  assert(!menu1.some(x=>x.attune&&(!x.cost||x.cost>=3||x.recover)));
  const cmd=menu1.find(c=>c.mode==='psionic-blast'&&c.cost===2&&c.attune);
  assert(cmd);
  const run=(p,attune=true)=>{
    const shot=structuredClone(w),{attune:_,...ordinary}=cmd;
    B.advance(shot,shot.fight,p,attune?cmd:ordinary,[]);
    return [shot.sheets[shot.actor].resources.psi,100-shot.fight.hp[0]];
  };
  const [paid,full]=run(foe);
  assert.equal(paid,10);assert(full>0);
  assert.deepEqual(run(plain),[11,full]);assert.deepEqual(run(foe,false),[11,Math.floor(full/2)]);
  assert.deepEqual(run({...foe,immune:['psychic']}),[11,0]);
  console.log('Seven additional Orders, two excluded, native earned-queue gates, room options, Resilience and conditional Attunement passed.');
}
async function run(){
  setup();
  if(process.argv.includes('--ui'))return require('./overnight-mystic-more-ui.cjs')(tmp);
  compare();
}
run().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
