'use strict';
const assert=require('node:assert/strict');
const {p,unit}=require('../../spell-world/scenes.cjs');
const spell=require('../../../campaign/spell-levels/6/chain-lightning.cjs');
const names=['first','book','north','south','last'];
const positions=[p(30,0),p(36,0),p(30,-6),p(30,6),p(24,0)];
function field(){
  const entities=[unit('hero',p(0,0),'ally'),...names.map((id,i)=>
    unit(id,positions[i],'enemy',id==='book'?'object':'creature')),unit('far',p(37,0))];
  return {id:'fixture',revision:1,cells:entities.map(u=>u.position),entities,
    ray:from=>({visible:from.q===0,clear:true,cover:0}),known:()=>true,knownPoint:()=>true};
}
function verify(){
  for(const rank of [6,7]){
    const {target,damage}=spell.spec({rank});
    assert.deepEqual(damage,{type:'lightning',count:10,sides:8});
    const cast=(ids,s=field())=>spell.bind(s,'hero',target,ids).result.ids;
    for(let n=1;n<=rank-2;n++){
      const selected=names.slice(0,n);assert.deepEqual(cast(selected),selected);
    }
    assert.throws(()=>cast([]));
    assert.throws(()=>cast(['first','book','far']));
    assert.throws(()=>cast(['first','first']));
    assert.throws(()=>cast(['book']));
    assert.throws(()=>cast(['first'],{...field(),ray:()=>({clear:true,visible:false,cover:0})}));
    assert.throws(()=>cast(['first','book'],{...field(),ray:a=>a.q===0?{visible:true,clear:true,cover:0}:
      {clear:false,visible:false,cover:Infinity}}));
    if(rank===6)assert.throws(()=>cast(names));
  }
  console.log('PASS Chain Lightning 6–7. Visible primary, secondary object, exact 30-foot spokes, unique IDs, blocked and recursive reach refused.');
}
if(require.main===module)verify();
module.exports={field,names,spell};
