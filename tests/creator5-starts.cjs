'use strict';
// C.3.3. Reuse the original individual selections, including choices
// reachable only after changing a prior skill, subclass or ancestry.
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.house43.creator,original=require('../evidence/production/death-house/classes43-options.json');
const seats=['hero','ally'];
const money={
 'identify':['pearl-100','book','wand'],
 'chromatic-orb':['diamond-50','book','wand'],
 'protection-from-evil-and-good':['holy-water','book','wand'],
 'illusory-script':['lead-based-ink','pen','paper','book','wand']
};
function supplied(cls,option){
 const items=money[option];
 if(!items)return {};
 const buy=items.filter(x=>cls==='wizard'||x!=='book').map(x=>x==='wand'?
   (cls==='cleric'?'amulet':cls==='bard'?'flute':'wand'):x);
 return {'gear-mode':['funds'],...Object.fromEntries([1,2,3,4,5].map(i=>['gear-die-'+i,['4']])),
   ...Object.fromEntries(buy.map((x,i)=>['gear-buy-'+(i+1),[x]]))};
}
function seed(cls,id,value,index){
 const [origin,background,prior]=original.seeds[index];
 const picks={...prior,[id]:[value,...(prior[id]||[])],...supplied(cls,value)};
 return {creator:2,cls,origin,background,picks,name:'Oak',ability:original.ability};
}
function evaluate(){
 const options=[],held=[],core=new Map(),effects=new Map(),owners=new Map(),witnesses=new Map();
 for(const [cls,fields] of Object.entries(original.coverage)){
  const peer={...K.defaults('fighter'),name:'Pip'};
  for(const [id,choices] of Object.entries(fields))for(const [value,index] of Object.entries(choices)){
    const key=cls+'/'+id+'/'+value;
    const start=seed(cls,id,value,index);
    const raw=C.creator2.adjust(start);
    assert.equal(raw.picks[id]?.[0],value,key+' no longer in the source');
    const d=K.adjust(start);
    const field=K.options(d).fields.find(f=>f.id===id);
    const reason=field?.locked||field?.disabled?.[value]||
     (cls==='wizard'&&id==='class-prepared'&&!field?.options?.[value]&&
      K.options(d).fields.find(f=>f.id==='class-book')?.disabled?.[value]);
    if(reason){
      // A locked, canonical terrain default is legitimate on an older sheet.
      // Prove a changed, unsupported choice would be refused for either seat.
      const v=field?.locked&&d.picks[id][0]===value?Object.keys(field.options).find(x=>x!==value):value;
      const bad={...d,picks:{...d.picks,[id]:[v,...d.picks[id].slice(1)]}};
      for(const q of [{...bad,ally:peer},{...peer,ally:bad}])assert.throws(()=>C.house43.checkParty(q),key);
      held.push({key,reason});continue;
    }
    assert.equal(d.picks[id][0],value,key+' unexpectedly dropped');
    const first=K.review(d,'hero');
    const grants=first.training.effects;
    for(const [i,seat] of seats.entries()){
     const party=i?K.party(peer,d):K.party(d,peer),a=K.members(JSON.parse(JSON.stringify(party)))[seat];
     const persisted=C.validate(JSON.parse(JSON.stringify(a))),p=C.profile(persisted);
     assert.equal(a.id,seat);assert.equal(a.cls,cls);assert.equal(a.level,1);
     assert.equal(persisted.picks[id][0],value,key+' lost during reconstruction');
     assert.deepEqual(p.actions,first.profile.actions);assert.deepEqual(p.features,first.profile.features);
     assert.deepEqual(a.slots,p.maxSlots);assert.deepEqual(a.resources,first.actor.resources);
     assert.deepEqual(a.inventory,first.actor.inventory.map(item=>({...item,owner:seat,id:item.id.replace(/^hero-/,seat+'-')})));
    }
    for(const grant of grants){
      if(!effects.has(grant))effects.set(grant,new Set());
      effects.get(grant).add(cls);
      if(!owners.has(cls+'/'+grant))owners.set(cls+'/'+grant,d);
    }
    if(id==='class-subclass'||id==='class-style')core.set(key,grants);
    options.push(key);witnesses.set(key,d);
  }
 }
 assert.equal(options.length+held.length,original.selections);
 return {options,held,core,effects,owners,witnesses};
}
module.exports={evaluate,seed,supplied};
if(require.main===module){
 const a=evaluate();
 console.log(JSON.stringify({selections:a.options.length,roles:a.options.length*2,holds:a.held.length,
   held:[...new Set(a.held.map(h=>h.key.split('/')[2]))],subclassesAndStyles:a.core.size,grants:a.owners.size}));
}
