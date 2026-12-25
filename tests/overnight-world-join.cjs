'use strict';
// Compare one disposable visit with and without a conflicting event.
// Only the synthetic event is injected. Travel, selection and payment use the reader.
process.env.ANDND_MYSTIC10='1';
const a=require('node:assert/strict'),path=require('node:path');
const base=process.argv[2]?require('../campaign/mapmaking/v2/release/manage.cjs').release(process.argv[2]):path.resolve(__dirname,'..');
const load=id=>require(path.join(base,'campaign',id+'.cjs'));
const E=load('dm-house-events43'),L=load('dm-house-lifecycle43'),K=load('game-runtime').Characters.house43.creator;
const house=load('dm-house43'),normal=E.start;
const wiz=K.defaults('wizard');
wiz.picks['class-prepared']=['mage-armor','identify','shield','detect-magic'];
wiz.picks['class-book']=[...wiz.picks['class-prepared'],'magic-missile','feather-fall'];
const input={seed:11,play:'9'.repeat(32),partyBuild:K.party(K.adjust(wiz),{...K.defaults('fighter'),name:'Tess'})};
const ritual=c=>c.target?.id==='detect-magic'&&c.target?.method==='ritual';
function enter(){
 const dm=house.open();let s=dm.start(input);
 const rows=()=>dm.scene(s).actions,find=f=>rows().find(f);
 const outside=s;
 a(!find(ritual)); // No eligible subject at the original unmeasured entry.
 const select=c=>{a(c);s=dm.choose(s,{head:dm.head(s),id:c.id})};
 const confirm=()=>select(find(c=>c.op==='confirm'));
 const walk=()=>{select(find(c=>c.op==='go'));confirm()};
 for(let i=0;i<3&&!find(c=>c.target?.id==='detect-magic');i++)walk();
 a(find(c=>c.target?.id==='detect-magic'&&c.target?.method==='slot'));
 for(const kind of ['short','long'])a.equal(L.restAllowed(s.play,kind),false);
 a(!rows().some(c=>['rest','short-rest','long-rest'].includes(c.op)));
 return {dm,outside,get:()=>s,select,find,confirm,walk};
}
try{
 const q=enter(),first=q.get(),cast=q.find(ritual),before=first.play;
 a(cast);
 a.throws(()=>q.dm.choose(q.outside,{head:q.dm.head(q.outside),id:cast.id}));
 q.select(q.find(c=>c.op==='switch'));a.equal(q.get().play.actor,'ally');
 a.throws(()=>q.select(cast));a(!q.find(ritual));
 const parent=q.get();
 q.select(q.find(c=>c.op==='switch'));a.equal(q.get().play.actor,'hero');
 const active=q.find(ritual);a(active);q.walk();
 a.notEqual(q.get().play.members.hero.place,before.members.hero.place);
 const afterWalk=q.get();a.throws(()=>q.select(active));a.deepEqual(q.get(),afterWalk);
 // The outward link now arrives in a measured area with its own subjects.
 a(afterWalk.play.journey);
 const current=q.find(ritual);a(current);a.notEqual(current.id,active.id);
 const reverse=q.find(c=>c.op==='go'&&c.destination===before.members.hero.place);a(reverse);
 q.select(reverse);q.confirm();
 const returned=q.get();a.throws(()=>q.select(current));
 a.equal(returned.play.members.hero.place,before.members.hero.place);a.throws(()=>q.select(active));
 const next=q.find(ritual);a(next);
 q.select(next);q.select(q.find(c=>c.op==='cancel'));
 a.equal(q.get().play.clock,returned.play.clock);
 q.select(q.find(ritual));q.confirm();
 const done=q.get(),after=done.play;
 a.deepEqual(after.sheets.hero.slots,before.sheets.hero.slots);
 a.equal(after.clock,returned.play.clock+606);a.equal(after.senses[0].caster,'hero');
 a.equal(after.senses[0].until-after.clock,594);
 const d=house.open();a.deepEqual(d.restore(JSON.parse(JSON.stringify(done)),q.dm.head(done)),done);
 a.equal(parent.play.actor,'ally');
 E.start=(...args)=>{const s=normal(...args);E.delay(s,'structure.start',s.clock+300,{hours:2});return s};
 const interrupted=enter();
 a(!interrupted.find(ritual));a(interrupted.find(c=>c.target?.method==='slot'&&c.target?.id==='detect-magic'));
 a.deepEqual(interrupted.get().play.sheets.hero.slots,before.sheets.hero.slots);
 console.log('PASS wrong seat, scene change, no rest, cancel, ritual, uninterrupted payment, cold restore, event conflict. Head',q.dm.head(done));
}finally{E.start=normal}
