'use strict';
const rule=require('../../../campaign/spell-levels/3/summon-fey.cjs');
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {board,cold,seats,one,modes,paid,veto,release,ev,advance,Summons}=require('./conjure-animals.cjs');
// Check independent rank tables against measured bodies in disposable
// journals. Actual special actions and damage remain with the encounter.
function checkContracts(r,spellPage,species,forms,material,copper,expected){
  const retained=one(r.id),records=[];
  eq(retained.decisions.facets.map(([id])=>id),forms);
  for(const k of seats)for(const rank of retained.castRanks)for(const mode of modes){
    const f=board(r,k,rank,mode),{proof,state:s,q,engine}=f;
    const big=species==='fiendish-spirit';
    const at=big?f.open.find(p=>[0,1].every(a=>[0,1].every(b=>
      f.open.some(t=>t.q===p.q+a&&t.r===p.r+b)))):f.open[0];
    assert(at);
    Object.assign(proof,{positions:[at],profile:'spirit'});
    const component={id:'focus',owner:k,copper,quantity:1,type:material};
    s.casters[k].components.items=[component];
    const grant=s.casters[k].grants.find(g=>g.id===r.id&&g.mode==='slot'&&g.rank===rank);
    assert(grant);
    for(const form of forms){
      eq(r.request(rank,form),{id:r.id,source:'tce',spellPage,species,rank,form,material,copper,
        order:'after-caster',default:'dodge'});
      proof.form=form;
      delete s.summonSheets.spirit;
      assert.throws(()=>engine.quote(s,q),/Missing reviewed summon sheet/);
      s.summonSheets.spirit={...r.profile(rank,form),allowed:[r.id],reviewed:true,attack:grant.attack,
        dc:grant.dc,privateAction:'unpublished'};
      const out=paid(f),g=out.summons[ev(out).group],target=g.members[0],u=out.units[target];
      eq(g.members.length,1);eq(g.order,'after-caster');assert(!Object.hasOwn(g,'initiative'));
      eq([u.species,u.rank,u.form,u.maxHp,u.width],[species,rank,form,u.hp,big?2:1]);
      eq([u.dex,u.initiative,u.spellAttack,u.spellDC,u.attacks],[16,3,grant.attack,grant.dc,[1,2,2,3,3][rank-3]]);
      eq([u.page,u.type,u.size,u.ac,u.hp,u.speed,u.climb,u.fly,u.hover],expected(rank,form));
      assert(!Object.hasOwn(u,'privateAction'));eq(u.position,at);
      const step={target,round:1,after:k};
      assert.throws(()=>Summons.turn(out,ev(out,{...step,after:f.other})));
      const passive=Summons.turn(cold(out),ev(out,step));
      eq(passive.lastSummonTurn.order,'dodge');eq(passive.turn,out.turn);
      assert.throws(()=>Summons.turn(passive,ev(passive,step)));
      const words=ev(out,{verbal:true,order:'guard',heard:[target],targets:[target]});
      assert.throws(()=>Summons.command(out,{...words,verbal:false}));
      const ordered=Summons.command(out,words);eq(ordered.turn,out.turn);
      eq(Summons.turn(ordered,ev(ordered,step)).lastSummonTurn.order,'guard');
      eq(release(out).units,s.units);
      const gone=cold(out);gone.units[target].hp=0;eq(Summons.reconcile(gone).units,s.units);
      advance(out,3599);assert(Summons.reconcile(out).units[target]);
      advance(out,1);eq(Summons.reconcile(out).units,s.units);
      if(rank===3&&mode==='field'&&form===forms[0])veto(f,[]);
      records.push([k,rank,mode,form,u.ac,u.hp]);
    }
    const refuse=x=>assert.throws(()=>engine.quote(x,q),err=>!/Missing reviewed summon sheet/.test(err.message));
    component.copper--;refuse(s);component.copper++;
    proof.form='unspecified';refuse(s);proof.form=forms[0];refuse(s);proof.form=forms.at(-1);
    proof.profile='sprite';refuse(s);proof.profile='spirit';
    for(const edit of [x=>x.casters[k].grants=[],x=>x.summonSheets.spirit.reviewed=false,
      x=>x.summonSheets.spirit.hp++,x=>x.summonSheets.spirit.attack++,x=>x.summonSheets.spirit.rank++,
      x=>x.summonSheets.spirit.width++,x=>x.summonSheets.spirit.attacks++,
      x=>x.units.guardian.position={q:at.q+Number(big),r:at.r+Number(big),z:0}]){
      const bad=cold(s);edit(bad);refuse(bad);
    }
    assert.throws(()=>r.request(rank,'unspecified'));assert.throws(()=>r.request(r.level-1,forms[0]));
  }
  return {id:r.id,records,profile:species,retainedCp:copper};
}
function run(){
  return checkContracts(rule,112,'fey-spirit',['fuming','mirthful','tricksy'],'gilded-flower',30000,
    rank=>[112,'fey','small',[15,16,17,18,19][rank-3],[30,40,50,60,70][rank-3],40,0,0,false]);
}
module.exports={run,checkContracts};
if(require.main===module)console.log(JSON.stringify(run()));
