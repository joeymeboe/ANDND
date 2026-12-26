'use strict';

// Facts, approved responses and visibility lists are provided by the world
// owner for a single witnessed event. A request never supplies dialogue.
module.exports = function(records,input,host) {
  const {fields,typed,integer,identity,index,list,requireValue} = host.inputs;
  const {event,people,history,policy,viewer,now,language} = fields(input,
    ['event','people','history','policy','viewer','now','language'],'exchange');
  const {id,speaker,listener,topic,observers} = fields(event,
    ['id','speaker','listener','topic','observers'],'speech');
  const time = integer(now,'time',0);
  identity(id,'event');
  const roster = index(people,'people');
  const roles = list(observers,'observers');
  const none = {requests:[],shown:[]};
  const actor = roster.get(speaker);
  const other = roster.get(listener);
  if (!actor || !other || speaker === listener || actor.canSpeak !== true ||
      other.canHear !== true || !roles.includes(listener) ||
      !actor.languages.includes(language) || !other.languages.includes(language)) return none;
  const rule = index(policy,'responses').get(topic);
  if (!rule || !rule.kinds.includes(other.kind) ||
      !rule.relationships.includes(other.relationship) || other.blocked.includes(topic)) return none;
  const memory = index(history,'history').get(rule.requires);
  if (!memory || !memory.observers.includes(speaker) ||
      (memory.until !== null && time >= integer(memory.until,'memory',0))) return none;
  const until = integer(time + integer(rule.duration,'duration',1),'expiry',1);
  const action = identity(rule.constraint,'constraint');
  const response = identity(rule.response,'response');
  const requests = [{event:id,subject:listener,source:speaker,constraint:action,until,
    testimony:identity(memory.id,'memory'),response}];
  const witness = roster.get(viewer.observer);
  if (!witness || !roles.includes(viewer.observer) || witness.canHear !== true ||
      viewer.id !== id || viewer.authority !== 'knowledge' || viewer.visibility === 'internal' ||
      !witness.languages.includes(language)) return {requests,shown:[]};
  requireValue(new Set(roles).size===roles.length,'speech.duplicate');
  // Let the scoped record codec refuse invisible identities before projection.
  try {
    typed(records,'Witness',viewer);
    typed(records,'Projection',{observer:viewer.observer,at:viewer.at,offers:[],events:[],effects:[],messages:[response]});
    for (const ref of [viewer.observer,speaker,listener]) typed(records,'Value',{kind:'ref',id:ref});
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return {requests,shown:[]};
  }
  return {requests,shown:[{speaker,listener,response}]};
};
