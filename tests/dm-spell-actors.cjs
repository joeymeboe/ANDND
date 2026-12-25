'use strict';
// Disposable actors for rules acceptance only. Keep campaign awards unchanged.
const assert=require('node:assert/strict');
const L=require('../campaign/dm-spell-lists.cjs');
const A=require('../campaign/spell-access.cjs');
const Prep=require('../campaign/spell-preparation.cjs');
const P=require('../game/spell-progression.js');
const K=require('../campaign/spell-known.cjs');
const lib=require('./spell-source-join.cjs');
const books=require('../campaign/dm-spell-sources.json').sources.filter(s=>s.edition==='2014').map(s=>s.id);
const mods={wis:4,int:4,cha:4,con:2};
const cold=x=>JSON.parse(JSON.stringify(x));
function cleric(actor,level,id){
  const h={actor,cls:'cleric',level,books};
  const rights=L.lists(lib,h);
  const view=L.view(lib,h);
  const pool=rights.options.filter(x=>lib.lookup(x).level>0);
  const cantrips=rights.options.filter(x=>!lib.lookup(x).level).slice(0,3+Number(level>=4)+Number(level>=10));
  const prepared=[id,...pool.filter(x=>x!==id)].slice(0,level+mods.wis);
  const s=Prep.create(view,{actor,cls:h.cls,level,mods,cantrips},{prepared});
  const a=A.derive(lib,Prep.input(view,cold(s)));
  assert.equal(a.actor,actor);
  return a;
}
function ordinary(){
  const counts={};let checks=0;
  for(const actor of ['hero','ally']){
    for(const [cls,mins] of Object.entries({cleric:[1,1,3,5,7,9,11,13],wizard:[1,1,3,5,7,9,11,13],
      druid:[1,1,3,5,7,9,11,13],sorcerer:[1,1,3,5,7,9,11,13],bard:[1,1,3,5,7,9,11,13],
      warlock:[1,1,3,5,7,9,11,13],paladin:[0,2,5,9,13,17],ranger:[0,2,5,9,13,17],
      artificer:[1,1,5,9,13,17],fighter:[3,3,7,13,19],rogue:[3,3,7,13,19]})){
      const sub={fighter:'subclass-phb-fighter-eldritch-knight',rogue:'subclass-phb-rogue-arcane-trickster'}[cls];
      for(const [rank,at] of mins.entries()){
        if(!at)continue;
        const h={actor,cls,subclass:sub,level:at,books};
        const list=level=>L.lists(lib,{...h,level}).options.filter(id=>lib.lookup(id).level===rank);
        const options=list(at);
        assert(options.length);
        if(at>1)assert.deepEqual(list(at-1),[]);
        const path=sub?.replace(/^subclass-phb-(fighter|rogue)-/,'');
        const p=P.profile({edition:lib.edition,actor,cls,level:at,mods,subclass:path});
        if(rank===0)assert(p.ability);
        else if(cls==='warlock'&&rank>=6){
          assert(p.arcanum.includes(rank));
          const funded=A.derive(lib,{actor,cls,level:at,mods,arcanum:{[rank]:options[0]}});
          const grants=A.funding(funded,options[0]);
          assert.deepEqual(grants.map(g=>g.pool),['arcanum-'+rank]);
          assert.deepEqual(A.funding(A.spend(funded,grants[0]),options[0]),[]);
          assert.throws(()=>A.derive(lib,{actor,cls,level:at-1,mods,arcanum:{[rank]:options[0]}}));
        }else assert(Object.values(p.pools).some(r=>r.rank===rank));
        (counts[cls]??={})[rank]=[at,options.length];checks++;
      }
    }
    const h={actor,level:3,cls:'warlock',subclass:'subclass-phb-warlock-fiend'};
    assert(L.lists(lib,h).options.includes('burning-hands'));
    assert(!L.lists(lib,{...h,subclass:null}).options.includes('burning-hands'));
    let hist=K.start(lib,{actor,cls:'warlock',subclass:'fiend'});
    const v=L.view(lib,h);
    const step={level:1,cantrips:['eldritch-blast','mage-hand'],learn:['burning-hands','hex']};
    hist=K.advance(v,hist,step);
    hist=K.advance(v,hist,{level:2,learn:['command'],cantrips:[],swap:{from:'burning-hands',to:'armor-of-agathys'}});
    assert.deepEqual(K.replay(v,cold(hist)).learned,['armor-of-agathys','hex','command']);
    assert.throws(()=>K.replay(L.view(lib,{...h,subclass:null}),hist));
    const wiz={actor,cls:'wizard',level:2,books:['egw'],subclass:'subclass-egw-wizard-chronurgy'};
    L.wizardCheck(lib,wiz,[['shield'],['gift-of-alacrity']],[]);
    assert.throws(()=>L.wizardCheck(lib,wiz,[['gift-of-alacrity'],['shield']],[]));
    assert.throws(()=>L.wizardCheck(lib,{...wiz,subclass:null},[['shield'],['gift-of-alacrity']],[]));
    assert(!L.lists(lib,{...wiz,subclass:null}).options.includes('silvery-barbs'));
    const d={actor,cls:'druid',level:5,books:['tce']};
    for(const id of ['revivify','summon-beast']){
      assert(!L.lists(lib,d).options.includes(id));
      assert(L.lists(lib,{...d,optional:true}).options.includes(id));
    }
    const c={actor,cls:'cleric',subclass:'subclass-phb-cleric-life',level:1};
    const always=L.lists(lib,c).always;
    assert.deepEqual(always,['bless','cure-wounds']);
    const chosen=['command','detect-magic','guiding-bolt','healing-word','sanctuary'];
    const st=Prep.create(lib,{...c,mods,always},{prepared:chosen});
    const a=A.derive(lib,Prep.input(lib,cold(st)));
    assert.deepEqual(a.lists.always,always);
    assert(A.funding(a,'cure-wounds').length);
    assert.throws(()=>L.lists(lib,{...c,cls:'wizard'}));
    for(const [spell,l] of [['death-ward',7],['greater-restoration',9],['flame-strike',9]]){
      assert.throws(()=>cleric(actor,l-1,spell));
      assert(A.funding(cleric(actor,l,spell),spell).some(x=>x.rank===(l+1)/2));
    }
  }
  return {checks,counts};
}
if(require.main===module)console.log(JSON.stringify(ordinary()));
module.exports={cleric,ordinary,books,mods};
