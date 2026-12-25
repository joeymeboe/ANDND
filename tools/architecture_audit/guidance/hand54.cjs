'use strict';
// Signed subject and geometry, synthetic seating. No room data or save leaves memory.
const A=require('assert/strict'),fs=require('fs'),load=name=>require('../../../campaign/'+name+'.cjs');
const source=load('dm-house-sources43'),x=source.sources(),G=load('room-geometry43'),geo=load('dm-house-crossings43').floorPlan(G.load(G.full));
const K=load('game-runtime').Characters.house43.creator,E=load('dm-house-events43'),R=load('dm-house-rooms43');
const power=load('session-powers43').create(E,load('dm-house-subjects43').bind(x,geo));
const d=K.defaults('wizard');d.picks['class-cantrips'][0]='mage-hand';
const partyBuild=K.party(K.adjust(d),K.defaults('fighter'));
const key=source.subjects().hand[0],a=x.rules.actions[key],g=geo.places[a.at];
const opts=s=>{const o=[];power.options(s,(op,key,label)=>{if(key.id==='mage-hand')o.push({op,key,label})});return o};
let n=0,checked=0;
for(const cell of g.cells.filter(c=>!c.solid)){
 const s=E.start(x,{play:'a'.repeat(32),seed:7,partyBuild}),m=s.members.hero;
 Object.assign(m,{position:cell.at,place:a.at,visited:[a.at],seen:[a.at]});
 if(!E.canSee(s,'hero'))E.ignite(s,'hero','magic');
 A(E.canSee(s,'hero'));A.deepEqual(opts(s),[]);
 R.interact(s,x,{op:'interact',key:a.needs},[],()=>A.fail());
 A(m.facts.includes(a.needs));A(R.available(s,m,'hero',key,a,x));checked++;
 const [c]=opts(s);if(!c)continue;
 A.equal(c.key.method,'cast');const before=s.clock,slots=s.sheets.hero.slots.slice();
 power.perform(s,c,[]);A.equal(s.clock-before,12);A.equal(s.owners[a.grant],'hero');A.equal(s.counts[a.grant],1);
 A.deepEqual(s.sheets.hero.slots,slots);A.deepEqual(opts(s),[]);A.throws(()=>power.perform(s,c,[]));n++;
}
console.log(checked,n);A(n>0);
fs.writeFileSync('private/architecture-audit/5.4/ui/hand.json',JSON.stringify({id:'mage-hand',syntheticSeating:true,checked,eligible:n,seconds:12,staleRejected:true}));
