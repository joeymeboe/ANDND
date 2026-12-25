'use strict';
const assert=require('node:assert/strict'),{pilot,library:lib}=require('./spell-engine/pilot.cjs');
const {record,known,host}=require('./dm-spell-access.cjs');
const X=require('../campaign/dm-spell-access.cjs');
const {view}=require('./dm-spell-instant.cjs');
const {reader}=require('../campaign/dm-spell-legacy-veil.cjs');
const size=require('../campaign/spell-levels/2/enlarge-reduce.cjs');
const magic=require('../campaign/spell-levels/2/magic-weapon.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const cold=s=>JSON.parse(JSON.stringify(s)),no=()=>assert.fail('unexpected draw');
function scene(s){
  const r=view(s);
  for(const u of r.entities){
    u.willing=s.units[u.id].willing;
    u.kind=s.units[u.id].kind??'creature';
  }
  return {...r,id:'room'};
}
function base(actor,r,id){
  const {state:s,other}=pilot(actor);
  const wizard=known(other,'sorcerer',5);
  wizard.steps.at(-1).learn=['counterspell'];
  Object.assign(s,host({[actor]:r,[other]:wizard}),{turnNo:1,sceneStamp:'unlit'});
  for(const u of Object.values(s.units))u.place='room';
  s.places={room:{authorized:true,cells:Object.values(s.units).map(u=>u.position)}};
  for(const k of [actor,other])s.casters[k]={...X.restore(lib,s,k),components:{canSpeak:true,
    armorProficient:true,freeHands:1,items:[],focusTypes:[]}};
  s.localChoice={stamp:s.sceneStamp,rank:2,actor,token:'self',place:'room',revision:1,spell:id,reviewed:true};
  return s;
}
const a=record('hero','monk',3),group='race-mtf-dwarf-duergar';
a.policy.books=['mtf'];a.legacy={actor:'hero',group,since:1,verified:true};
const s=base('hero',a,size.id),R=reader(lib,scene);
s.counterOffers={ally:['hero']};
Object.assign(s.units.hero,{size:'medium',weightLb:150});
Object.assign(s.localChoice,{target:'hero',mode:'enlarge',maxFactor:2,gearReviewed:true,spaceReviewed:true});
const e={actor:'hero',id:size.id,mode:'enlarge',rank:2,targets:['hero'],reviewed:true,directSunlight:false,
  lightingReviewed:true,binding:'self',stamp:s.sceneStamp,revision:1,serial:0,turn:1,replace:null};
const q=R.quote(s,e),bad=cold(s);
bad.localChoice.mode='reduce';
assert.throws(()=>R.commit(bad,e,q,no));
const paid=cold(R.commit(s,e,q,no));
const out=R.respond(paid,R.offers(paid).find(t=>t.kind==='pass'),no);
assert.equal(size.projection(out,'hero').size,'large');
assert.equal(out.casters.hero.grants.length,0);
assert.equal(out.balances.hero.used[group+'-'+size.id].n,1);
assert(!out.casters.hero.components.items.length);
const b=record('ally','fighter',1),provider='race-erlw-human-mark-of-making';
b.policy.books=['erlw'];b.policy.mark={actor:'ally',since:1,verified:true,sourceAllowed:true,group:provider};
b.spellsmith={actor:'ally',verified:true,since:1};
const m=base('ally',b,magic.id);
Object.assign(m.localChoice,{touch:true,weapon:'item',instance:'item.1',nonmagicalReviewed:true});
m.units.item={kind:'object',type:'weapon',magical:false,place:'room',position:m.units.ally.position,
  destroyed:false,occupies:false,instance:'item.1',heldBy:'ally',carriedBy:'ally'};
m.effects.push({spell:'bless',instance:0,caster:'ally',target:'hero',concentration:true,start:0,until:60,rank:1});
const M=create(lib,scene,[magic]),choice={schema:1,actor:'ally',revision:1,provider,id:magic.id,rank:2,
  decision:'self',mode:'use',trigger:null,targets:['item']};
const approval=M.quote(m,choice);
assert.equal(approval.replace,null);
const next=M.commit(m,choice,approval,null,no);
assert.equal(next.effects[0].spell,'bless');
const extra=next.effects.at(-1);
assert.equal(extra.concentration,false);assert.equal(extra.until,3600);
assert.equal(next.casters.ally.pools[provider+'-'+magic.id].remaining,0);
assert.equal(next.turn.bonus,false);
assert(magic.spec(lib.lookup(magic.id),{provider:'class'}).focus);
console.log(JSON.stringify({edition:lib.edition,selfEnlarge:size.projection(out,'hero').size,disallowedReduce:true,
  privateGrantRemoved:true,spellsmith:extra.spellsmith,keptConcentration:true,seconds:extra.until,usesSpent:2}));
