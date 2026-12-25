'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,batch,cold,confirm,noRoll,advance,denied}=require('./water-walk.cjs');
const {object,point}=require('./nondetection.cjs');
const rule=require('../../../campaign/spell-levels/3/daylight.cjs');
const W=require('../../../campaign/spell-world/targets.cjs');
const p=(q,r=4,z=0)=>({q,r,z});
const proof=s=>({revision:s.revision,stamp:s.sceneStamp,place:'waterfront',reviewed:true});
const darkness=(rank,instance,cells=[p(2)])=>({spell:'darkness',rank,instance,concentration:true,
  target:'guardian',caster:'guardian',start:0,until:600,shade:{place:'waterfront',reviewed:true,cells}});
function radii(s,from,cells,clear=true){
  const rays=cells.map(to=>({from,to,clear,visible:false,cover:clear?0:null}));
  return W.field({id:'field',revision:s.revision,feet:5,entities:[],observers:{},cells,rays});
}
function run(){
  const records=batch(rule,f=>{
    point(f);f.proof.darknessReviewed=true;
    f.state.effects=[darkness(3,6),{...darkness(4,7),caster:f.other}];
  },({view,q},after)=>{
    const scene=view(after,q.actor);
    eq(after.effects.map(e=>e.instance),[7,2]);
    eq(rule.illuminate(after,scene,proof(after),p(2)),'bright');
    after.effects[1].suppressed=true;eq(rule.illuminate(after,scene,proof(after),p(2)),'none');
    delete after.effects[1].suppressed;
    advance(after,3600);eq(rule.illuminate(after,scene,proof(after),p(2)),'none');
  });
  for(const actor of ['hero','ally']){
    const get=()=>fixture(rule,actor,3,'field',{darknessReviewed:true});
    const f=get();point(f);
    const s=confirm(f),from=p(2),cells=[from,p(14),p(15),p(26),p(27),p(2,4,13)];
    const scene=radii(s,from,cells);
    eq(cells.map(to=>rule.illuminate(s,scene,proof(s),to)),['bright','bright','dim','dim','none','dim']);
    eq(rule.illuminate(s,radii(s,from,cells,false),proof(s),cells[1]),'none');
    s.effects.push(darkness(2,9,[p(15)]));
    assert.throws(()=>rule.reconcile(s,scene,proof(s)));
    s.effects[1].shade.dimOverlap=false;eq(rule.reconcile(s,scene,proof(s)),s);
    const x=get(),book=object(x,{heldBy:null,wornBy:null,carriedBy:null,opaqueCover:false});
    const after=confirm(x);
    denied(x,[s=>s.units.book.wornBy=x.other,s=>s.units.book.carriedBy=x.other,
      s=>s.units.book.destroyed=true,s=>s.units.book.hidden=true,s=>s.casters[actor].grants=[]]);
    const lit=to=>rule.illuminate(after,x.view(after,actor),proof(after),to);
    eq(lit(from),'bright');
    after.units.book.opaqueCover=true;eq(lit(from),'none');
    after.effects.push(darkness(2,22));
    eq(rule.reconcile(after,x.view(after,actor),proof(after)),after);
    after.units.book.opaqueCover=false;
    const next=rule.reconcile(cold(after),x.view(after,actor),proof(after));
    eq(next.effects.map(e=>e.spell),['daylight']);
    assert.throws(()=>rule.reconcile(next,x.view(next,actor),proof(after)));
    after.units.book.carriedBy=x.other;
    const at=after.units[x.other].position,cells2=[from,at,p(15)];
    const v=radii(after,at,cells2);
    eq(rule.illuminate(after,v,proof(after),p(15)),at.q===3?'bright':'dim');
    book.position={...x.state.units[actor].position};book.heldBy=actor;
    eq(confirm(x).effects[0].target,'book');
    const bad=get();point(bad);
    const old=bad.engine.quote(bad.state,bad.q);bad.proof.point=p(3,2);
    assert.throws(()=>bad.engine.commit(bad.state,bad.q,old,null,noRoll));
    bad.proof.point=p(200);assert.throws(()=>bad.engine.quote(bad.state,bad.q));
  }
  return {id:rule.id,records,radiiFeet:[60,120],darknessRemoved:[2,3],darknessRetained:[4],itemCasts:4};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
