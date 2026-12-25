'use strict';
// Optional rule 18. Only the host can supply a pinned encounter observation.
// No sheet, route, policy or subject list belongs in the action packet.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const C=require('./spell-engine/conditions.cjs');
const {present,localSenses}=require('./spell-rulings/knowledge.cjs');
const {check,sync}=require('./spell-rulings/host.cjs');
const {graph,distance,key}=require('./spell-world/geometry.cjs');
const {location}=require('./spell-world/relocation.cjs');
const Hallow=require('./spell-levels/5/hallow.cjs');
const Silence=require('./spell-levels/2/silence.cjs');
const Zones=require('./spell-world/zones.cjs');
const {action}=require('./spell-levels/5/mislead.cjs');
const {ordinary}=require('./spell-world/pending.cjs');
const seats=['hero','ally'];
const kinds=new Set(['charmed','frightened']);
const label='Countercharm · 1 action · End Charmed and Frightened for you and allies who hear you within 30 ft';
const integer=Number.isSafeInteger;

// A path is an approved sound trace, not a walk route or sight grant. Ignore
// visibility, but reject blocked edges, temporary barriers and magical silence.
function hears(s,from,to,path,map){
  const a=s.units[from],u=s.units[to];
  if(!present(s,to)||u.team!=='ally'||u.kind==='object'||u.place!==a.place||
    u.dead||!(u.hp>0)||localSenses(s,to).deafened||C.traits(s,to).unconscious||
    distance(a.position,u.position)>30||!path)return false;
  if(C.traits(s,to).hearingOnly&&!s.effects.some(e=>e.target===to&&e.caster===from&&
      e.spell==='modify-memory'&&!e.suppressed&&C.inTime(s,e)))return false;
  check(Array.isArray(path)&&path.length&&key(path[0])===key(a.position)&&key(path.at(-1))===key(u.position));
  const points=path.map(p=>map.position(p));
  if(points.some(p=>Hallow.field(s,a.place,p).soundWithin===false))return false;
  if(points.length===1)return !Silence.inside(s,to);
  for(let i=1;i<points.length;i++)if(!map.edge(points[i-1],points[i])?.spread)return false;
  return Zones.sight(s,a.place,points,{clear:true,visible:true,cover:0}).clear&&
    Silence.sound(s,a.place,points);
}
function clear(out,k,c){
  check(C.unique(out,k,c.id));
  const row=out.effects.find(e=>e.target===k&&e.conditionId===c.id);
  check(row?.spell!=='magic-jar');
  C.remove(out,k,c.id);
  if(row?.spell==='awaken'){
    const x=out.awakenings?.[k];
    check(x?.phase==='charmed'&&x.instance===row.instance&&x.caster===row.caster);
    x.phase='undecided';
  }
  if(row?.spell==='modify-memory'){
    const x=out.memoryEdits?.[k];
    check(['listening','described'].includes(x?.phase)&&x.instance===row.instance&&x.caster===row.caster);
    delete out.memoryEdits[k];
  }
}
function prepare(s,proof){
  const actor=s.turn.active,a=s.units[actor],p=s.casters[actor],prefs=proof?.rulePreferences;
  check(proof?.ruleEffects===1&&proof.v===1&&proof.reviewed===true&&proof.actor===actor&&
    prefs?.v===1&&integer(prefs.revision)&&prefs.revision>=0&&prefs.values?.countercharm===true);
  sync(s,proof);
  check(['room','board'].includes(s.context)&&s.encounter?.actor===actor&&
    s.encounter.stamp===s.sceneStamp&&s.encounter.revision===s.revision&&
    s.turn.actions===s.encounter.actions&&integer(s.turn.actions)&&integer(s.revision+1)&&
    seats.includes(actor)&&p?.actor===actor&&['bard','paladin'].includes(p.cls)&&
    integer(p.level)&&p.level>=6&&p.level<=20&&present(s,actor)&&a.team==='ally'&&
    a.kind!=='object'&&a.hp>0&&C.traits(s,actor).canSpeak&&
    !s.focusSave&&!s.travelPending&&!s.pendingContacts&&!s.spellPath&&!s.steelWind&&
    !s.counterReview&&ordinary(s)&&!Silence.inside(s,actor));
  const {party,paths}=proof;
  check(Array.isArray(party)&&party.includes(actor)&&party.every(k=>seats.includes(k))&&
    new Set(party).size===party.length&&paths&&proof.place===a.place);
  const map=graph(location(s,a.place)),out=action(s,proof),sources=[];
  for(const k of seats){
    if(!party.includes(k)||!hears(s,actor,k,paths[k],map))continue;
    // Hallow fear is a field trait. Its ignore list would grant lasting
    // immunity, so it cannot be cleared as a removable condition here.
    check(!Hallow.traits(s,k).frightened);
    const rows=C.list(s,k).filter(c=>kinds.has(c.kind));
    for(const c of rows){
      clear(out,k,c);
      sources.push([k,c.id,c.kind,c.instance??null,c.caster??null]);
    }
    check(!C.list(out,k).some(c=>kinds.has(c.kind)));
  }
  check(sources.length);
  const terms=[1,actor,p.cls,p.level,prefs.revision,s.context,s.sceneStamp,s.revision,s.turn.actions,sources];
  return {seal:createHash('sha256').update(JSON.stringify(terms)).digest('hex'),out};
}
function bind(countercharmFor){
  function inspect(s){
    try{return prepare(s,countercharmFor(s,s.turn.active))}catch{return null}
  }
  function rows(s){
    if(s.review?.countercharm){
      const {review,...prior}=s,now=inspect(prior),options=[];
      if(now&&now.seal===review.countercharm)
        options.push({verb:'confirm',label:'Confirm · '+label,command:{kind:'countercharm',countercharm:now.seal}});
      options.push({verb:'cancel',label:'Cancel',command:{kind:'cancel'}});
      return options;
    }
    if(s.review)return [];
    const now=inspect(s);
    return now?[{verb:'ability',label,command:{kind:'review',countercharm:now.seal}}]:[];
  }
  function execute(s,cmd){
    check(rows(s).some(r=>equal(r.command,cmd)));
    if(cmd.kind==='review')return {...s,review:{countercharm:cmd.countercharm}};
    const {review,...prior}=s;
    if(cmd.kind==='cancel')return prior;
    const now=inspect(prior);
    check(now&&review.countercharm===now.seal&&cmd.countercharm===now.seal);
    return now.out;
  }
  return {rows,execute};
}
module.exports={bind};
