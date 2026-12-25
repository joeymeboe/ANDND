'use strict';
// Approved meanings only. Neither the player's spelling of a name nor
// arbitrary text from a scene, effect, journal or inventory is a claim.
const ask=require('../ask-dm47.cjs');
const {canSee}=require('../dm-house-events43.cjs');
const actor=k=>k==='hero'||k==='ally';
const claim=(subject,predicate,value,text)=>({subject,predicate,value,text});
const subjectFor=label=>{
  if(/door|lock/i.test(label))return 'door';
  if(label.includes('Stairs'))return 'stairs';
  if(label.includes('Light'))return 'light';
  if(/passage|panel|opening|bars|wall/i.test(label))return 'passage';
  if(label.includes('ammunition'))return 'ammunition';
  return 'encounter';
};
function current({v,s,scope}){
  const k=scope.actor,m=s.members[k],facts=[],actions=[];
  const encounter=!!s.fight;
  // The existing typed projector pins the opening and its witness to
  // reviewed hashes, and independently restricts verbs and exact labels.
  const approved=ask.project({actor:k,stamp:scope.stamp,sheet:{creator:2},actions:v.actions,
    text:v.text,place:v.place,people:v.people,facts:v.facts,together:v.together,encounter},
    k,scope.stamp,'What can I see?',true);
  if(!approved)return null;
  const smoke=s.world.smoke?.includes(m.place)||v.text==='Thick smoke blocks your view.';
  const visible=!smoke&&v.text!=='You cannot make out this space in the dark.'&&canSee(s,k);
  if(encounter)facts.push(claim('encounter','active',true,'An encounter is under way.'));
  if(!visible)facts.push(smoke?
    claim('light','visibility','smoke','Smoke blocks your view.'):
    claim('light','visibility','dark','It is too dark to see details.'));
  if(visible&&!encounter){
    const opening=approved.packet.facts.find(text=>text.startsWith('Two children stand outside the dark house,'));
    if(opening){
      facts.push(claim('children','presence',true,'You see two children outside the house. One is older than the other.'));
      if(opening.endsWith('The younger child sobs and clutches a doll.'))
        facts.push(claim('children','holding','doll','The younger child is holding a doll.'));
    }
    if(v.together===true)facts.push(claim('companion','presence',true,'Your companion is here.'));
    if(m.light?.until>s.clock)facts.push(claim('light','lit',true,'Your light is on.'));
  }
  // The old projection caps at 24. Gather later eligible actions before
  // ranking, still checking uniqueness across the entire view in capture.
  const offers=[];
  for(let start=0;start<v.actions.length;start+=24){
    const part=v.actions.length<=24?approved:ask.project({actor:k,stamp:scope.stamp,sheet:{creator:2},
      actions:v.actions.slice(start,start+24)},k,scope.stamp,'What can I see?',true);
    if(!part)return null;
    for(const [i,label] of part.packet.actions.entries())offers.push({label,choice:part.choices[i]});
  }
  for(const {label,choice} of offers){
    const offer=v.actions.find(a=>a.id===choice);
    if(!offer||encounter!==(offer.verb==='tactic'))continue;
    const subject=subjectFor(label);
    const route=['door','stairs','passage'].includes(subject);
    if(route&&!visible)continue;
    actions.push({subject,choice,verb:offer.verb,label});
    if(route&&offer.verb==='go')
      facts.push(claim(subject,'route',true,{door:'You can go through a door.',
        stairs:'Stairs are available.',passage:'You can take a passage.'}[subject]));
    else if(label==='Open the door'||label==='Pick the lock · Thieves')
      facts.push(claim('door','reach',true,'A door is within reach.'));
    else if(label==='Examine the open passage')
      facts.push(claim('passage','open',true,'You can examine an open passage.'));
  }
  return {visible:visible&&!encounter,facts,actions};
}
const signalIDs=['message','awakened-mind','thieves-cant','druidic'];
function event({cause,target,data,kind,audience},{s,scope}){
  const k=scope.actor;
  if(cause==='floor'&&kind==='once'&&target===k&&s.members[k].facts.includes('gap'))
    return {kind:'knowledge',...claim('floor','gap',5,'You previously found a five-foot gap in the floor.')};
  if(kind!=='repeat'&&kind!=='once')return;
  if(cause==='light'&&actor(target)&&Number.isSafeInteger(data?.until))
    return {kind:'change',...claim('light','lit',true,'A light came on nearby.')};
  if(cause==='light.expired'&&target===k&&Number.isSafeInteger(data?.at))
    return {kind:'change',...claim('light','lit',false,'Your light went out.')};
  if(cause==='sound'&&actor(target)&&typeof data?.place==='string')
    return {kind:'change',...claim('bell','rang',true,'You heard a bell ring.')};
  if(target==='local'&&/^encounter\.[a-z0-9._-]+$/.test(cause))
    return {kind:'change',...claim('encounter','state','started','An encounter began.')};
  if(target==='local'&&/^resolved\.[a-z0-9._-]+$/.test(cause))
    return {kind:'change',...claim('encounter','state','ended','An encounter ended.')};
  if(target==='local'&&/^retreat\.[a-z0-9._-]+$/.test(cause))
    return {kind:'change',...claim('encounter','state','retreat','You withdrew from an encounter.')};
  if(cause==='travel'&&target===k&&data?.token!==undefined)
    return {kind:'change',...claim('travel','crossed',true,'You moved to another place.')};
  if(target===k&&actor(data?.actor)&&data.actor!==k&&data.target===k&&
    audience.includes(data.actor)&&signalIDs.includes(data.id)&&cause==='personal.'+data.id){
    if(data.signal==='healing')return {kind:'report',speaker:'companion',
      ...claim('companion','asked','healing','Your companion told you they needed healing.')};
    if(data.signal==='together')return {kind:'report',speaker:'companion',
      ...claim('companion','asked','together','Your companion asked about staying together.')};
  }
}
module.exports={current,event};
