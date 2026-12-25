// Revision 3 · 3.3. Disposable holdings on the actual preparation, grant,
// component, target, turn and effect paths. No deployed client or journal.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const library=require('../spell-source-join.cjs');
const prep=require('../../campaign/spell-preparation.cjs');
const access=require('../../campaign/spell-access.cjs');
const timing=require('../../game/spell-timing.js');
const seats=['hero','ally'];
const other=k=>k==='hero'?'ally':'hero';
const {quote,commit}=require('../../campaign/spell-decision.cjs').create(library,()=>{
  const cells=[{q:0,r:0},{q:1,r:0}];
  return {cells,entities:seats.map((id,i)=>({id,kind:'creature',team:'ally',position:cells[i]})),
    known:()=>true,knownPoint:()=>true,ray:()=>({clear:true,visible:true,cover:0})};
});
function start(active){
  const s={clock:0,context:'field',revision:3,turn:timing.start(active),effects:[],units:{},casters:{}};
  for(const actor of seats){
    const cleric={actor,cls:'cleric',level:10,mods:{wis:3}};
    const prepared=['greater-restoration','bless','cure-wounds','aid','healing-word','detect-magic',
      'sanctuary','bane','command','shield-of-faith','guiding-bolt','death-ward','lesser-restoration'];
    const p=access.derive(library,prep.input(library,prep.create(library,cleric,{prepared})));
    p.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:['emblem'],items:[
      {owner:actor,id:actor+'-symbol',type:'emblem',held:true,quantity:1},
      {owner:actor,id:actor+'-dust',type:'diamond-dust',copper:10000,quantity:1},
      {owner:actor,id:actor+'-pouch',type:'components',quantity:1}
    ]};
    s.casters[actor]=p;
    s.units[actor]={type:'humanoid',willing:true,hp:4,maxHp:30,conditions:[],exhaustion:2};
  }
  return s;
}
function request(s,id){
  const actor=s.turn.active,restore=id==='greater-restoration';
  return {schema:1,revision:s.revision,actor,id,provider:'class',mode:'slot',trigger:null,
    rank:restore?5:1,targets:[other(actor)],...(restore?{condition:'exhaustion'}:{})};
}
function preview(s,q){
  const before=structuredClone(s),a=quote(s,q);
  assert.deepEqual(quote(s,q),a);
  assert.deepEqual(s,before);
  assert.equal(a.material,q.rank===5?q.actor+'-dust':null);
  assert.equal(a.pool,'slot-'+q.rank);
  assert.equal(a.kind,'action');
  return a;
}
function refuse(s,q,offer,error){
  const before=structuredClone(s);
  let rolls=0;
  if(error)assert.throws(()=>quote(s,q),error);
  assert.throws(()=>commit(s,q,offer,null,()=>++rolls),error||/confirmation changed/);
  assert.equal(rolls,0);
  assert.deepEqual(s,before);
}
function cast(s,q,offer){
  const before=structuredClone(s),expect=structuredClone(s.casters);
  const out=commit(s,q,JSON.parse(JSON.stringify(offer)),null,()=>5);
  expect[q.actor].pools['slot-'+q.rank].remaining--;
  if(q.id==='greater-restoration')expect[q.actor].components.items[1].quantity--;
  assert.deepEqual(out.casters,expect);
  assert.deepEqual(out.units[q.actor],s.units[q.actor]);
  assert.equal(out.turn.actions,0);
  assert.equal(out.revision,s.revision+1);
  assert.deepEqual(s,before);
  refuse(out,q,offer,/stale decision/);
  return out;
}
for(const actor of seats){
  test(actor+' · exact-price consumable and rejected changes between review and commit',()=>{
    const s=start(actor),q=request(s,'greater-restoration'),a=preview(s,q);
    for(const patch of [{copper:9999},{quantity:0},{type:'diamond'},{owner:other(actor)}]){
      const changed=structuredClone(s);
      Object.assign(changed.casters[actor].components.items[1],patch);
      refuse(changed,q,a,patch.owner?/component record/:/inaccessible material/);
    }
    const renamed=structuredClone(s);
    renamed.casters[actor].components.items[1].id=actor+'-other-dust';
    refuse(renamed,q,a);
    refuse(s,q,{...a,material:null});
    const blocked=structuredClone(s);
    blocked.casters[actor].components.freeHands=0;
    refuse(blocked,q,a,/inaccessible material/);
    const out=cast(s,q,a);
    assert.equal(out.units[other(actor)].exhaustion,1);
    assert.deepEqual(out.last.rolls,[]);
    const next={...out,turn:timing.next(out.turn,actor)};
    assert.equal(next.casters[actor].pools['slot-5'].remaining,1);
    refuse(next,request(next,q.id),a,/inaccessible material/);
  });
  test(actor+' · occupied hands, held focus, pouch and specific reusable material',()=>{
    const s=start(actor),c=s.casters[actor].components;
    c.freeHands=0;
    const q=request(s,'bless'),a=preview(s,q);
    const out=cast(s,q,a);
    assert.deepEqual(out.effects,[{spell:'bless',caster:actor,target:other(actor),start:0,until:60,
      concentration:true,instance:s.revision+1}]);
    for(const patch of [{focusTypes:['wand']},{canSpeak:false},{armorProficient:false}]){
      const bad=structuredClone(s);
      Object.assign(bad.casters[actor].components,patch);
      refuse(bad,q,a,patch.focusTypes?/inaccessible material/:patch.armorProficient===false?/Armor/:/verbal/);
    }
    c.items[0].held=false;
    refuse(s,q,a,/inaccessible material/);
    c.freeHands=1;
    cast(s,q,preview(s,q)); // Pouch available.
    c.items[2].type='holy-water';
    cast(s,q,preview(s,q)); // Specific material instead of pouch.
  });
  test(actor+' · an occupied focus hand cannot replace a free hand for Cure Wounds',()=>{
    const s=start(actor),q=request(s,'cure-wounds'),a=preview(s,q);
    const occupied=structuredClone(s);
    occupied.casters[actor].components.freeHands=0;
    refuse(occupied,q,a,/free hand/);
    const out=cast(s,q,a);
    assert.deepEqual(out.last.rolls,[{sides:8,value:5}]);
    assert.equal(out.units[other(actor)].hp,12);
  });
}

// inventory-r1. Hand assignments are separate, trusted facts. Character
// equipment flags and pouch ownership do not imply free or occupied hands.
const {Characters:C}=require('../../campaign/game-runtime.cjs');
const components=require('../../game/spell-components.js');
const creator=C.house43.creator;
function inventory(sheet,hands,focusTypes){
  const rows=sheet.inventory.map(({id,type,owner,quantity})=>({id,type,owner,quantity,held:hands.includes(id)}));
  assert.equal(rows.filter(r=>r.held).length,hands.length);
  return {armorProficient:true,canSpeak:true,freeHands:2-hands.length,focusTypes,items:rows};
}
for(const actor of seats){
  test(actor+' · inventory-r1 cleric requires a host-held focus or an accessible material',()=>{
    const sheet=creator.review(creator.defaults('cleric'),actor).actor;
    const before=structuredClone(sheet),s=start(actor);
    const item=type=>sheet.inventory.find(i=>i.type===type);
    const mace=item('mace'),shield=item('shield'),amulet=item('amulet');
    assert(mace.equipped&&shield.equipped&&!amulet.equipped);
    assert.equal(amulet.owner,actor);
    assert(!Object.hasOwn(amulet,'held')&&!Object.hasOwn(amulet,'copper'));
    const p=s.casters[actor]=access.fromSheet(library,C,sheet);
    const hands=(...rows)=>inventory(sheet,rows.map(x=>x.id),['amulet','emblem','reliquary']);
    const q=request(s,'bless'),cure=request(s,'cure-wounds');
    p.components=hands(amulet,shield);
    const a=preview(s,q),out=cast(s,q,a);
    assert.equal(out.casters[actor].pools['slot-1'].remaining,1);
    assert.equal(out.effects[0].target,other(actor));
    p.components=hands(shield);
    const healing=preview(s,cure);
    cast(s,cure,healing);
    refuse(s,q,a,/inaccessible material/); // An owned but stowed amulet is not a readied focus.
    p.components=hands(mace,shield);
    assert.equal(p.components.freeHands,0);
    refuse(s,q,a,/inaccessible material/);
    refuse(s,cure,healing,/free hand/);
    assert.deepEqual(sheet,before);
  });
  test(actor+' · inventory-r1 wizard distinguishes a component pouch from everyday storage',()=>{
    const sheet=creator.review(creator.defaults('wizard'),actor).actor;
    const before=structuredClone(sheet),s=start(actor);
    const staff=sheet.inventory.find(i=>i.type==='quarterstaff');
    assert(staff.equipped);
    const p=s.casters[actor]=access.fromSheet(library,C,sheet);
    p.components=inventory(sheet,[staff.id],['crystal','orb','rod','staff','wand']);
    const bag=p.components.items.find(i=>i.type==='components'),m={material:{id:'leather'}};
    assert.equal(bag.owner,actor);
    assert.equal(components.plan(p,m).itemId,bag.id);
    const q={...request(s,'detect-magic'),targets:[]};
    const offer=preview(s,q);
    const out=cast(s,q,offer);
    assert.equal(out.effects[0].target,actor);
    const ritual={...q,mode:'ritual'};
    assert.equal(quote(s,ritual).seconds,606);
    p.components.items=p.components.items.filter(i=>i.type!=='book'&&i.type!=='components');
    assert(p.components.items.some(i=>i.type==='pouch'));
    assert.throws(()=>components.plan(p,m),/inaccessible material/);
    assert.throws(()=>quote(s,ritual),/spellbook/);
    p.components.freeHands=0;
    refuse(s,q,offer,/free hand/);
    assert.deepEqual(sheet,before);
  });
}
