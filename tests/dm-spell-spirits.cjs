'use strict';
const {assert,point,add,cold,site,commit,sha}=require('./dm-spell-ceremony.cjs');
const S=require('../campaign/spell-rulings/summons.cjs'),F=require('../campaign/spell-focus.cjs');
const lookup=s=>({opaque:s.localChoice});
const variants={
 'summon-aberration':['beholderkin','slaad','star-spawn'],
 'summon-construct':['clay','stone','metal'],
 'summon-elemental':['earth','fire','water','air'],
 'summon-draconic-spirit':['gem','metallic','chromatic'],
 'summon-celestial':['defender','avenger'],'spirit-of-death':['reaper']
};
function build(h,form,actor='hero',rank=h.level,context='board'){
  const f=site(h.handler(lookup),actor,rank,context),{s,a}=f;
  const p=s.casters[actor],g=p.grants.find(t=>t.id===h.id&&t.rank===rank&&t.mode==='slot');
  const {material,copper}=h.request(rank,form);
  add(f,material,copper);
  const receipt='approved-for-test',body=h.sheet(g,{approved:true,receipt,rank,form});
  s.summonSheets={selected:body};
  Object.assign(a,{subjects:[],profile:'selected',form,receipt,rosterApproved:true,positions:[point(2)]});
  if(h.resist)a.shared=form==='gem'?'force':'cold';
  if(h.level===5)for(const i of [2,3])s.places.room.cells.push({...point(i),r:1});
  return f;
}
function run(h,hpAtBase,step,ac){
  const outputs=[],forms=variants[h.id];
  assert.deepEqual([...h.forms].sort(),[...forms].sort());
  for(const form of forms)for(const actor of ['hero','ally'])for(let rank=h.level;rank<=7;rank++)
    for(const context of ['field','room','board']){
      const f=build(h,form,actor,rank,context),{s,q,engine,other}=f;
      const before=cold(s),out=commit(f),key='slot-'+rank;
      assert.deepEqual(out,engine.commit(cold(s),cold(q),cold(engine.quote(s,q)),null,()=>assert.fail()));
      assert.deepEqual(s,before);
      assert.equal(s.casters[actor].pools[key].remaining-out.casters[actor].pools[key].remaining,1);
      assert.deepEqual(s.casters[actor].components,out.casters[actor].components);
      assert.deepEqual(out.casters[other],s.casters[other]);
      const {group,instance}=out.last.local,g=out.summons[group],k=g.members[0],u=out.units[k];
      assert.equal(u.hp,hpAtBase+step*(rank-h.level));
      assert.equal(u.ac,ac+rank+(form==='defender'?2:0));
      assert.equal(u.width,h.level===5?2:1);
      assert.equal(g.order,'after-caster');assert.equal(g.until,3600);assert.equal(g.members.length,1);
      const e={actor,group,instance,reviewed:true,after:actor,round:1,stamp:s.sceneStamp,
        target:k,revision:out.revision};
      const attacks=h.attacks(out,e);
      assert.equal(attacks.count,Math.floor(rank/2));assert.equal(attacks.dc,u.spellDC);
      assert.equal(attacks.attack,s.casters[actor].attack);
      assert.equal(S.turn(out,e).lastSummonTurn.order,'dodge');
      const order=S.command(out,{...e,targets:[k],order:'guard',heard:[k],verbal:true});
      const next=S.turn(order,{...e,revision:order.revision});
      assert.equal(next.lastSummonTurn.order,'guard');
      assert.throws(()=>S.turn(next,{...e,revision:next.revision}));
      if(h.resist){
        assert.deepEqual(h.resist(out,actor),[f.a.shared]);assert.deepEqual(h.resist(out,other),[]);
      }
      F.release(next,actor);
      assert(!S.reconcile(next).units[k]);
      if(h.resist)assert.deepEqual(h.resist(next,actor),[]);
      outputs.push({actor,rank,form,context,hp:u.hp,ac:u.ac,digest:sha(out)});
    }
  const f=build(h,forms[0]),{s,engine,q}=f,quote=engine.quote(s,q);
  for(const mutate of [x=>x.summonSheets.selected.hp++,x=>x.summonSheets.selected.rank++,
    x=>x.localChoice.rosterApproved=false,x=>x.localChoice.form='wrong',
    x=>x.localChoice.positions=[point(7)],x=>x.casters.hero.components.items.at(-1).copper--,
    x=>x.blocked=true,x=>x.localChoice.receipt='other',x=>delete x.summonSheets,
    x=>x.localChoice.shared='unavailable',x=>x.localChoice.actor='ally']){
    const t=cold(s);mutate(t);
    assert.throws(()=>engine.quote(t,q));
    assert.throws(()=>engine.commit(t,q,quote,null,()=>assert.fail()));
  }
  console.log(JSON.stringify({id:h.id,outputs}));
}
module.exports={build,run};
