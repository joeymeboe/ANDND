'use strict';
// Synthetic profiles only. One decision per branch. The two seats sample
// different milestones, mode choices or refusals, not a Cartesian sweep.
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const A=require('../campaign/spell-access.cjs'),R=require('../campaign/dm-spell-rights.cjs');
const L=require('../campaign/dm-spell-lists.cjs'),T=require('../campaign/dm-spell-legacy.cjs');
const {pilot}=require('./spell-engine/pilot.cjs');
const template='race-dmg-aasimar',parent='race-vgm-aasimar',astral='race-aag-astral-elf';
const npc='race-dmg-gnome-deep',mtf='race-mtf-dwarf-duergar';
const fire='race-scag-tiefling-variant-hellfire',infernal='race-scag-tiefling-variant-infernal-legacy';
const cold=x=>JSON.parse(JSON.stringify(x)),rows=[];
function fixture(actor,group,level,options={}){
  const mods={int:3,wis:2,cha:1},cls='monk';
  const record={edition:lib.edition,revision:L.digest,mods,policy:{actor,cls,level,books:[L.get(group).source]},
    legacy:{actor,group,since:1,verified:true,...options}};
  const base=A.derive(lib,{actor,cls,level,mods});
  return {actor,group,level,record,base,read:()=>T.bind(lib,base,record)};
}
function refuse(f,why){
  assert.throws(f.read,new RegExp('Legacy ancestry: '+why));
  assert.equal(f.base.grants.length,0);
  rows.push({actor:f.actor,group:f.group,level:f.level,status:'refused',why});
}
function take(f,expected,id,stat='cha',provider=f.group){
  const {actor,group,level}=f,p=f.read();
  assert.deepEqual(p.grants.map(g=>[g.id,g.rank]),expected);
  const [g]=A.funding(p,id);
  assert.equal(g.provider,provider);
  assert.equal(g.stat,stat);
  assert.equal(g.dc,8+p.proficiency+f.record.mods[stat]);
  const paid=A.spend(p,{...g,actor});
  if(g.pool){
    const h=cold(R.record(R.begin(p),paid,0));
    const restored=R.restore(f.read(),h);
    assert.equal(A.funding(restored,id).length,0);
    for(const t of p.grants.filter(t=>t.id!==id))assert.equal(A.funding(restored,t.id).length,1);
    if(id==='burning-hands'){
      const event={actor,edition:lib.edition,serial:h.serial,kind:'long',outcome:'complete',id:'authorized'};
      const refreshed=R.restore(f.read(),R.recover(h,event));
      assert.equal(A.funding(refreshed,id).length,1);
    }
  }else assert.deepEqual(paid,p);
  rows.push({actor,group,level,status:group===parent?'inherited':'profile',provider,id,rank:g.rank,stat,
    grants:expected,mode:g.mode,reset:g.pool?p.pools[g.pool].reset:null});
}
const light=['light',0],lesser=['lesser-restoration',2],thaum=['thaumaturgy',0],dark=['darkness',2];
take(fixture('hero',template,3,{approvedTemplate:true}),[light,lesser],lesser[0]);
take(fixture('ally',template,5,{approvedTemplate:true}),[light,lesser,['daylight',3]],'daylight');
take(fixture('hero',parent,1,{variant:parent+'-fallen',lightBearer:true}),[light],'light','cha',parent+'-fallen');
refuse(fixture('ally',parent,1),'selection');
take(fixture('ally',astral,1,{cantrip:'sacred-flame',ability:'wis'}),[['sacred-flame',0]],'sacred-flame','wis');
refuse(fixture('hero',astral,1,{cantrip:'fire-bolt',ability:'int'}),'Astral Fire');
refuse(fixture('hero',npc,1),'NPC only');
refuse(fixture('ally',npc,5),'NPC only');
take(fixture('hero',fire,5,{approvedVariant:true}),[thaum,['burning-hands',2],dark],'burning-hands');
refuse(fixture('ally',fire,3,{approvedVariant:true,winged:true}),'selection');
take(fixture('ally',infernal,3,{variant:'feral',approvedVariant:true}),[thaum,['hellish-rebuke',2]],'hellish-rebuke');
const duplicate=fixture('hero',infernal,5,{variant:'appearance',approvedVariant:true});
duplicate.record.ancestry='race-phb-tiefling';
refuse(duplicate,'conflicting ancestry');
function self(actor,level,id,mode){
  const f=fixture(actor,mtf,level),p=f.read(),{state:s,other}=pilot(actor);
  assert.deepEqual(p.grants,[]);
  assert.equal(Object.keys(p.pools).length,level===3?1:2);
  Object.assign(s,{sceneStamp:'day',turnNo:1,records:{[actor]:f.record},balances:{[actor]:R.begin(p)}});
  s.casters[actor]={...p,components:{canSpeak:true,armorProficient:true,freeHands:1,items:[],focusTypes:[]}};
  const e={actor,id,mode,rank:2,targets:[actor],reviewed:true,lightingReviewed:true,directSunlight:false,
    binding:'self',revision:s.revision,turn:s.turnNo,serial:0,stamp:s.sceneStamp,replace:null};
  const q=T.quote(lib,s,e);
  assert.equal(q.stat,'int');
  assert.throws(()=>T.commit(lib,s,{...e,...(level===3?{mode:'reduce'}:{targets:[other]})},q),/self window/);
  if(level===3)assert.throws(()=>T.commit(lib,s,{...e,directSunlight:true},q),/self window/);
  const out=cold(T.commit(lib,cold(s),e,q));
  assert.equal(out.turn.actions,0);
  assert.deepEqual(out.legacyPending.choice,q);
  assert.equal(R.restore(f.read(),out.balances[actor]).pools[q.pool].remaining,0);
  assert.equal(s.casters[actor].pools[q.pool].remaining,1);
  if(level===5)assert.equal(out.casters[actor].pools[mtf+'-enlarge-reduce'].remaining,1);
  rows.push({actor,group:mtf,level,status:'private-payment',id,mode,rank:q.rank,stat:q.stat,
    ordinary:false,pending:true,denied:level===3?['reduce','direct-sunlight']:['other-target']});
}
self('hero',3,'enlarge-reduce','enlarge');
self('ally',5,'invisibility','invisible');
const groups=new Set(rows.map(v=>v.group)).size;
assert.equal(groups,7);
console.log(JSON.stringify({edition:lib.edition,revision:54,register:L.digest,groups,rows,
  exclusions:[{group:npc,reason:'NPC only'},{group:parent,reason:'no parent entitlement'},
    {group:mtf,reason:'no ordinary grant, dispatcher pending'}]}));
