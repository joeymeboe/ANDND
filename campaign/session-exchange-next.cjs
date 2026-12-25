'use strict';
// Reader 10, ordinary incident only. This enumerates public hand choices,
// never future draws. Preserve the original card reducer and spell writer.
const {TarocchiDeck44:D,ExpandedClasses44:X}=require('./game-runtime.cjs');
const E=require('./dm-house-events43.cjs');
const cards=require('./session-cards44.cjs');
const {touch}=require('./session-restoration43.cjs');

const cantrips=['light','spare-the-dying'];
const funded=new Set([...cantrips,'prestidigitation','resistance','produce-flame',
  'create-or-destroy-water','cure-wounds']);

// A stored spell may be activated by another seat on this turn. Leave
// that alternate source with the existing reader until timing is joined.
function available(s){
  const k=s.actor,e=s.fight.effects[k];
  return !e.cardMenu&&!e.poker&&!s.members[k].cardMenu&&
    !Object.values(s.sheets).some(a=>a.cards?.kitty?.holder===k);
}
function enumerate(s,profile,field,zone,visit){
  const k=s.actor,a=s.sheets[k],m=s.members[k],f=s.fight;
  const known=id=>a.cantrips.includes(id);
  function inspect(pack){
    // Existing spell descriptions and receipts own the shared effects.
    field.room(s,(key,label,run)=>{
      if(!pack||funded.has(key.id)&&key.payment)visit(key,label,run);
    },pack);
    const payment=pack?.cantrip;
    if(pack&&!payment)return;
    function extra(id,target,title,apply){
      const label=title+(payment?' · '+payment.cost:'');
      const key={id,target,amount:0,...(payment?{payment:payment.key}:{})};
      visit(key,label,rows=>{
        apply();
        payment?.commit();
        E.effect(rows,'personal.'+id,target,k===target?[k]:[k,target],title+'.',
          {actor:k,id,target,amount:0});
      });
    }
    // A normal Light uses the host's carried object and component source.
    // For the Tarocchi the pack is the existing field payment for Light.
    if(known('light')&&!m.light&&(payment||E.lights(s,k).some(([kind])=>kind==='magic'))){
      const owns=ids=>a.inventory.some(item=>item.quantity&&item.id!==m.spentGrant&&ids.includes(item.type));
      const material=owns(['components'])||
        a.cls==='cleric'&&owns(['amulet','emblem','reliquary'])||
        ['sorcerer','wizard','warlock'].includes(a.cls)&&owns(['crystal','orb','rod','staff','wand'])||
        a.cls==='bard'&&owns(['bagpipes','drum','dulcimer','flute','lute','lyre','horn','panflute','shawm','viol']);
      if(payment||material)extra('light',k,'Light · Carried object · 1 hour',()=>{
        if(payment)m.light={kind:'magic',until:s.clock+3600};
        else E.ignite(s,k,'magic');
      });
    }
    const t=k==='hero'?'ally':'hero',b=s.members[t],e=f.effects[t];
    if(known('spare-the-dying')&&f.party.includes(t)&&e&&b.status==='alive'&&
       !b.fallen&&!b.emerged&&b.place===m.place&&s.sheets[t].hp===0&&e.fail<3&&e.pass<3&&
       touch(s,k,t,zone)){
      extra('spare-the-dying',t,'Spare the Dying · Stabilize '+s.sheets[t].name,()=>{
        // The ordinary room tests pass < 3 before rolling a death save.
        e.pass=3;e.fail=0;
      });
    }
  }
  if(!a.cards)return inspect(null);
  if(!cards.applies(a)||f.used)return;
  const profile44=X.profile(profile),v=D.view(a.cards,profile44);
  if(v.box!=='intact'||v.choice.length)return;
  for(const card of [...v.hand,...v.pile]){
    const pack=cards.funding(s,profile44,card,false);
    inspect(pack);
  }
}
module.exports=Object.freeze({available,enumerate,cantrips:Object.freeze(cantrips)});
