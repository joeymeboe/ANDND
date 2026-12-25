// One offline implementation for the desktop and the public touch preview.
// The public content pin is independent of any supplied game or saved state.
// A presenter may offer a choice of two local styles, never unconstrained text.
'use strict';
function makeDMVoice(A,N,objectives){
const publicBasis='8949bc1a587b2d3d97146093ce69e9d6e2ba884e7d0db63da0648f9d304a80fb';
const hash=x=>A.hash(A.canonical(x));
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
const profile='local-composer.1';
function planFor(game,state,person,text,options){
  if(!Object.hasOwn(options,'journalVersion'))return N.plan(game,state,person,text,options);
  A.keys(options,'journalVersion');
  const topic=objectives.match(text);
  A.valid(options.journalVersion===1&&topic!==null&&person==='journal');
  const v=game.view(state);
  A.valid(!v.pending&&!v.ending&&!state.prompt);
  const result=objectives.read(v,topic);
  return {speaker:person,actor:v.actor,audience:[v.actor],play:v.play,revision:v.revision,evidence:[],
    variants:[result.line],choices:result.choices};
}
function choices(view,plan){
  return plan.choices??view.actions.slice(0,3).map(({id,label,cost})=>({id,label,cost}));
}
function begin(game,state,person,text,options={}){
  const plan=planFor(game,state,person,text,options);
  const binding=hash([game.basis,state.head,plan,text]);
  const fallback=plan.revision%plan.variants.length;
  const eligible=game.basis===publicBasis&&N.intent(text)==='question'&&
    plan.evidence.length>0&&plan.evidence.every(e=>e.source==='direct'&&e.revision===0);
  const challenge=eligible?token():null;
  const packet=eligible?A.freeze({version:1,profile,challenge,
    kind:'answer',tone:game.packet(state,person,options).tone,
    choices:['direct','conversational'],parts:plan.evidence.map((_,i)=>i)}):null;
  function finish(current,raw){
    const fresh=planFor(game,current,person,text,options);
    A.valid(hash([game.basis,current.head,fresh,text])===binding,'Expired conversation');
    let selection=fallback,mode='local';
    if(packet&&raw){
      try{
        const p=A.parse(raw,512,3);
        A.keys(p,'version challenge kind variant parts');
        A.valid(p.version===1&&p.challenge===challenge&&p.kind===packet.kind&&
          A.integer(p.variant,0,fresh.variants.length-1)&&!Object.is(p.variant,-0)&&
          A.canonical(p.parts)===A.canonical(packet.parts));
        selection=p.variant;mode='assisted';
      }catch{/* Refusal and invalid wording use the local realization. */}
    }
    const receipt={version:1,binding,mode,selection,line:fresh.variants[selection]};
    return A.freeze({...receipt,digest:hash(receipt)});
  }
  function restore(current,receipt,expected){
    A.keys(receipt,'version binding mode selection line digest');
    const {digest,...rest}=receipt;
    A.valid(expected===digest&&hash(rest)===digest&&binding===receipt.binding&&
      receipt.version===1&&['assisted','local'].includes(receipt.mode)&&
      A.integer(receipt.selection,0,plan.variants.length-1)&&
      (!packet?receipt.mode==='local':true)&&plan.variants[receipt.selection]===receipt.line);
    A.valid(hash([game.basis,current.head,planFor(game,current,person,text,options),text])===binding);
    return receipt.line;
  }
  return Object.freeze({packet,finish,restore});
}
// No OpenAI endpoint or credentials. The deployed budget policy has no
// paid narration mode. An explicit local selector can time out or decline.
async function speak(turn,current,choose,timeout=750,signal){
  if(!turn.packet||!choose||signal?.aborted)return turn.finish(current());
  A.valid(A.integer(timeout,1,3000));
  const c=new AbortController(),stop=()=>c.abort();
  let timer,raw;
  signal?.addEventListener('abort',stop,{once:true});
  try{
    timer=setTimeout(stop,timeout);
    raw=await Promise.race([
      new Promise(resolve=>c.signal.addEventListener('abort',()=>resolve(null),{once:true})),
      choose(turn.packet,c.signal)
    ]);
  }catch{raw=null}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
  return turn.finish(current(),signal?.aborted?null:raw);
}

const check=ok=>A.valid(ok,'Conversation unavailable');
const same=(a,b)=>A.canonical(a)===A.canonical(b);
const role=({speaker,actor,audience,revision,play,evidence})=>({speaker,actor,audience,revision,play,evidence});
const match=(g,s,row)=>row.play===s.play&&row.basis===g.basis&&row.revision<=s.revision&&
  row.head===(row.revision===s.revision?s.head:s.history[row.revision]?.head);
function journal(game,current,store){
  function load(){
    const state=current();
    game.view(state);
    const raw=store.read();
    if(raw===null)return {head:null,rows:[]};
    check(typeof raw.text==='string'&&raw.text.length<8*1024*1024&&A.hash(raw.text)===raw.head);
    const root=A.parse(raw.text,8*1024*1024,12);
    A.keys(root,'version rows');
    check(root.version===1&&Array.isArray(root.rows)&&root.rows.length<=4096&&A.canonical(root)===raw.text);
    let revision=0;
    const ids=new Set();
    for(const row of root.rows){
      A.keys(row,'id basis play head revision speaker actor audience topic text evidence options reply next');
      check(!ids.has(row.id)&&revision<=row.revision&&match(game,state,row));
      ids.add(row.id);revision=row.revision;
    }
    return {head:raw.head,rows:root.rows};
  }
  let snapshot=load();
  // These are private questions, never commands. A change of listener,
  // revision or draft after selection invalidates the result.
  function prepare(id,person,text,options={}){
    const state=current(),view=game.view(state);
    check(A.plain(id,96)&&A.plain(text,360)&&!view.pending&&!state.prompt&&!view.ending);
    check(['greeting','question','clarify'].includes(N.intent(text)));
    const metadata=A.freeze(A.copy(options));
    const old=snapshot.rows.find(row=>row.id===id);
    if(old){
      check(old.text===text&&old.actor===view.actor&&old.speaker===person&&same(metadata,old.options)&&match(game,state,old));
      return Object.freeze({packet:null,finish:()=>{check(current()===state);return old.reply.line}});
    }
    const turn=begin(game,state,person,text,metadata),plan=planFor(game,state,person,text,metadata);
    const next=choices(view,plan);
    const before=snapshot,base={id,basis:game.basis,head:state.head,...role(plan),topic:metadata.topic??null,
      text,options:metadata,next};
    let active=true,cancelled=false;
    return Object.freeze({
      packet:turn.packet,
      cancel(){active=false;cancelled=true},
      async finish(choose,timeout,signal){
        check(active&&!signal?.aborted&&current()===state&&snapshot===before);
        active=false;
        const reply=await speak(turn,current,choose,timeout,signal);
        check(!cancelled&&!signal?.aborted&&current()===state&&snapshot===before&&before.rows.length<4096);
        const rows=[...before.rows,{...base,reply}];
        const bytes=A.canonical({version:1,rows});
        check(A.size(bytes)<8*1024*1024);
        const raw={head:A.hash(bytes),text:bytes};
        check(store.commit(before.head,raw)===true);
        const readback=load();
        check(readback.head===raw.head);
        snapshot=readback;
        return reply.line;
      }
    });
  }
  function entries(){
    const s=current(),actor=game.view(s).actor;
    for(const row of snapshot.rows)check(match(game,s,row));
    return A.freeze(snapshot.rows.filter(r=>r.audience.includes(actor)).map(r=>({
      speaker:r.speaker,question:r.actor===actor?r.text:null,line:r.reply.line,revision:r.revision,
      next:r.head===s.head&&r.actor===actor?A.copy(r.next):[]
    })));
  }
  // Rebuild from the writer before exposing any restored answer. The local
  // storage checksum by itself cannot authorize a change of listener.
  function audit(){
    const state=current();
    let cursor=game.create(state.play,state.seed);
    for(const row of snapshot.rows){
      check(match(game,state,row));
      while(cursor.revision<row.revision)cursor=game.step(cursor,state.history[cursor.revision]);
      check(!cursor.pending&&!cursor.prompt&&!cursor.ending&&A.plain(row.id,96)&&A.plain(row.text,360));
      check(['greeting','question','clarify'].includes(N.intent(row.text)));
      const plan=planFor(game,cursor,row.speaker,row.text,row.options);
      check(same(role(row),role(plan))&&row.topic===(row.options.topic??null));
      check(same(choices(game.view(cursor),plan),row.next));
      const turn=begin(game,cursor,row.speaker,row.text,row.options);
      check(turn.restore(cursor,row.reply,row.reply.digest)===row.reply.line);
    }
    return Object.freeze({count:snapshot.rows.length,head:snapshot.head});
  }
  if(snapshot.rows.length)audit();
  return Object.freeze({prepare,entries,audit});
}
return Object.freeze({begin,speak,journal});
}
if(typeof module!=='undefined'&&module.exports)module.exports=makeDMVoice;
