'use strict';
// A small declarative language. Effects outside it require an existing
// reviewed adapter. No expression evaluation, scripts or arbitrary paths.
const {check,object,name,level,strings,unique,fields}=require('./validate.cjs');
const ability=id=>['str','dex','con','int','wis','cha'].includes(id);
const owns=Object.hasOwn;
const denial=(reason,options=[])=>({eligible:false,options,grants:[],reasons:[reason]});
function requirement(r){
  check(object(r),'invalid prerequisite');
  if(owns(r,'level')){
    fields(r,['level']);check(level(r.level),'invalid threshold');
    return c=>c.level>=r.level;
  }
  if(owns(r,'lineage')){
    fields(r,['lineage']);
    const l=r.lineage;
    fields(l,owns(l??{},'subrace')?['race','subrace']:['race']);
    check(name(l.race)&&(l.subrace===undefined||name(l.subrace)),'invalid lineage');
    return c=>c.lineage?.verified===true&&c.lineage.actor===c.actor&&c.lineage.since===1&&
      c.lineage.race===l.race&&(!l.subrace||c.lineage.subrace===l.subrace);
  }
  if(owns(r,'score')){
    fields(r,['score','min']);check(ability(r.score)&&level(r.min),'invalid score threshold');
    return c=>level(c.scores?.[r.score])&&c.scores[r.score]>=r.min;
  }
  if(owns(r,'class')){
    fields(r,['class']);check(name(r.class),'invalid class');
    return c=>c.cls===r.class;
  }
  if(owns(r,'switch')){
    fields(r,['switch']);check(name(r.switch),'invalid switch');
    return c=>c.switches?.[r.switch]===true;
  }
  fields(r,['award']);check(r.award==='feat','unknown award');
  return c=>c.award?.verified===true&&c.award.kind===r.award&&c.award.actor===c.actor&&
    c.award.id===c.acquisition&&c.award.level===c.level;
}
function build(row){
  const gates=row.requires.map(requirement);
  check(row.kind!=='feat'||row.requires.some(r=>r.award==='feat'),'missing feat award');
  check(row.grants.length>0&&!row.holds.length,'incomplete template');
  const fieldsById=new Map();
  for(const f of row.choices){
    fields(f,['id','count','options']);
    check(name(f.id)&&!fieldsById.has(f.id)&&strings(f.options)&&unique(f.options)&&
      Number.isSafeInteger(f.count)&&f.count>=1&&f.count<=f.options.length,'invalid choice');
    fieldsById.set(f.id,f);
  }
  for(const g of row.grants){
    check(object(g)&&['trait','proficiency','language','resistance','ability'].includes(g.type),
      'unsupported template effect');
    const pick=owns(g,'pick');
    fields(g,['type',pick?'pick':'id',...(g.type==='ability'?['amount']:[])]);
    check(pick?fieldsById.has(g.pick):name(g.id),'unbound choice or effect');
    if(g.type==='ability')check(g.amount===1&&(pick?fieldsById.get(g.pick).options:[g.id]).every(ability),
      'invalid ability effect');
  }
  return ({context:c,picks})=>{
    if(row.kind==='feat'&&(c.switches?.feats!==true||!strings(c.owned)||!unique(c.owned)||c.owned.includes(row.id)))
      return denial('Feats disabled or feat already owned');
    if(!gates.every(test=>test(c)))return denial('Prerequisites or award unmet');
    if(Object.keys(picks).some(id=>!fieldsById.has(id)))return denial('Unknown choice');
    for(const f of row.choices){
      const values=picks[f.id];
      if(!unique(values)||values.length!==f.count||!values.every(v=>f.options.includes(v)))
        return denial('Choose '+f.count+' for '+f.id,row.choices);
    }
    const grants=[];
    for(const g of row.grants){
      for(const id of g.pick?picks[g.pick]:[g.id]){
        const effect={type:g.type,id};
        if(g.type==='ability'){
          const before=c.scores?.[id];
          if(!level(before)||before+g.amount>20)return denial('Ability increase exceeds cap');
          Object.assign(effect,{amount:g.amount,before,after:before+g.amount});
        }
        grants.push(effect);
      }
    }
    return {eligible:true,options:row.choices,grants,reasons:[]};
  };
}
module.exports={build,denial};
