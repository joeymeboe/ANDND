// Local conversation handoff. Keep the expected binding with the trusted writer.
// The reader has no access to the world, actor sheets, raw journal or save.
'use strict';
function makeWitness(A,N){
  const hash=x=>A.hash(A.canonical(x));
  const check=ok=>{if(!ok)throw Error('Conversation unavailable.')};
  const id=x=>typeof x==='string'&&/^[a-z][a-z0-9._-]{0,62}$/.test(x)&&!['prototype','constructor'].includes(x);
  const tag=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
  const line=(s,max=200)=>A.plain(s,max)&&!/[<>\r\n]/.test(s);
  function verified(p){
    A.keys(p,'play revision actor speaker name audience tone traits claims promises');
    check(id(p.play)&&id(p.actor)&&id(p.speaker)&&p.actor!==p.speaker&&A.integer(p.revision,0,4096));
    const audience=p.audience;
    check(Array.isArray(audience)&&audience.length>0&&audience.length<=256&&audience.every(id)&&
          new Set(audience).size===audience.length&&audience.includes(p.actor)&&!audience.includes(p.speaker));
    check(line(p.name,120)&&['reserved','neutral','warm','wary'].includes(p.tone));
    check(Array.isArray(p.traits)&&p.traits.length<=1&&p.traits.every(t=>line(t,64)));
    check(Array.isArray(p.claims)&&p.claims.length<=6&&Array.isArray(p.promises)&&p.promises.length<=4);
    if(audience.length>1)check(!p.promises.length);
    for(const c of p.claims){
      A.keys(c,'text topic source revision');
      check(line(c.text)&&id(c.topic)&&A.integer(c.revision,0,p.revision));
      check(['direct','report','speech'].includes(c.source));
      if(c.source==='speech')check(c.topic==='speech'&&audience.length===1);
    }
    for(const c of p.promises){
      A.keys(c,'text status revision');
      check(line(c.text)&&['open','broken','kept'].includes(c.status)&&A.integer(c.revision,0,p.revision));
    }
    return p;
  }
  function prepare(game,state,speaker,question,options={}){
    check(tag(game.basis)&&tag(state.head)&&line(question,360));
    const packet=verified(game.packet(state,speaker,options));
    const scope=hash([1,game.basis,state.head,packet.play,packet.actor,packet.speaker,packet.audience,
                      packet.revision,options.topic??null,question]);
    const text=A.canonical({version:1,scope,packet,question});
    check(A.size(text)<=32768);
    return A.freeze({text,expected:{scope,digest:A.hash(text)}});
  }
  function read(text,trusted){
    try{
      A.keys(trusted,'scope digest');
      check(tag(trusted.scope)&&tag(trusted.digest)&&typeof text==='string'&&text.length<=32768);
      check(A.hash(text)===trusted.digest);
      const body=A.parse(text,32768,8);
      A.keys(body,'version scope packet question');
      check(A.canonical(body)===text&&body.version===1&&body.scope===trusted.scope&&line(body.question,360));
      const p=verified(body.packet);
      const plan=N.plan({packet:()=>p},null,p.speaker,body.question);
      return A.freeze({version:1,scope:body.scope,actor:p.actor,speaker:p.speaker,revision:p.revision,
        tone:p.tone,traits:p.traits,answer:plan.variants[p.revision%plan.variants.length],
        sources:plan.evidence});
    }catch{throw Error('Conversation unavailable.')}
  }
  function receive(game,current,speaker,question,options,reply){
    // Rebuild from the current audience even if a different slot happens to have
    // the same revision number. No untrusted result is handed to a writer.
    const now=prepare(game,current,speaker,question,options);
    const response=read(now.text,now.expected);
    check(typeof reply==='string'&&A.canonical(response)===reply);
    return response;
  }
  return Object.freeze({prepare,read,receive});
}
if(typeof module!=='undefined'&&module.exports)
  module.exports=makeWitness(require('../game/area.js'),require('../game/dm-narrator.js'));
