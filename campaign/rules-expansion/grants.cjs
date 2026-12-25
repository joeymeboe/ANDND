'use strict';
// One prescription per decision. Repeating an id across decisions offers the
// same resource while it remains unspent. The host controls duration/targets.
const {check,key,fields,list,plain,journal}=require('./record.cjs');
function session(C,rules,source){
  fields(source,['id','actors','decisions','grants']);
  check(key(source.id));
  list(source.actors,1,8);
  plain(source.decisions);
  plain(source.grants);
  const scope=structuredClone(source);
  check(key(scope.id));
  list(scope.actors,1,8);
  list(scope.decisions,1,128);
  list(scope.grants,0,128);
  const actors=new Map(),grants=new Map(),decisions=new Map();
  for(const a of scope.actors){
    C.validate(a);
    check(key(a.id)&&!actors.has(a.id));
    actors.set(a.id,a);
  }
  const limited=['guidance','resistance','inspiration'];
  for(const g of scope.grants){
    fields(g,['actor','type','id',...(g.type==='inspiration'?['sides']:[])]);
    check(limited.includes(g.type)&&actors.has(g.actor)&&key(g.id)&&!grants.has(g.id));
    if(g.type==='inspiration')check([6,8,10,12].includes(g.sides));
    grants.set(g.id,g);
  }
  function offers(d,spent){
    const e={...d.effects};
    for(const id of d.grants){
      const g=grants.get(id);
      check(g?.actor===d.actor&&!Object.hasOwn(e,g.type));
      if(!spent.includes(id))e[g.type]=g.sides??true;
    }
    return e;
  }
  for(const d of scope.decisions){
    fields(d,['id','actor','check','effects','grants']);
    check(key(d.id)&&!decisions.has(d.id)&&actors.has(d.actor));
    list(d.grants,0,3);
    rules.preview(actors.get(d.actor),d.check,d.effects);
    check(!limited.some(k=>Object.hasOwn(d.effects,k)));
    rules.preview(actors.get(d.actor),d.check,offers(d,[]));
    decisions.set(d.id,d);
  }
  const common=['request','revision','verb','decision','actor'];
  function step(state,c){
    const {verb,decision,actor}=c;
    const d=decisions.get(decision),a=actors.get(actor);
    check(d&&d.actor===actor);
    const p=state.pending;
    if(verb==='prepare'){
      fields(c,common);
      check(state.revision<=509&&!p&&!state.settled.includes(decision));
      const effects=offers(d,state.spent);
      state.pending={decision,actor,effects,plan:rules.preview(a,d.check,effects),roll:null};
      return null;
    }
    check(p&&p.decision===decision&&p.actor===actor);
    if(verb==='cancel'){
      fields(c,common);
      check(!p.roll);
      state.pending=null;
      return null;
    }
    if(verb==='roll'){
      fields(c,[...common,'faces'],['reroll','bane']);
      check(!p.roll);
      const packet={faces:c.faces};
      for(const k of ['reroll','bane'])if(Object.hasOwn(c,k))packet[k]=c[k];
      // Validate the host's immutable dice without publishing an outcome.
      rules.resolve(a,d.check,p.effects,packet);
      p.roll=packet;
      return null;
    }
    check(verb==='confirm'&&p.roll);
    fields(c,[...common,'bonus']);
    fields(c.bonus,[],[...limited,'bless']);
    const result=rules.resolve(a,d.check,p.effects,{...p.roll,...c.bonus});
    for(const type of result.used){
      const id=d.grants.find(id=>grants.get(id).type===type);
      check(id&&!state.spent.includes(id));
      state.spent.push(id);
    }
    state.pending=null;
    state.settled.push(decision);
    return result;
  }
  return journal(['andnd.grants.1',scope],()=>({pending:null,spent:[],settled:[]}),step);
}
module.exports={session};
