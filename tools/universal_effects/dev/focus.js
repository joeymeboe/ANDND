// Owner facts come from the issued character, never from an action payload.
// Only the choice ID persists. Rebuild benefits from the current edition.
function Focus74(rows,contribute) {
  'use strict';
  const byKey=new Map(rows.map(d=>[d.power,d]));
  function eligible(member) {
    const {a,p}=member,sheet=p.mystic;
    if(!sheet)return [];
    const offered=[];
    for(const {id,level,via} of sheet.learning.origins) {
      const row=byKey.get(id);
      if(!row||level!==1||level>a.level||!['disciplines','bonus'].includes(via)||
         !a.picks['mystic-'+via]?.includes(id)||!sheet.learning.disciplines.includes(id)||
         !sheet.powers.some(r=>r.id===id&&r.supported.includes('focus')))continue;
      const effects=[];
      if(row.resists)effects.push('Resist '+row.resists.join(' and '));
      if(row.boost)effects.push('+'+row.boost.amount+' '+row.boost.type+(row.boost.talent?' from talents':' damage'));
      offered.push({id,label:row.label,effects:effects.join(' · ')});
    }
    return offered;
  }
  function active(s,member) {
    const k=member.a.id, selected=s.focus[k];
    if(selected===null)return null;
    const row=eligible(member).find(r=>r.id===selected);
    if(!row||s.hp[k]===0)throw Error('Invalid focus grant');
    return row;
  }
  function options(s,member) {
    const k=member.a.id;
    if(s.ended||s.actor!==k||!s.hp[k]||s.pending||(s.turn&&!s.turn.bonus))return [];
    return eligible(member).filter(r=>r.id!==s.focus[k]);
  }
  function choose(s,member,id) {
    const item=options(s,member).find(v=>v.id===id);
    if(!item)throw Error('Focus no longer available');
    if(s.turn)s.turn.bonus--;
    else s.clock+=6;
    s.focus[member.a.id]=id;
    return item;
  }
  // Only the damage owner supplies direction, actual roll and source class.
  function amount(s,member,kind,outgoing,talent,rolled) {
    const item=active(s,member);
    if(!item)return {bonus:0,resist:false};
    const meta=byKey.get(item.id);
    const facts={'focus.active':true,'hit.incoming':!outgoing,'hit.outgoing':outgoing,
      'source.talent':talent,'damage.rolled':rolled,'type.boosted':meta.boost?.type===kind,
      'type.resisted':meta.resists?.includes(kind)??false};
    let resist=false,bonus=0;
    for(const id of meta.handles){
      const result=contribute(id,'grant.focus','event.damage','party.'+member.a.id,s.clock,
        [s.id,s.rev,item.id,kind,outgoing,talent,rolled],facts);
      for(const [key,value] of result??[]){
        if(key==='damage.bonus'&&value.kind==='measure'&&value.value.unit==='roll.point')bonus+=value.value.atoms;
        else if(key==='damage.resisted'&&value.kind==='flag'&&value.value===true)resist=true;
        else throw Error('Unexpected damage benefit');
      }
    }
    return {bonus,resist};
  }
  function damage(s,source,subject,kind,roll,talent) {
    if(!Number.isSafeInteger(roll))throw Error('Invalid damage');
    const bonus=source?amount(s,source,kind,true,talent,true).bonus:0;
    const resist=!!subject&&amount(s,subject,kind,false,talent,true).resist;
    const raw=Math.max(0,roll+bonus);
    return {bonus,resist,total:resist?Math.floor(raw/2):raw};
  }
  return Object.freeze({eligible,active,options,choose,damage});
}
