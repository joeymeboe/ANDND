'use strict';
const {fixture}=require('./journey54.cjs');
const C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const assert=require('node:assert/strict');
function trained(seed=7){
 const d=K.defaults('rogue');d.picks['bg-tool-replacement']=['smith'];
 const f=fixture({seed,partyBuild:K.party(d,K.defaults('wizard'))});
 f.train((a,{level,picks})=>{
  if(a.cls==='wizard'&&level===5){
   picks['growth-spell-book'][0]='fireball';
   picks['growth-spell-prepared'][8]='fireball';
  }
 });
 return f;
}
function resolve(f,verbose=false){
 for(let t=0;t<96&&f.state.play.fight;t++){
  const s=f.state.play,g=s.fight,actions=f.offers(),q=actions.filter(v=>v.target?.action!=='move');
  const aid=q.filter(v=>v.target.action==='fireball'&&!v.label.includes('Also hits')&&!v.label.includes('Ignites')&&g.hp.filter(Boolean).length>=2).sort((a,b)=>parseInt(b.label.match(/(\d+) foes/)[1])-parseInt(a.label.match(/(\d+) foes/)[1]))[0];
  const a=aid??['shield','decline','shoot','missile','strike','ray-of-frost','sacred-flame','dodge','end'].map(id=>q.filter(v=>v.target.action===id).at(-1)).find(Boolean)??q[0];
  if(verbose)console.log(s.actor,a?.label,g.hp.join('/'),s.sheets.hero.hp,s.sheets.ally.hp);
  f.act(a);
 }
 assert(!f.state.play.fight);assert(!f.state.play.ending);
}
function lab(seed=7,checkpoint=()=>{}){
 const f=trained(seed);
 const go=id=>f.reach('mine-'+id);
 checkpoint('prepared',f);go('den-patrol-sneak');go('den-vault-pick');checkpoint('unlocked',f);
 go('powder');checkpoint('guards',f);resolve(f);checkpoint('powder',f);
 go('cistern');go('cistern-dies-salvage');checkpoint('jugs',f);
 for(const step of ['fill5','pour5','empty3','pour5','fill5','pour5','place5'])go('cistern-basin-'+step);
 checkpoint('drained',f);go('smith');go('lab');go('lab-table-cache');checkpoint('vials',f);
 return f;
}
function finish(seed=7,checkpoint=()=>{},verbose=false){
 const f=lab(seed,checkpoint),go=id=>f.reach('mine-'+id);
 go('smith');f.act(f.offers().find(v=>v.op==='rest'&&v.target.kind==='long'));go('smith-construct-signal');checkpoint('smith',f);resolve(f,verbose);
 checkpoint('forge',f);go('smith-forge-plans');go('smith-forge-rifle');
 f.act(f.offers().find(v=>v.op==='switch'));go('smith-forge-blunderbuss');checkpoint('armed',f);
 f.act(f.offers().find(v=>v.op==='rest'&&v.target.kind==='long'));go('trove');go('trove-hoard-open');checkpoint('mage',f);resolve(f,verbose);
 go('trove-hoard-take');go('trove-hoard-finish');checkpoint('finish',f);return f;
}
module.exports={trained,resolve,lab,finish};
if(require.main===module){
 const f=finish(Number(process.argv[2]??7),(id,f)=>console.log(id,f.commands.length),true);
 f.resume();
}
