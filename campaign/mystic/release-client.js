// Shared static choices. The desktop alone accepts awards and debits psi.
const MysticBuilder=(()=>{
  'use strict';
  const data=/* REVIEWED_STARTS */null;
  const copy=x=>JSON.parse(JSON.stringify(x));
  const check=ok=>{if(!ok)throw Error('Check the available Mystic choices.')};
  const same=(a,b)=>Characters.creator2.sameRecord(a,b);
  const orderKey='mystic-order',bonus='mystic-bonus',core='mystic-disciplines',talent='mystic-talents';
  const selected=(p,k,ids)=>ids.includes(p?.[k]?.[0])?p[k][0]:ids[0];
  const one=(id,label,ids)=>({id,group:'Class',count:1,label,
    options:Object.fromEntries(ids.map(k=>[k,data.labels[k]]))});
  function start(d){
    const p=d.picks,order=selected(p,orderKey,data.orders);
    const draft=copy(data.starts[order]);
    draft.name=d.name;
    draft.picks[core]=[selected(p,core,data.core)];
    if(order==='faceless')draft.picks[bonus]=[selected(p,bonus,data.wards)];
    const fields=[one(orderKey,'Mystic Order',data.orders),one(core,'Starting discipline',data.core)];
    if(order==='faceless')fields.push(one(bonus,'Bonus discipline',data.wards));
    return {draft,fields};
  }
  function learn(row,level){
    const a=row.actor,p=row.profile,m=p.mystic,at=data.levels[a.subclass][level-1];
    const choices=[a.picks,...(a.advances||[]).map(s=>s.picks)];
    const origins=[];
    choices.forEach((c,i)=>{
      for(const key of [bonus,core,talent])for(const id of c[key]||[])
        origins.push({id,level:i+1,via:key.slice(7),replaces:null});
    });
    const talents=origins.filter(v=>v.via==='talents').map(v=>v.id);
    const disciplines=origins.filter(v=>v.via!=='talents').map(v=>v.id);
    Object.assign(m,{features:copy(at.features),maxPsi:at.psi,limit:at.limit,
      learning:{talents,disciplines,origins},powers:[...talents,...disciplines].map(id=>copy(data.modes[level-1][id]))});
    p.level=a.level=a.hitDice=level;
    p.maxHp=a.hp=at.hp;
    p.resourceLimits.psi.max=a.resources.psi=at.psi;
    return row;
  }
  function review(d,id){
    const {draft,fields}=start(d);
    check(['hero','ally'].includes(id)&&same(draft,d));
    const row=copy(data.rows[draft.picks[orderKey][0]][id]);
    row.actor.name=row.profile.name=d.name;
    row.actor.picks=copy(draft.picks);
    row.training.fields=fields;
    for(const k of Object.keys(row.training.picks))row.training.picks[k]=copy(draft.picks[k]);
    return learn(row,1);
  }
  function options(a,level,input){
    check(level===a.level+1&&(level===2||level===3));
    const fields=[],picks={'mystic-from':['none']};
    if(level===3){
      const taken=[...a.picks[bonus]||[],...a.picks[core]];
      const available=data.next.filter(k=>!taken.includes(k));
      check(available.length);
      fields.push(one(core,'Additional discipline',available));
      picks[core]=[selected(input,core,available)];
      picks[talent]=['mind-thrust'];
    }
    return {fields,picks};
  }
  function extend(row,step,preparedAt){
    const a=row.actor;
    check(same(step,{level:a.level+1,picks:options(a,step.level,step.picks).picks}));
    a.advances=[...a.advances||[],copy(step)];
    a.preparedAt=preparedAt;a.nextPrepared=[];
    return learn(row,step.level);
  }
  function authorize(a,step,member){
    const head=member?.queue?.[0];
    check(a.level===member?.level&&head?.level===step.level&&step.level===a.level+1&&
      step.level<=3&&typeof head.cause==='string'&&head.cause.length>0);
  }
  function validWard(C,row,u,actors){
    if(!Object.hasOwn(data.wardsByMode,row.spell)||!['hero','ally'].includes(row.caster)||
       row.target!==u.id||Object.keys(row).length!==5)return false;
    const a=actors?.[row.caster];
    if(!a||a.id!==row.caster||a.cls!=='mystic')return false;
    const m=C.profile(a).mystic,{id,amounts}=data.wardsByMode[row.spell];
    return m.learning.disciplines.includes(id)&&Number.isInteger(row.psi)&&row.psi>=1&&row.psi<=m.limit&&
      (row.spell!=='frozen-sanctuary'||u.id===a.id)&&Number.isInteger(row.hp)&&row.hp>0&&row.hp<=amounts[row.psi];
  }
  const names=p=>[...p[bonus]||[],...p[core]].map(k=>data.labels[k]).join(' · ');
  return Object.freeze({start,review,options,extend,authorize,validWard,names,titles:Object.freeze(data.titles)});
})();
