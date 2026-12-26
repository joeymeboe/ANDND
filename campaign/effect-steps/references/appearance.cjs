'use strict';

// Project a verified pair of references without translating an old style to
// an invented slot, a new item, or a grant. No source access or style lookup.
module.exports = function(records,input,host) {
  const {fields,ordered,identity,integer}=host.inputs;
  const {play,pair,authority,previous}=fields(input,['play','pair','authority','previous'],'references');
  const hold=reason=>({status:'hold',reason,write:false});
  const pin=x=>host.digestText(JSON.stringify(ordered(x)));
  const roles=['hero','ally'];
  const common=['v','style','build','face','skin','hair','hairColor','cloth'];
  if (!play || play!==authority.play || authority.source!==pin([play,pair])) return hold('origin');
  fields(pair,roles,'references.pair');
  fields(authority.seats,roles,'references.seats');
  const picks=new Map(Object.entries(pair));
  const owners=new Map(Object.entries(authority.seats));
  const actors=new Set();
  const attachments=[];
  for (const role of roles) {
    const {base,pick}=fields(picks.get(role),['base','pick'],'references.entry');
    const ref=owners.get(role);
    const actor=identity(ref.actor,'references.actor');
    if (actors.has(actor) || ref.approved!==true ||
        ref.proof!==pin([play,role,actor,base,pick])) return hold('owner');
    actors.add(actor);
    // Preserve owner-attested preset or automatic values verbatim. Their
    // representation is defined by the issuer, never inferred from a label.
    let generation=ref.kind;
    if (generation==='custom') {
      const version=integer(pick?.v,'references.version',1);
      if (version>3) return hold('version');
      fields(pick,version===3?[...common,'items','hidden']:common,
        'references.pick',version===2?['item']:[]);
      generation='pick.v'+version;
    } else if (generation!=='automatic' && !(generation==='preset' && typeof pick==='string' && pick.length)) {
      return hold('kind');
    }
    if (ref.kind==='automatic' && pick!==null && typeof pick!=='string') return hold('kind');
    attachments.push({role,actor,generation,base,pick});
  }
  function immutable(value) {
    if (value===null || typeof value!=='object') return value;
    if (Array.isArray(value)) return Object.freeze(value.map(immutable));
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([key,v])=>[key,immutable(v)])));
  }
  const copy=immutable({play,attachments});
  const digest=pin(copy);
  if (authority.expected!==digest) return hold('output');
  if (previous!==null) {
    if (pin(previous)!==digest) return hold('conflict');
    return {status:'unchanged',write:false,digest};
  }
  return Object.freeze({status:'references',write:false,copy,digest});
};
