'use strict';
const assert=require('node:assert/strict'),L=require('../campaign/dm-spell-learning.cjs');
const lib=require('./spell-source-join.cjs'),{funding}=require('../campaign/spell-access.cjs');
const cold=v=>JSON.parse(JSON.stringify(v));
const mods={int:4,cha:3,wis:2};
const paths=[
  ['fighter','phb-fighter-eldritch-knight',13,3],
  ['rogue','phb-rogue-arcane-trickster',13,4],
  ['ranger','xge-ranger-gloom-stalker',16,0],
  ['sorcerer','tce-sorcerer-clockwork-soul',25,6],
  ['warlock','phb-warlock-fiend',15,4],
  ['bard','phb-bard-lore',24,4]
];
function pick(p,overrides={}){
  const learn=p.school.slice(0,p.newCount);
  if(p.free)learn[learn.length-1]=p.any.find(id=>!p.school.includes(id));
  const step={level:p.level,cantrips:p.cantripOptions.slice(0,p.cantripCount),learn};
  if(p.free)step.freeId=learn.at(-1);
  if(p.arcanum)step.arcanum=p.arcanum.options[0];
  if(p.secrets)step.secrets=p.secrets.options.filter(id=>lib.lookup(id).level&&!lib.lookup(id).classes.includes('bard')).slice(0,2);
  return {...step,...overrides};
}
function exercise(){
  let checks=0,denials=0;const rows=[];
  for(const actor of ['hero','ally'])for(const [cls,sub,known,tricks] of paths){
    const h={actor,cls,level:20,subclass:'subclass-'+sub,books:['xge','tce']};
    let steps=[];
    for(let n=1;n<=20;n++){
      const p=L.options(lib,h,steps),q=pick(p);
      const invalid=bad=>{
        const before=cold(steps);
        assert.throws(()=>L.advance(lib,h,steps,{...q,...bad}));assert.deepEqual(steps,before);denials++;
      };
      if(n===1)invalid({level:2});
      if(p.newCount>=2)invalid({learn:q.learn.map(()=>q.learn[0])});
      if(p.newCount&&n<=3)invalid({learn:q.learn.map((x,i)=>i?x:'regenerate')});
      if(p.free){
        const outside=p.any.filter(id=>!p.school.includes(id));
        if(p.newCount>1)invalid({learn:[outside[1],...q.learn.slice(1)]});
        if(n===3)assert.equal(cls==='rogue',p.auto.includes('mage-hand'));
      }
      if(p.replace.length&&n===5)invalid({swap:[{},{}]});
      if(p.secrets){
        assert.equal(cls,'bard');assert([6,10,14,18].includes(n));
        invalid({secrets:q.secrets.slice(1)});
        invalid({secrets:['diminishing-repose',q.secrets[1]]});
        if(n===6){
          assert(p.secrets.options.includes('fireball'));
          assert(!p.secrets.options.includes('regenerate'));
          q.secrets=['fireball','find-familiar'];
        }
        if(n===10)q.secrets=['eldritch-blast','wall-of-force'];
      }else if(n===5)invalid({secrets:['fireball','shield']});
      if(cls==='bard'&&n===7){
        const row=p.replaceSecrets.find(t=>t.from==='fireball');
        assert(row&&!row.choices.includes('shield'));
        q.swapSecret={from:'fireball',to:row.choices.find(x=>!q.learn.includes(x))};
        invalid({swapSecret:{from:'fireball',to:'shield'}});
        invalid({swap:{from:p.replace[0].from,to:p.replace[0].choices.at(-1)}});
      }
      if(cls==='bard'&&n===11)assert(!p.replaceSecrets.some(t=>t.from==='eldritch-blast'));
      if(cls==='warlock'){
        if(n===1)q.learn=['burning-hands','hex'];
        if(n===2){q.swap={from:'burning-hands',to:'armor-of-agathys'};q.learn=['command']}
        if(n===10)invalid({arcanum:'eyebite'});
        if(p.arcanum){
          invalid({arcanum:'hex'});invalid({arcanum:null});
          assert.equal(p.arcanum.rank,n===11?6:7);
        }
      }
      steps=L.advance(lib,h,steps,q);
      if([1,2,3,6,10,11,13,14,18,20].includes(n)){
        const {caster:c}=L.replay(lib,{...h,level:n},cold(steps),mods);
        if(cls==='bard'&&n===6){
          assert.deepEqual(funding(c,'find-familiar').find(g=>g.mode==='ritual').stat,'cha');
          assert(funding(c,'fireball').some(x=>x.rank===3));
        }
        if(cls==='bard'&&n===10)assert.equal(funding(c,'eldritch-blast')[0].mode,'cantrip');
        rows.push({actor,cls,level:n,options:[p.any.length,p.cantripOptions.length,p.secrets?.options.length||0],
          learned:c.lists.learned.length,cantrips:c.lists.cantrips.length});
        checks++;
      }
    }
    const result=L.replay(lib,h,cold(steps),mods),c=result.caster;
    // A Magical Secrets cantrip occupies a known-spell seat.
    assert.equal(c.lists.learned.length,known-(cls==='bard'?1:0),cls);
    assert.equal(c.lists.cantrips.length,tricks+(cls==='bard'?1:0),cls);
    if(cls==='warlock'){
      assert.deepEqual(Object.keys(result.arcanum),['6','7']);
      const paid=L.replay(lib,h,steps,mods,{'arcanum-6':1,pact:1}).caster;
      assert.equal(funding(paid,result.arcanum[6]).length,0);
      assert.equal(funding(paid,result.arcanum[7]).length,1);
      assert.throws(()=>L.replay(lib,{...h,subclass:null},steps,mods));
    }
    assert.throws(()=>L.replay(lib,h,steps.slice(1),mods));
    assert.throws(()=>L.replay(lib,h,[{...steps[0],grant:true},...steps.slice(1)],mods));
    assert.throws(()=>L.options(lib,h,steps));
  }
  return {checks,denials,rows};
}
if(require.main===module){
  const result=exercise();
  if(process.argv[2]==='--json')console.log(JSON.stringify(result));
  else console.log('PASS',result.checks,'class milestones,',result.denials,'adversarial choices, both seats through 20');
}
module.exports={pick};
