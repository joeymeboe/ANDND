// Historical pack format constraints. No gameplay or saved-state adoption.
(()=>{
  'use strict';
  const copy=x=>JSON.parse(JSON.stringify(x));
  const verbs={item:'Take',npc:'Talk to',event:'Inspect',link:'Enter',encounter:'Fight',objective:'Complete'};
  function layoutChecks(input){
    const p=copy(input);
    if(![1,2].includes(p.version)||!p.id||!p.revision)throw Error('Expected verified pack');
    const entries=Object.keys(verbs).flatMap(kind=>
      (kind==='objective'?[p.objective]:p[kind+'s']).map(row=>({...row,kind})));
    // Alternate interaction points share the original gates, costs, effect
    // writer and command ID. Only their physical approach changes.
    const byId=new Map(entries.map(row=>[row.id,row]));
    const here=new Map(),layouts=new Map();
    for(const room of p.areas){
      const rows=entries.filter(r=>(r.area??r.from)===room.id);
      if(room.interior){
        for(const {id,at} of room.interior.actions){
          const row=byId.get(id);
          if(!row||!['npc','event','item'].includes(row.kind)||rows.some(r=>r.id===id))
            throw Error('Invalid interior interaction '+id);
          rows.push({...row,area:room.id,at});
        }
        // Only visited layouts enter replay state. Preserve the immutable
        // backup header and allow unrelated rooms and art to change.
        const anchors=rows.map(r=>[r.id,r.at,r.to,r.arrival]).sort(([a],[b])=>a<b?-1:a>b?1:0);
        const area=typeof Area!=='undefined'?Area:require('./area.js');
        layouts.set(room.id,area.hash(JSON.stringify([room.grid,anchors])));
      }
      here.set(room.id,rows);
    }
    const rules=p.version===2;
    function check(s){
      if(s?.version!==p.version||s.pack!==p.id||s.revision!==p.revision)throw Error('Incompatible pack save');
    }
    const expected=({commands,initial,house75,...state})=>JSON.stringify(rules?{...state,commands}:state);
    function checkEnvelope(json){
      const x=typeof json==='string'?JSON.parse(json):json;
      check(x);
      if(!Array.isArray(x.commands)||!Array.isArray(x.party)||!Number.isInteger(x.seed)||
        typeof x.expected!=='string')throw Error('Invalid pack save');
      const saved=JSON.parse(x.expected);
      for(const [id,digest] of Object.entries(saved?.layouts||{})){
        if(layouts.get(id)!==digest)
          throw Object.assign(Error('Incompatible interior layout'),{code:'LAYOUT_MISMATCH'});
      }
      throw Error('Retired gameplay binding');
    }
  }
  throw Error('Retired gameplay binding');
})();
