'use strict';
// One synthetic acquisition per group. No personal campaign records.
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const F=require('../campaign/dm-spell-insignia.cjs'),T=require('../campaign/dm-spell-traits.cjs');
const X=require('../campaign/dm-spell-funding.cjs'),A=require('../campaign/spell-access.cjs');
const R=require('../campaign/dm-spell-rights.cjs'),L=require('../campaign/dm-spell-lists.cjs');
const C=require('../game/spell-components.js'),{record,wizard,host}=require('./dm-spell-access.cjs');
const {source}=require('./dm-spell-eligibility.cjs');
const mark='feat-erlw-aberrant-dragonmark',cards='feat-bmt-cartomancer',rune='feat-bgg-rune-shaper';
const mascot='feat-scc-strixhaven-mascot',gnome='feat-mtf-svirfneblin-magic',hand='feat-tce-telekinetic';
const cold=x=>JSON.parse(JSON.stringify(x)),peer=x=>x==='hero'?'ally':'hero';
function grant(r,group,data={},since=4){
  const {actor,books}=r.policy,book=L.get(group).source;
  if(!books.includes(book))books.push(book);
  r.insignia=[{actor,group,verified:true,since,...data}];
  return r;
}
const fighter=actor=>record(actor,'fighter',4);
const pair=r=>host({[r.policy.actor]:r,[peer(r.policy.actor)]:fighter(peer(r.policy.actor))});
const inventory=(items=[])=>({items,canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[]});
const rest=(h,actor,id)=>X.recover(h,{edition:lib.edition,actor,id,kind:'long',verified:true,outcome:'complete',
  revision:h.revision,serial:h.balances[actor].serial});
function run(){
  const rows=[];
  let refusals=0;
  const no=f=>{assert.throws(f);refusals++};
  function deny(r,change){
    const bad=cold(r);change(bad,bad.insignia[0]);
    const before=cold(bad);no(()=>X.rebuild(lib,bad));assert.deepEqual(bad,before);
  }
  function example(r,ids,stat){
    const {actor,group}=r.insignia[0],p=X.rebuild(lib,r);
    const grants=p.grants.filter(g=>g.provider===group);
    assert.deepEqual(grants.filter(g=>g.mode!=='slot').map(g=>g.id),ids);
    for(const g of grants){
      assert.equal(g.stat,stat);assert.equal(g.dc,stat===null?null:8+p.proficiency+r.mods[stat]);
    }
    rows.push({actor,group,stat,ids});
    return p;
  }
  {
    const r=grant(fighter('hero'),mark,{unmarked:true,increase:{stat:'con',before:13,after:14},
      cantrip:'fire-bolt',first:'shield'});
    const p=example(r,['fire-bolt','shield'],'con'),g=A.funding(p,'shield')[0];
    assert.equal(g.mode,'use');assert.equal(p.pools[g.pool].reset,'short');
    const spent=A.spend(p,g);no(()=>A.spend(spent,g));
    const hist=R.record(R.begin(p),spent,0);
    const after=R.recover(hist,{id:'brief',actor:p.actor,serial:1,kind:'short',outcome:'complete',edition:lib.edition});
    assert.deepEqual(R.restore(p,after),p);
    deny(r,(r,f)=>f.unmarked=false);deny(r,(r,f)=>f.first='bless');
    deny(r,(r,f)=>f.increase.after=15);deny(r,(r,f)=>f.actor='ally');
    deny(r,(r,f)=>f.since=5);deny(r,(r,f)=>r.insignia.push(f));
  }
  {
    const r=grant(source('ally','wizard',5),cards);
    const p=example(r,['prestidigitation'],null);
    const [g]=p.grants.filter(t=>t.provider===cards);
    assert.deepEqual([g.mode,g.attack,g.rank,g.pool],['cantrip',null,0,null]);
    const spec={verbal:true,somatic:true};assert.deepEqual(T.components(p,g,spec),spec);
    no(()=>X.rebuild(lib,grant(fighter('hero'),cards)));deny(r,(r,f)=>f.ace='fireball');
  }
  {
    const r=grant(fighter('hero'),hand,{increase:{stat:'int',before:15,after:16},
      prior:{actor:'hero',level:4,verified:true,provider:'race-phb-elf-high'}});
    r.origins=[{actor:'hero',since:1,verified:true,group:'race-phb-elf-high',picks:['mage-hand']}];
    const p=example(r,['mage-hand'],'int'),[plain,silent]=A.funding(p,'mage-hand');
    const spec={verbal:true,somatic:true};
    assert.deepEqual(T.components(p,plain,spec),spec);
    assert.deepEqual(T.components(p,silent,spec),{verbal:false,somatic:false});
    assert.equal(silent.handRange,60);
    deny(r,r=>delete r.origins);
    no(()=>T.components(p,{...silent,handRange:300},spec));
  }
  {
    const r=grant(wizard('ally'),rune,{runes:['dragon'],ability:'cha'},1);
    const plain=example(r,['comprehend-languages'],'cha');
    assert.equal(A.funding(plain,'chromatic-orb').length,0);
    deny(r,(r,f)=>f.runes.push('hill'));
    const h=rest(pair(r),'ally','night');
    const a={actor:'ally',revision:h.revision,serial:h.balances.ally.serial,verified:true,
      inscription:{actor:'ally',verified:true,instance:'shirt',rest:'night',level:1,
        touched:true,nonmagical:true,rune:'dragon'},
      item:{instance:'shirt',holder:'ally',verified:true,worn:true,destroyed:false}};
    const p=F.inscribed(lib,h,a),[free,slot]=A.funding(p,'chromatic-orb');
    assert.deepEqual([free.mode,slot.pool],['use','slot-1']);
    const spec={verbal:true,somatic:true,material:{id:'diamond',minCopper:5000}};
    assert.deepEqual(T.components(p,free,spec),{verbal:true,somatic:true});
    assert.deepEqual(T.components(p,slot,spec),spec);
    const paid=A.spend(p,free),next=cold(h);
    next.balances.ally=F.runeRecord(lib,h,a,free,paid);next.revision++;
    const newA={...a,revision:next.revision,serial:next.balances.ally.serial};
    assert.deepEqual(A.funding(F.inscribed(lib,cold(next),newA),'chromatic-orb'),[slot]);
    no(()=>F.runeRecord(lib,next,a,free,paid));
    no(()=>F.inscribed(lib,h,{...a,item:{...a.item,worn:false}}));
    const dawn=rest(next,'ally','dawn');
    no(()=>F.inscribed(lib,dawn,{...a,revision:dawn.revision,serial:dawn.balances.ally.serial}));
    rows.at(-1).conditional=['chromatic-orb'];
  }
  {
    const r=grant(fighter('hero'),mascot);
    r.additionalFeats=[{actor:'hero',group:'feat-scc-strixhaven-initiate',since:1,verified:true,
      option:'lorehold-1',first:'bless',ability:'cha'}];
    deny(r,r=>delete r.additionalFeats);
    const p=example(r,[],null),h=pair(r);
    assert.deepEqual(A.funding(p,'find-familiar'),[]);
    const a={actor:'hero',verified:true,serial:0,revision:h.revision,templateApproved:true,
      form:'spirit-statue',template:'statue',noFamiliar:true,unoccupied:true,pathClear:true,
      feet:10,timeApproved:true,seconds:4200,brazier:'bowl',brazierReady:true,
      components:inventory([{id:'bowl',type:'brass-brazier',quantity:1,owner:'hero'},
        {id:'herbs',type:'incense-charcoal-herbs',quantity:1,copper:1000,owner:'hero'}])};
    const offer=F.ritual(lib,h,a);
    assert.deepEqual([offer.grant.id,offer.grant.mode,offer.grant.form,offer.seconds,offer.quote.consume],
      ['find-familiar','ritual','spirit-statue',4200,true]);
    assert.equal(C.pay({...p,components:a.components},offer.quote).components.items[1].quantity,0);
    no(()=>F.ritual(lib,h,{...a,form:'pest'}));
    no(()=>F.ritual(lib,h,{...a,seconds:4199}));
    no(()=>F.ritual(lib,h,{...a,noFamiliar:false}));
    const cheap=cold(a);cheap.components.items[1].copper=999;no(()=>F.ritual(lib,h,cheap));
    rows.at(-1).conditional=['find-familiar'];rows.at(-1).limit='ritual-preflight-only';
  }
  {
    const r=grant(fighter('ally'),gnome,{lineage:{actor:'ally',verified:true,since:1,race:'Gnome',subrace:'Deep'}});
    const p=example(r,['nondetection','blindness-deafness','blur','disguise-self'],'int');
    deny(r,(r,f)=>f.lineage.subrace='Rock');
    assert(p.grants.slice(1).every(g=>p.pools[g.pool].reset==='long'&&p.pools[g.pool].max===1));
    const rule=require('../campaign/spell-levels/3/nondetection.cjs');
    const {state:s,choice,scene}=require('./spell-world/pilot.cjs').load('ally','field',false);
    const h=pair(r),[offer]=X.query(lib,h,'ally','nondetection').routes;
    Object.assign(s,{places:{room:{authorized:true}},sceneStamp:'trial.1',areas:{},turnNo:1,
      spellItems:[],spellAwards:[]});
    for(const u of Object.values(s.units))Object.assign(u,{place:'room'});
    s.casters.ally={...X.project(lib,h,offer),components:inventory()};
    const q={...choice,id:rule.id,rank:3,provider:gnome,targets:['ally'],decision:'ward',mode:'use'};
    const proof={actor:'ally',revision:s.revision,stamp:s.sceneStamp,place:'room',reviewed:true,
      spell:rule.id,rank:3,subjects:['ally'],kind:'creature',touch:true};
    const engine=require('../campaign/spell-decision.cjs').create(lib,scene,[rule.handler(()=>({ward:proof}))]);
    const changed={...q,targets:['hero']};proof.subjects=changed.targets;
    assert.throws(()=>engine.quote(s,changed),/self only/);refusals++;
    proof.subjects=q.targets;
    const quote=engine.quote(s,q),noRoll=()=>assert.fail('unexpected roll');
    const paid=engine.commit(s,q,quote,null,noRoll);
    assert.deepEqual([paid.effects[0].target,paid.effects[0].until,paid.turn.actions],['ally',28800,0]);
    const out=X.settle(lib,h,offer,s,paid,noRoll);
    assert.deepEqual(X.restore(lib,cold(out.host),'ally'),p);
    rows.at(-1).settled='nondetection';
  }
  return {edition:lib.edition,revision:L.digest,groups:new Set(rows.map(row=>row.group)).size,rows,refusals};
}
if(require.main===module)console.log(JSON.stringify(run(),null,2));
module.exports={run};
