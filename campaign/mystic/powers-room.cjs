'use strict';
// Local room battle only. The native reader regenerates every command,
// owns turn and target identities and decides the encounter outcome.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,integer}=require('../rules-expansion/record.cjs');
const ua=require('../character-build/mystic/ua-powers/index.cjs');
const rules=require('./powers-rules.cjs');
function plans(api,s,foe){
  const {C,E,feet,zone,foeName}=api,f=s.fight,k=s.actor,a=s.sheets[k],m=s.members[k];
  if(a?.cls!=='mystic'||!f||f.board||f.reaction||s.pending||f.order?.[f.index]!==k||
     !f.party.includes(k)||!a.hp||a.dead||m.status!=='alive'||m.emerged||m.fallen||
     s.ending||s.withdrawn||!f.hp.some(n=>n>0)||f.effects[k].frozen||
     f.effects[k].grab&&foe.special==='engulf'||
     f.effects[k].surprised||m.place!==f.place)return [];
  const out=[],sheet=rules.profile(C,a);
  function add(mode,key,cost,label,timing,run,params={}){
    const reserve=rules.recovery(C,s,timing,cost)&&!(mode==='mend-wounds'&&key===k);
    for(const recover of reserve?[false,true]:[false]){
      const cmd={action:'mystic',mode,key,cost,...params,...(recover?{recover:true}:{})};
      out.push({cmd,label:label+(recover?' · Recover up to '+cost+' HP · Bonus action':''),
        perform(rows){
          rules.spend(C,E,s,rows,cost,recover);
          if(timing==='bonus'||recover)f.bonus=true;
          if(timing==='action')f.used=true;
          run(rows);
        }});
    }
  }
  function adjacent(state,actor,other){
    const v=state.members[other];
    if(v.place!==m.place||!m.position||!v.position||m.position[0]!==v.position[0]||
       Math.abs(m.position[1]-v.position[1])+Math.abs(m.position[2]-v.position[2])!==1)return false;
    const g=zone(m.place);
    const edge=(x,y)=>g?.status==='measured'&&g.cells.some(c=>!c.solid&&equal(c.at,x)&&c.neighbors.some(p=>equal(p,y)));
    return edge(m.position,v.position)&&edge(v.position,m.position);
  }
  rules.support(C,E,s,adjacent,true,add);
  if(f.used||!E.canSee(s,k)||!integer(foe.hp,1,1000000)||!Array.isArray(foe.resist)||!Array.isArray(foe.immune))return out;
  const known=sheet.learning;
  for(let i=0;i<f.hp.length;i++){
    if(!integer(f.hp[i],1,foe.hp))continue;
    const range=feet(s,i,zone);
    if(!range)continue;
    const target=foeName(f,foe,i);
    function offer(id,mode,cost,type){
      const p=rules.power(sheet,id,mode,cost),{target:spec,effect,dc,name}=p.info;
      const maximum=spec.range==='reach'?5:spec.range;
      if(!integer(maximum,1,120)||!integer(range,1,maximum))return;
      const ability=effect.save;
      // House records use dex for the native Dex save. No implied INT
      // modifier when only an ability score (or no score) exists.
      const saveMod=ability==='dex'?foe.dex:foe.intSave;
      if(ability&&!Number.isSafeInteger(saveMod))return;
      const damageType=type??effect.damage.type;
      const text=name+' · '+target+' · '+effect.damage.count+'d'+effect.damage.sides+' '+damageType+
        (ability?' · '+ability.toUpperCase()+' save':'')+' · '+cost+' psi · Action'+
        (api.ward(s,k)?' · Ends Sanctuary':'');
      add(mode??id,i,cost,text,p.timing,rows=>{
        api.endSanctuary(s,k,rows);
        const before=f.hp[i];
        const unit={hp:before,maxHp:foe.hp,resist:foe.resist,immune:foe.immune,vulnerable:foe.vulnerable??[],
          saves:ability?{[ability]:saveMod}:{}};
        const rolls=[];
        const x=ua.resolve({id,mode,cost,level:a.level,intelligence:a.scores.int},unit,
          n=>{const face=E.die(s,n);rolls.push(face);return face},type?{type}:{});
        check(x.record.dc===dc);
        f.hp[i]=x.target.hp;
        const amount=before-x.target.hp;
        E.effect(rows,'mystic.attack',k,f.party,name+' · '+target+' loses '+amount+' HP.',
          {actor:k,target:i,mode:mode??id,cost,type:damageType,rolls,amount,...(x.save?{saved:x.save.passes}:{})});
        if(amount)api.fallenFoe(s,f,i,k,rows);
      },type?{element:type}:{});
    }
    if(known.talents.includes('energy-beam')){
      const p=rules.power(sheet,'energy-beam',null,0);
      for(const element of p.info.effect.damage.type)offer('energy-beam',null,0,element);
    }
    if(known.talents.includes('mind-thrust'))offer('mind-thrust',null,0);
    for(let n=1;n<=Math.min(sheet.limit,a.resources.psi);n++){
      if(known.disciplines.includes('psychic-assault'))offer('psychic-assault','psionic-blast',n);
      if(known.disciplines.includes('corrosive-metabolism'))offer('corrosive-metabolism','corrosive-touch',n);
    }
  }
  return out;
}
function options(api,s,p,choice){
  for(const {cmd,label} of plans(api,s,p)){
    const {action,key,...params}=cmd;
    choice(action,key,label,params);
  }
}
function advance(api,s,f,p,cmd,rows){
  check(s.fight===f);
  const found=plans(api,s,p).find(plan=>equal(plan.cmd,cmd));
  check(found);
  found.perform(rows);
  return f.hp.every(n=>n===0)?'victory':null;
}
module.exports={options,advance};
