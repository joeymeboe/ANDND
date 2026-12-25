// Shared deterministic player for the encounter and exploration matrices.
module.exports=(T,M,act)=>function choose(b){
  const a=b.units[b.active],all=Object.values(b.units);
  if(b.pending?.kind==='tie')return {kind:'tie',target:'hero'};
  if(b.pending)return {kind:'react',accept:true};
  if(a.cls==='wolf'||!a.hp)return {kind:'auto'};
  const list=T.actions(b),can=id=>list.some(x=>x.id===id&&!x.reason);
  if(can('stand'))return act('stand');
  const down=all.find(t=>!t.hp&&t.cls!=='wolf'&&!t.dead);
  if(down&&can('potion')&&M.distance(a,down)<=5)return act('potion',{target:down.id});
  if(a.hp<a.maxHp-6&&can('wind'))return act('wind');
  const wolves=all.filter(t=>t.hp&&t.cls==='wolf').sort((p,q)=>M.distance(p,a)-M.distance(q,a));
  const adjacent=wolves.find(t=>M.distance(t,a)===5);
  if(can('strike')&&adjacent)return act('strike',{target:adjacent.id});
  if(a.cls==='wizard'&&a.action&&wolves.length){
    const target=wolves.find(t=>M.sight(b,a,t).visible);
    if(target){
      const slot=a.slots.findLastIndex(n=>n>0)+1;
      if(slot)return act('magic-missile',{slot,targets:[target.id]});
      return act('fire-bolt',{slot:0,target:target.id});
    }
  }
  if(can('strike')&&wolves.length&&a.move){
    const plans=M.get(b.map).cells.filter(c=>M.distance(wolves[0],c)===5)
      .map(c=>M.route(b,a.id,c)).filter(p=>p&&p.cost<=a.move).sort((p,q)=>p.cost-q.cost);
    if(plans.length)return act('move',{cell:plans[0].path.at(-1)});
  }
  if(!a.action&&!a.extra&&can('surge'))return act('surge');
  return act('end');
};
