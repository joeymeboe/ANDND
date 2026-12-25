'use strict';
// Extend only the compact reader's reviewed menu. Discover the menu from
// existing creation and replacement choices, independently of levels 4–5.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {Characters:C}=require('../../game-runtime.cjs');
const {common,levels}=require('../mystic/ua-class/index.cjs');
const {orderById,tiers,preview}=require('../mystic/powers.cjs');

function generate(){
  const K=C.creator2,draft=K.defaults('mystic');
  const orders=Object.keys(K.options(draft).fields.find(f=>f.id==='mystic-order').options)
    .filter(id=>id!=='clairvoyant');
  const known=new Set();
  for(const order of orders){
    const d=K.adjust({...draft,picks:{...draft.picks,'mystic-order':[order]}});
    const {actor,profile}=K.review(d,'hero');
    assert.equal(profile.mystic.order,order);
    const {disciplines}=profile.mystic.learning;
    const replace=C.growth.options(actor,2).fields.find(f=>f.id==='mystic-from');
    const from=disciplines.find(k=>Object.hasOwn(replace.options,k));
    const menu=C.growth.options(actor,2,{'mystic-from':[from]}).fields.find(f=>f.id==='mystic-to');
    for(const id of [...disciplines,...Object.keys(menu.options)])known.add(id);
  }
  const later=levels.slice(3,5).map(({level,psi,limit})=>{
    const active=rows=>rows.filter(f=>f.level<=level).map(f=>f.id);
    const paths=Object.fromEntries(orders.map(id=>[id,active(orderById.get(id).features)]));
    const held={};
    for(const r of tiers)if(known.has(r.power)&&!r.levels[2].length&&r.levels[level-1].length)
      (held[r.power]??=[]).push(r.mode);
    return {level,psi,limit,common:active(common),paths,held};
  });
  const wards={};
  const sheet={level:5,profile:{scores:{int:18}},learning:{disciplines:[...known]}};
  for(const {power:id,mode,levels:prices} of tiers){
    if(!['soothing-presence','exp-exaltation'].includes(mode))continue;
    for(const cost of prices[4].filter(n=>!prices[2].includes(n))){
      const result=preview(sheet,{id,mode,cost});
      assert(!result.reasons.length&&Number.isSafeInteger(result.info.effect.temp));
      (wards[mode]??={})[cost]=result.info.effect.temp;
    }
  }
  const {replace,options,reset}=common.find(f=>f.id==='strength-of-mind');
  return {levels:later,wards,mind:{replace,options,reset}};
}

if(require.main===module){
  const file=require.resolve('../../../game/mystic-orders10.js');
  const source=fs.readFileSync(file,'utf8'),growth=generate();
  const pattern=/^  const growth=\{.*\};$/gm;
  assert.equal(source.match(pattern)?.length,1,'Expected one compact Mystic level table');
  const next=source.replace(pattern,()=>`  const growth=${JSON.stringify(growth)};`);
  if(process.argv[2]==='--write'&&next!==source)fs.writeFileSync(file,next);
  else assert(next===source,'Compact Mystic levels differ. Review the sources and regenerate with --write.');
  console.log('Mystic levels 4–5 · '+Object.keys(growth.levels[0].paths).length+' Orders · '+Object.keys(growth.wards).length+' scaled wards');
}
module.exports={generate};
