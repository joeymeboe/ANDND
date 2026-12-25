'use strict';
// Desktop-only witness v1 comparison. A quote is taken from the writer's
// committed, filtered view. Neither the local composer's styling nor a
// generated answer is authorized for the private roles.
const {check,digest,fields}=require('../rules-expansion/record.cjs');
const {Area:A,DMNarrator:N}=require('../game-runtime.cjs');
const {bind}=require('./actor_cluster31.cjs');
const W=require('../dm-witness.js'),V=require('../dm-voices.cjs');
const hash=value=>digest(A.canonical(value));
const pin='259f6a735f1bdbc3605a25cebbb524eeb017ba46a88d7fa9805d1368722292cf';
function attach(role,register,files,receipt){
  const reader=bind(role,register,files);
  check(typeof receipt==='string'&&digest(receipt)===pin);
  const reviewed=JSON.parse(receipt);
  check(reviewed.authority==='review-only'&&reviewed.reference===digest(files.raw)&&
        reviewed.boundary===digest(files.extra)&&reviewed.trials===digest(files.trials));
  const basis=hash(['actor-voice-v1',pin,digest(register)]);
  const persons=A.read(files.staged).people;
  const ids=JSON.parse(register).actors;
  check(ids.length===persons.length&&ids.length===2&&ids.every(k=>k.trust==='fixed'&&k.variant===null));
  function open(config,latest){
    check(typeof latest==='function');
    const host=reader.session(config);
    let pending=null;
    function current(){
      // The host retains head and actor separately from the submitted slot.
      const cp=latest();
      fields(cp,['checkpoint','head','actor']);
      const model=host.state(cp.checkpoint,cp.head),state=host.api.restore(cp.checkpoint);
      check(cp.actor===state.reader.actor&&!state.pending&&!state.reader.pending&&!state.reader.ending&&!state.onBoard);
      const view=host.api.view(state);
      check(view.actor===cp.actor&&!view.pending&&hash(view)===model.reader);
      return {actor:cp.actor,state,model,view,head:cp.head};
    }
    function available(){
      return A.freeze(current().model.identities.filter(p=>p.seen).map(({id})=>id));
    }
    function offer(key,question){
      pending=null;
      check(typeof key==='string'&&typeof question==='string'&&A.plain(question,360)&&!/[<>\r\n]/.test(question));
      const {actor,state,model,view,head}=current();
      const n=model.identities.findIndex(row=>row.id===key&&row.seen);
      check(n>=0);
      const member=persons[n],identity=model.identities[n];
      check(view.speakers.length===persons.length&&view.speakers[n]===member.name);
      check(view.speakers.filter(x=>x===member.name).length===1);
      const own=state.contacts.filter(c=>c.actor===actor);
      const heard=own.filter(c=>c.speaker===member.id);
      check(heard.length===identity.contacts&&own.length===view.messages.length);
      const supported=N.intent(question)==='question'&&
        /^(?:(?:can|could|will|would) you repeat that|tell me again|what do you know)[?.!]?$/i.test(question);
      // A fixed clarification carries no packet, social state or action.
      if(!heard.length||!supported)return A.freeze({status:heard.length?'clarify':'contact-required',
        clarification:heard.length?'Ask to hear the previous line again.':'Talk to this speaker first.',
        permissions:[],handoff:null});
      const last=heard.at(-1),index=own.indexOf(last),entry=state.entries.findIndex(c=>c.id===last.id);
      check(index>=0&&entry>=0&&view.messages[index]===member.text);
      const source=state.entries[entry];
      check(source.actor===actor&&((source.action.type==='reader'&&source.action.command.verb==='talk'&&
        source.action.command.id===member.id)||(source.action.type==='contact'&&source.action.speaker===member.id)));
      const speaker='s'+key.slice(0,48),play='r'+state.reader.play;
      const frame=A.freeze({head,revision:model.revision});
      // Neutral is the comparison renderer's unstyled mode. The authored
      // speech itself is the only permitted text. No stance is inferred.
      const filtered=A.freeze({actor,speaker,play,revision:model.revision,name:member.name,
        audience:[actor],tone:'neutral',promises:[],traits:[],
        claims:[{topic:'repeat',text:view.messages[index],revision:entry+1,source:'direct'}]});
      const game=Object.freeze({basis,packet:(s,person,options)=>{
        fields(options,[]);check(person===speaker&&s===frame);return filtered;
      }});
      const handoff=W.prepare(game,frame,speaker,question);
      const turn=V.begin(game,frame,speaker,question);
      check(turn.packet===null);
      const receipt=turn.finish(frame);
      check(receipt.mode==='local'&&receipt.line===turn.restore(frame,receipt,receipt.digest));
      const ticket={};
      pending=ticket;
      function cancel(){check(pending===ticket);pending=null;}
      function receive(raw){
        check(pending===ticket);
        const fresh=current();
        check(fresh.head===head&&fresh.actor===actor&&fresh.model.basis===model.basis);
        const reply=W.receive(game,frame,speaker,question,{},raw);
        check(reply.version===1&&reply.actor===actor&&reply.speaker===speaker&&reply.answer===receipt.line);
        check(reply.sources.length===1&&reply.sources[0].source==='direct'&&reply.sources[0].revision===entry+1);
        // Return a proof of agreement only. Never emit the stylistic variant,
        // the source line, a role profile, a claim, or a production proposal.
        return A.freeze({version:1,status:'matched',source:entry+1,revision:model.revision,
          witness:hash([basis,head,key,actor,identity.history,filtered.claims[0],receipt.digest]),
          quote:hash(view.messages[index]),permissions:[]});
      }
      return Object.freeze({status:'compare',handoff,receive,cancel});
    }
    return Object.freeze({available,offer});
  }
  return Object.freeze({open});
}
module.exports=Object.freeze({attach});
