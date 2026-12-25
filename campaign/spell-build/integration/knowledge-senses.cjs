'use strict';
// A witness packet belongs to exactly one observer. Do not enumerate the
// occupants to invent answers, or return the private packet to a client.
const {check,valid,stamp,subject,sync}=require('../../spell-rulings/host.cjs');
const K=require('../../spell-rulings/knowledge.cjs');
const {effect}=require('../../spell-rulings/routes.cjs');
const C=require('../../spell-engine/conditions.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {point,has,same}=require('../../spell-world/surfaces.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {permits}=require('../../spell-levels/3/nondetection.cjs');
const {detect}=require('../../spell-levels/2/nystuls-magic-aura.cjs');
const {inside}=require('../../spell-levels/2/silence.cjs');
const int=Number.isSafeInteger;
const evil='detect-evil-and-good',poison='detect-poison-and-disease',msg='message';
const types=new Set(['aberration','celestial','elemental','fey','fiend','undead']);
function local(s,k,scene){
  const u=subject(s,k);
  check(K.present(s,k)&&u.place===scene.id&&!u.dead&&!u.destroyed&&
    scene.entities.some(t=>t.id===k&&same(t.position,u.position)));
  return u;
}
function follow(s,e,scene,id){
  sync(s,e);
  check(e.reviewed===true&&!s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&!s.focusSave&&
    e.place===scene.id&&s.places?.[scene.id]?.authorized===true&&scene.revision===s.revision);
  local(s,e.actor,scene);
  const next=structuredClone(s);
  const row=next.effects.find(r=>r.spell===id&&r.caster===e.caster&&r.instance===e.instance&&
    !r.suppressed&&C.inTime(next,r));
  check(row);
  next.revision++;
  return {next,row};
}
// One reviewed ray or sound route, with actual material thicknesses in inches.
function penetrates(barriers,message){
  check(Array.isArray(barriers));
  const limits={wood:36,stone:12,metal:1,lead:0,...message?{}:{dirt:36}};
  const totals={};
  for(const {material,inches} of barriers){
    check(Object.hasOwn(limits,material)&&Number.isFinite(inches)&&inches>0);
    totals[material]=(totals[material]??0)+inches;
  }
  return Object.entries(totals).every(([k,n])=>n<limits[k]);
}
function scan(s,actor,id,packet,scene){
  const from=local(s,actor,scene).position;
  check(packet.complete===true&&packet.actor===actor&&Array.isArray(packet.facts));
  const lines=[];
  for(const f of packet.facts){
    if(f.permitted!==true||f.audience!==actor||f.place!==scene.id||f.omitFromMemory===true)continue;
    const pos=point(f.position);
    if(distance(from,pos)>30||!penetrates(f.barriers,false))continue;
    check(has(scene.cells,pos)&&f.rayReviewed===true);
    const u=f.subject?local(s,f.subject,scene):null;
    if(u){
      check(same(pos,u.position)&&(u.width??1)===1);
      if(!permits(s,{method:'divination-target',kind:u.kind??'creature',subject:f.subject,
          permitted:true,reviewed:true,stamp:s.sceneStamp,revision:s.revision}))continue;
    }else{
      check(valid(f.region));
      if(!permits(s,{method:'divination-target',kind:'place',place:scene.id,region:f.region,
          permitted:true,reviewed:true,stamp:s.sceneStamp,revision:s.revision}))continue;
    }
    const where=K.text(f.location);
    if(id===evil){
      if(f.kind==='creature'){
        check(u&&u.kind!=='object'&&C.knownType(u.type));
        const perceived=detect(s,{id:f.subject,kind:'type',type:u.type,permitted:true});
        if(types.has(perceived.type))lines.push('Presence · '+where);
      }else if(f.kind==='consecrated'||f.kind==='desecrated'){
        check((!u||u.kind==='object')&&f.magical===true);
        lines.push('Hallowed or desecrated · '+where);
      }
    }else if(['poison','disease','poisonous-creature'].includes(f.kind)){
      check(id===poison&&f.confirmed===true&&(f.kind!=='poisonous-creature'||u&&u.kind!=='object'));
      lines.push(K.text(f.name)+' · '+where);
    }
  }
  return [...new Set(lines.map(K.text))];
}
function message(s,sender,recipient,a,scene){
  const u=local(s,sender,scene),v=local(s,recipient,scene);
  check(u.kind!=='object'&&v.kind!=='object'&&sender!==recipient&&distance(u.position,v.position)<=120&&
    a.audience===recipient&&a.permitted===true&&a.routeReviewed===true&&a.silence===false&&
    C.traits(s,sender).canSpeak&&C.traits(s,sender).canReply!==false&&!K.localSenses(s,recipient).deafened&&
    !inside(s,sender)&&!inside(s,recipient)&&penetrates(a.barriers,true));
  const path=a.path.map(point),map=graph(restricted(s,scene.id));
  check(path.length>=2&&same(path[0],u.position)&&same(path.at(-1),v.position));
  let feet=0;
  for(let i=1;i<path.length;i++){
    const edge=map.edge(path[i-1],path[i]);
    check(edge&&edge.feet===5);
    feet+=edge.feet;
    // An ordinary acoustic route must remain open along every edge,
    // including any closed wall added since the original route was reviewed.
    if(!a.barriers.length)check(edge.spread===true&&
      scene.ray(path[i-1],path[i],i===path.length-1?recipient:undefined)?.clear===true);
  }
  check(feet<=120&&!s.effects.some(r=>r.spell==='silence'&&r.surface?.place===scene.id&&
    !r.suppressed&&C.inTime(s,r)&&path.some(p=>has(r.surface.cells,p))));
  if(a.barriers.length)check(a.beyond===true&&u.familiar?.includes(recipient));
  else check(scene.known(sender,recipient)===true||a.beyond===true&&u.familiar?.includes(recipient));
  check(a.medium==='speech'&&typeof a.language==='string'&&a.language.length&&
    (u.languages?.includes(a.language)||K.live(s,sender,'tongues')));
  const words=K.text(a.words);
  const understood=K.understands(s,recipient,a.language,sender)||K.live(s,recipient,'comprehend-languages')&&
    a.literal===true&&a.encoded===false&&C.traits(s,recipient).canUnderstandSpeech!==false;
  return {recipient,words:understood?words:null,path};
}
function inspect(d,{s,q,a,scene}){
  if(d.id===msg){
    check(q.targets.length===1&&int(s.turnNo)&&int(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo);
    return {...message(s,q.actor,q.targets[0],a,scene),nextCasterTurn:a.nextCasterTurn};
  }
  bind(scene,q.actor,{kind:'self',range:0},q.targets);
  return {lines:d.template==='detection'?scan(s,q.actor,d.id,a,scene):[]};
}
function apply(d,s,c,data){
  if(d.id===msg){
    const {recipient,words,nextCasterTurn}=data;
    effect(s,c,c.actor,6,{recipient,nextCasterTurn,replied:false});
    if(words!==null)K.remember(s,recipient,words);
  }else{
    effect(s,c,c.actor,d.seconds,{concentration:!!d.focus});
    for(const line of data.lines)K.remember(s,c.actor,line);
  }
  return [];
}
function reply(s,e,scene){
  const {next,row}=follow(s,e,scene,msg);
  check(row.recipient===e.actor&&!row.replied&&int(s.turnNo)&&s.turnNo<row.nextCasterTurn);
  const {words}=message(s,e.actor,e.caster,e,scene);
  row.replied=true;
  if(words!==null)K.remember(next,e.caster,words);
  return next;
}
function observe(s,e,scene,id){
  const {next,row}=follow(s,e,scene,id);
  check(row.caster===e.actor);
  for(const line of scan(s,e.actor,id,e,scene))K.remember(next,e.actor,line);
  return next;
}
function comprehend(s,e,scene){
  const {next,row}=follow(s,e,scene,'comprehend-languages');
  const k=e.actor,senses=K.localSenses(s,k),a=subject(s,k);
  check(k===row.caster&&e.permitted===true&&e.audience===k&&e.literal===true&&
    e.encoded===false&&stamp(e.language)&&!senses.remote);
  if(e.medium==='speech'){
    const speaker=local(s,e.speaker,scene);
    check(speaker.kind!=='object'&&e.audible===true&&e.silence===false&&!senses.deafened&&
      (speaker.languages?.includes(e.language)||K.live(s,e.speaker,'tongues'))&&
      C.traits(s,k).canUnderstandSpeech!==false&&C.traits(s,e.speaker).canSpeak&&
      C.traits(s,e.speaker).canReply!==false);
  }else{
    const v=local(s,e.subject,scene);
    check(e.medium==='writing'&&e.visible===true&&e.touch===true&&e.glyph===false&&
      e.continuous===true&&stamp(e.page)&&!senses.blinded&&C.traits(s,k).canRead!==false&&
      int(e.started)&&s.clock-e.started>=60&&e.started>=row.start&&e.started>=(s.lastPage?.[k]??0)&&
      distance(a.position,v.position)<=5&&scene.known(k,e.subject)&&!v.hidden&&
      scene.ray(a.position,v.position,e.subject)?.visible===true&&
      scene.ray(a.position,v.position,e.subject)?.clear===true&&
      !s.effects.some(r=>r.spell==='illusory-script'&&r.target===e.subject&&C.inTime(s,r)));
    (next.lastPage??={})[k]=s.clock;
  }
  K.remember(next,k,K.text(e.words));
  return next;
}
function converse(s,e,scene){
  const {next,row}=follow(s,e,scene,'speak-with-animals');
  const beast=local(s,e.beast,scene);
  check(e.actor===row.caster&&beast.type==='beast'&&e.actor!==e.beast&&
    e.permitted===true&&e.audible===true&&e.silence===false&&e.voluntary===true&&e.languageReviewed===true&&
    (e.speaker===e.beast&&e.audience===e.actor||e.speaker===e.actor&&e.audience===e.beast)&&
    C.traits(s,e.speaker).canSpeak&&C.traits(s,e.speaker).canReply!==false&&
    C.traits(s,e.audience).canUnderstandSpeech!==false&&!K.localSenses(s,e.audience).deafened);
  if(e.speaker===e.beast)check(e.aware===true&&int(e.witnessedAt)&&e.witnessedAt<=s.clock&&
    e.witnessedAt>=s.clock-86400);
  K.remember(next,e.audience,K.text(e.words));
  return next;
}
function hooks({id}){
  if(id===msg)return {reply};
  if(id===evil||id===poison)return {observe:(s,e,scene)=>observe(s,e,scene,id)};
  if(id==='comprehend-languages')return {comprehend};
  check(id==='speak-with-animals');
  return {converse};
}
module.exports=Object.freeze({inspect,apply,hooks});
