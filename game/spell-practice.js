// Spell slots, preparation, filters and usage for the current wizard.
const SpellPractice = (() => {
  const maximum = [4, 3, 2];
  const order = {low:'Level ↑', high:'Level ↓', recent:'Recently used', often:'Most used'};
  const groups = {
    level: ['Cantrip', 'Level 1', 'Level 2', 'Level 3'],
    action: ['Action', 'Bonus action', 'Reaction'],
    cost: ['No slot', 'Uses a slot']
  };
  const fields = Object.keys(groups);
  const clean = () => ({level:[], action:[], cost:[], available:false});
  const initial = () => ({sort:'low', filters:clean(), slots:maximum.slice(), uses:[], counts:{}});
  const valid = n => Number.isSafeInteger(n) && n>=0;
  const known = id => SpellData.some(s=>s.id===id);
  // Keep feat rights separate from learned spells and class preparation.
  const woodSpells=[
    ['gust','Gust','30 ft','STR save or pushed 5 ft directly away · Medium or smaller'],
    ['infestation','Infestation','30 ft','CON save or 1d6 poison and one random cardinal step if possible'],
    ['primal-savagery','Primal Savagery','5 ft','Melee spell attack · 1d10 acid'],
    ['frostbite','Frostbite','60 ft','CON save or 1d6 cold and disadvantage on the next weapon attack before the end of the next turn']
  ].map(([id,name,range,summary])=>({id,name,range,summary,detail:summary+'.',level:0,
    mode:'enemy',action:'Action',icon:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z'}));
  const wood=p=>p?.creator===2&&p.features?.includes('feat-xge-wood-elf-magic')?
    woodSpells.filter(s=>p.innate?.includes(s.id)).filter(s=>!SpellData43.some(row=>row.id===s.id)):[];
  const get = (id,profile) => profile?.bonusSpell?.id===id&&id ? profile.bonusSpell :
    SpellData.find(s=>s.id===id)??(profile?.creator===2?SpellData43.find(s=>s.id===id)??wood(profile).find(s=>s.id===id):undefined);
  const catalog = profile => profile?.creator===2 ? [...SpellData,...SpellData43,...wood(profile)] :
    profile?.bonusSpell ? [...SpellData,profile.bonusSpell] : SpellData;
  function read(raw) {
    const state=initial();
    if (!raw) return state;
    const v=JSON.parse(raw);
    if (Object.hasOwn(order, v.sort)) state.sort=v.sort;
    for (const f of fields) state.filters[f]=groups[f].filter(n=>v.filters?.[f]?.includes?.(n));
    state.filters.available=v.filters?.available===true;
    if (Array.isArray(v.slots) && v.slots.length===maximum.length &&
        v.slots.every((n,i)=>valid(n)&&n<=maximum[i])) state.slots=v.slots;
    if (Array.isArray(v.uses)) state.uses=[...new Set(v.uses.filter(known))];
    for(const {id} of SpellData) if(valid(v.counts?.[id])) state.counts[id]=v.counts[id];
    return state;
  }
  const slotsFor = (state,s) => s.level===0 ? [0] :
    state.slots.flatMap((n,i)=>i+1>=s.level&&n>0?[i+1]:[]);
  function results(state, filters=state.filters, prepared=null,profile=null) {
    const allows=(f,x)=>!filters[f].length||filters[f].includes(x);
    const recent=id=>state.uses.includes(id)?state.uses.indexOf(id):Infinity;
    return catalog(profile).filter(s=>(prepared?prepared.includes(s.id):!s.optional) &&
      allows('level',groups.level[s.level]) && allows('action',s.action) &&
      allows('cost',groups.cost[Number(s.level>0)]) && (!filters.available||slotsFor(state,s).length))
    .sort((a,b)=>{
      const byTime=recent(a.id)-recent(b.id);
      const diff={
        low:a.level-b.level,high:b.level-a.level,recent:byTime,
        often:((state.counts[b.id]||0)-(state.counts[a.id]||0))||byTime
      };
      return diff[state.sort]||a.name.localeCompare(b.name,'en');
    });
  }
  function cast(state,id,level) {
    const s=get(id);
    if(!s || !slotsFor(state,s).includes(level)) throw Error('Slot unavailable');
    if(level) state.slots[level-1]--;
    state.uses=[id,...state.uses.filter(x=>x!==id)];
    state.counts[id]=(state.counts[id]||0)+1;
  }
  return {order,maximum,groups,fields,clean,initial,read,get,catalog,slotsFor,results,cast};
})();
