'use strict';
const {compile}=require('../compiler64/index.cjs');
const {verify}=require('../compiler64/verify.cjs');
const key=k=>/^\d/.test(k)?'room-'+k:k;
// Geometry is supplied by a reviewer. Never synthesize a floor or a path.
function assemble({source,spans,candidates},sheet){
  const {id,title,start,rooms,points}=sheet;
  const draft={version:2,id,title,start:key(start),areas:[],items:[],links:[],npcs:[],events:[],encounters:[],
    rules:{facts:{}},gameplay:{version:1,sources:{},actions:[]}};
  const lines=new Map(spans.map(s=>[s.id,s.raw]));
  const cite=c=>'raw:'+lines.get(c.refs[0]);
  function fail(c,reason){throw Object.assign(Error(reason),{holds:[{path:cite(c),reason}]})}
  for(const c of candidates){
    const source=cite(c),area=c.area&&key(c.area),at=points?.[lines.get(c.refs[0])];
    if(c.evidenceOnly)fail(c,'Unresolved prose binding');
    if(c.kind==='key')continue;
    if(c.kind==='area'){
      const desc=candidates.filter(x=>x.kind==='description'&&x.area===c.key);
      const room=rooms?.[c.key];
      if(!room||desc.length!==1)fail(c,'Need surveyed room and one explicit player description');
      draft.areas.push({id:key(c.key),name:c.title,text:desc[0].text,source,grid:room.grid,spawn:room.spawn});
      continue;
    }
    if(c.kind==='description'){if(!area)fail(c,'Unbound description');continue}
    if(c.kind==='entity'&&c.model)fail(c,'Furniture requires a placement adapter');
    if(c.kind==='action'||c.kind==='goal'||c.kind==='connection'||c.kind==='entity'){
      if(!area||!at)fail(c,'Missing area or placement');
      const row={source,at,area,requires:[],cost:1};
      if(c.kind==='action'){
        const {action:id,label,item,actor,repeat,effects,check,failure,visible}=c;
        if(item)draft.items.push({...row,id,name:label});
        else {
          draft.events.push({...row,id,name:label,text:label});
          for(const e of effects)if(e.fact)draft.rules.facts[e.fact]=false;
          draft.gameplay.actions.push({id,actor,repeat,effects,check,failure,visible});
        }
      }else if(c.kind==='goal'){
        if(draft.objective)fail(c,'Multiple goals');
        draft.objective={...row,id:'goal',name:c.label};
      }else if(c.kind==='connection'){
        const dest=rooms[c.to];
        if(!dest)fail(c,'Missing destination');
        delete row.area;
        draft.links.push({...row,id:'door-'+lines.get(c.refs[0]),from:area,to:key(c.to),arrival:dest.spawn,
          name:candidates.find(a=>a.kind==='area'&&a.key===c.to)?.title,requires:c.requires});
      }else{
        if(c.count!==1)fail(c,'Need group encounter adapter');
        draft.encounters.push({...row,id:'foe-'+lines.get(c.refs[0]),name:c.foe.name,text:c.foe.name,foe:c.foe});
      }
    }else fail(c,'Unsupported gameplay binding for '+c.kind);
  }
  if(!draft.gameplay.actions.length){draft.version=1;delete draft.gameplay;delete draft.rules}
  return verify(compile(JSON.stringify(draft,null,2),{source}));
}
module.exports={assemble};
