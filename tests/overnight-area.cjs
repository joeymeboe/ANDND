'use strict';
// Disposable party with the shipping square board. Do not open an actual journal.
const a=require('node:assert/strict'),path=require('node:path');
const base=require.main===module&&process.argv[2]?require('../campaign/mapmaking/v2/release/manage.cjs').release(process.argv[2]):path.resolve(__dirname,'..');
const load=id=>require(path.join(base,'campaign',id+'.cjs'));
const E=load('dm-house-events43'),C=load('game-runtime').Characters,K=C.house43.creator,B=load('dm-house-board43').bind();
const p=K.defaults('sorcerer');p.picks['class-known']=['burning-hands','thunderwave'];
const draft=K.party(K.adjust(p),K.adjust({...K.defaults('bard'),name:'Mara',origin:'Elf'}));
function start(seed){
  const s=E.start({inventory:{entry:'yard'}},{seed,play:'a'.repeat(32),partyBuild:draft});
  s.fight={party:['hero','ally'],hp:[37]};
  B.create(s,s.fight,[]);B.advance(s,null,[]);
  return s;
}
function snapshot(s){
  const offers=[];
  B.options(s,(op,key,label,verb)=>offers.push({op,key,label,verb,id:E.tag([s.actor,s.fight.board.sequence,op,key])}));
  return {areaAim:B.areaAim(s,offers),offers};
}
function examples(){
  return [1,2].map(seed=>{
    const s=start(seed),{areaAim,offers}=snapshot(s);
    return {areaAim,actions:offers.map(({id,label,verb})=>({id,label,verb})),actor:s.actor};
  });
}
module.exports={examples};
if(require.main===module){
  const spells=new Set();let count=0,risk=0;
  for(const seed of [1,2]){
    const s=start(seed),before=structuredClone(s),{areaAim:w,offers}=snapshot(s);
    a.deepEqual(s,before);
    a.deepEqual(snapshot(JSON.parse(JSON.stringify(s))).areaAim,w);
    a.equal(B.areaAim({...s,pending:{}},offers),undefined);
    const unit=s.fight.board.units[s.actor];
    a.deepEqual(w.at,[unit.q,unit.r]);
    const offered=new Set(offers.filter(o=>['thunderwave','burning-hands','faerie-fire'].includes(o.key.aim?.action)).map(o=>o.id));
    for(const group of w.groups)for(const point of group.points){
      count++;a(offered.delete(point.id));spells.add(group.name);
      a.deepEqual(Object.keys(point).sort(),['cells','foes','friends','id','q','r']);
      const key=offers.find(r=>r.id===point.id).key;
      a.deepEqual(key.aim.cell,{q:point.q,r:point.r});a.equal(group.slot,key.aim.slot);
      if(group.shape!=='cube'){
        a.equal(Math.abs(w.at[0]-point.q)+Math.abs(w.at[1]-point.r),1);
        a(!point.cells.some(([q,r])=>q===unit.q&&r===unit.r));
      }
      for(const [q,r] of [...point.friends,...point.foes])a(point.cells.some(c=>c[0]===q&&c[1]===r));
      if(point.friends.length)risk++;
      const copy=structuredClone(s),replay=structuredClone(s),rows=[],again=[];
      B.advance(copy,key,rows);B.advance(replay,key,again);
      a.deepEqual(copy,replay);a.deepEqual(rows,again);
      a.equal(copy.sheets[s.actor].slots[group.slot-1],s.sheets[s.actor].slots[group.slot-1]-1);
    }
    a.equal(offered.size,0);a.deepEqual(s,before);
  }
  a.equal(spells.size,3);a(risk);
  console.log('PASS area offers, both seats, cold selection, identical roll replay and single slot',count,'party risk',risk);
}
