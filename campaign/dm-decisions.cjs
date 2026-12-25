'use strict';
// Local typed proposals. Keep writer identities, state and commands in this
// process. Neither the offer nor the response authorizes an external request.
const {Area:A,AreaPlay:P,AreaStore:S,Square,DMTactics:T,DMRules:R,Characters:C,
  DMNarrator:N}=require('./game-runtime.cjs');
const receipts=require('./production-rules.cjs').createRules(C);
const {randomBytes}=require('node:crypto');
const digest=x=>A.hash(A.canonical(x));
const refused=()=>{throw Error('That decision is unavailable.')};
function check(ok){if(!ok)refused()}
function guard(f){try{return f()}catch{refused()}}
const stories=Object.freeze(['go','take','give','show','talk','check','inspect','draw','pay','finish','reveal']);
const registry=A.freeze({version:1,rules:R.version,story:stories,board:'DMTactics.view',world:'DMWorld.view',
  explicitStory:['camp'],
  localOnly:['speak','report','handoff','advance','ring','switch','group','confirm','cancel','auto','end','resume','return','resumeCamp','breakCamp','battleTime']});
const norm=text=>text.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
function story(b,text){
  const {area,play}=b;
  // A linked party carries its selected build back into the reader. An
  // isolated practice board has no such story authority.
  check((!b.board?.heroBuild||play.partyBuild)&&!S.readerLocked(b)&&!b.tacticalDraft&&!play.ending&&!play.trip);
  const actions=P.options(area,play).map((o,n)=>({...o,n}));
  // Only a foreground request naming one rest may open its ordinary prompt.
  // Do not include camp as a possible interpretation of unrelated text.
  const line=norm(text).replace(/[.!]$/,'').trim();
  if(/\b(?:rest|resting)\b/u.test(line)||/^camp\b/u.test(line)){
    const rest=actions.filter(o=>o.verb==='camp'&&['short','long'].includes(o.id)&&
      [o.id+' rest','take a '+o.id+' rest',norm(o.label)].includes(line));
    check(rest.length===1&&actions.filter(o=>norm(o.label)===norm(rest[0].label)).length===1);
    check(b.board&&b.board.members.every(id=>b.board.actors[id].hp>0));
    return rest;
  }
  return actions.filter(o=>stories.includes(o.verb)&&o.id);
}
function checkSkill(b,id,label){
  const def=b.area.events.find(x=>x.id===id);
  check(def?.on==='check');
  const who=b.play.actor;
  const actor=P.character(b.area,who,b.play);
  const fatigue=b.board?.actors[who]?.fatigue;
  const request={kind:'skill',ability:R.skills[def.skill],skill:def.skill,dc:def.dc,
    effects:fatigue?{exhaustion:fatigue}:{}};
  const verified=R.preview(R.fromCharacter(C,actor),request);
  check(verified.modifier===C.skill(actor,def.skill));
  const signed=(verified.modifier>=0?'+':'')+verified.modifier;
  check(label.endsWith(' · '+def.skill+' '+signed+' vs DC '+def.dc));
  // Match the game writer's actor, including two independently built allies.
  check(verified.dice===(fatigue||def.skill==='Stealth'&&actor.cls==='fighter'?2:1));
  check(!!fatigue===label.includes(' · Exhaustion, lower of two rolls · '));
  return verified;
}
function board(b){
  const v=P.view(b.area,b.play);
  check(!b.play.trip&&!b.play.ending&&v.encounter&&(v.together||b.play.lostAlly));
  check(!b.area.encounter.map.encounters||!b.play.cleared||S.readerLocked(b));
  const board=b.board,ctx={actor:T.owner(board),play:b.play.play,revision:board.revision};
  check(ctx.actor&&!board.walk&&!b.tacticalDraft?.pending&&!board.battle?.aim);
  return {doc:b.area.encounter.map,board,ctx};
}
// The local board owns every roll. Reject an incompatible transition before
// handing it to the writer. A walk can itself start an encounter on arrival.
function verifyBoard(doc,before,result){
  const after=result.board;
  if(!before.battle){
    const arrived=after.walk?Square.step(doc,after,{kind:'finish'}):after;
    if(arrived.battle)for(const id of arrived.members){
      const {rolls,units}=arrived.battle;
      const dice=rolls.filter(r=>r.actorId===id&&r.kind==='initiative');
      const reply=receipts.battle(before.actors[id],{command:1,kind:'initiative'},dice);
      check(reply.total===units[id].initiative);
    }
  }else if(result.commands.some(c=>c.intent?.aim?.action==='stabilize')){
    const actor=before.actors[before.battle.active];
    const dice=after.battle.rolls.slice(before.battle.rolls.length).filter(r=>r.kind==='medicine');
    receipts.battle(actor,{command:after.battle.sequence,kind:'medicine'},dice);
  }
  return result;
}
// The caller supplies a trusted current-state reader, never model-supplied state.
// A v3 preview is a promise to evaluate the condition on confirmation.
// Legacy prompts have no stamp and may legitimately be upgraded. A writer
// transfer cannot clear a recorded condition or manufacture an old result.
function consistentChecks(history){
  let preview=null;
  for(const entry of history){
    const verb=entry.action.verb;
    if(verb==='handoff')continue;
    if(preview){
      check(verb==='cancel'||(verb==='confirm'&&entry.actor===preview.actor&&entry.checkAt>=preview.checkAt));
      preview=null;
    }
    if(verb!=='confirm'&&Object.hasOwn(entry,'checkAt'))preview=entry;
  }
  // Offers are only available when no decision is pending.
  check(!preview);
}
function project(mode,b,world,text,initial=false){
  let items,head,who;
  if(mode==='world'){
    const v=world.view(b);
    check(!v.pending&&!v.ending);
    who=v.actor;head=digest([world.basis,b.head,b.play,b.revision,who]);
    items=v.actions.filter(o=>!['confirm','cancel','speak'].includes(o.id));
  }else{
    check(b.play.writer==='app'&&b.area.digest===b.play.digest&&!b.play.pending&&!b.reserved);
    // Verify history at the issue boundary. Bind all later snapshots, including
    // any tactical evidence, to that exact verified content and writer state.
    S.inspect(b,initial);
    if(initial)consistentChecks(b.play.history);
    if(mode==='story'){items=story(b,text);who=b.play.actor}
    else{
      check(mode==='board');
      const {doc,board:position,ctx}=board(b);
      const v=T.view(doc,position,ctx);
      who=ctx.actor;
      items=v.choices.filter(o=>o.cost!=='End turn'&&!/^(?:confirm|cancel|end turn)$/i.test(o.label));
    }
    head=digest(b);
  }
  const visible=items.filter(o=>items.filter(item=>norm(o.label)===norm(item.label)).length===1);
  check(visible.length>0&&visible.length<=1024);
  return {items:visible,who,head:digest([registry.version,R.version,mode,head,who,visible])};
}
function open({mode,read,text,world}){
  return guard(()=>{
    check(A.plain(text,240));
    const intent=N.intent(text);
    // The authored title contains a conjunction. Accept that exception only
    // for a complete, uniquely visible board label and bind its sole reply.
    const exact=mode==='board'&&intent==='clarify'&&norm(text).startsWith('stick and move · ');
    check(intent==='action'||exact);
    const original=project(mode,read(),world,text,true);
    const offered=exact?original.items.filter(o=>norm(o.label)===norm(text)):original.items;
    check(!exact||offered.length===1);
    const nonce=randomBytes(16).toString('hex');
    const packet=A.freeze({version:1,mode,nonce,choices:offered.map(({label},index)=>({index,label}))});
    function resolve(raw,b){
      const msg=A.parse(raw,512,3);
      A.keys(msg,'version mode nonce index');
      check(msg.version===1&&msg.mode===mode&&msg.nonce===nonce&&A.integer(msg.index,0,packet.choices.length-1)&&
        !Object.is(msg.index,-0));
      const now=project(mode,b,world,text);
      check(now.head===original.head);
      const o=exact?now.items.find(item=>item.label===offered[msg.index].label):now.items[msg.index];
      const base={actor:now.who,label:o.label,mode};
      if(mode==='world'){
        const command=world.request(b,o.id);
        return {preview:{...base,cost:o.cost},command};
      }
      if(mode==='story'){
        // The rest writer supplies the complete cost, including concentration.
        // A generic "consider" prompt would only show the duration.
        const command=P.request(b.area,b.play,o.verb==='camp'?{verb:o.verb,id:o.id}:
          {verb:'consider',n:o.n,label:o.label,text});
        const projected=P.step(b.area,b.play,command,b.board);
        check(projected.pending?.action.id===o.id&&projected.pending.action.verb===o.verb&&projected.random===b.play.random&&
              projected.rolls.length===b.play.rolls.length&&projected.tick===b.play.tick&&
              projected.elapsed===b.play.elapsed&&!projected.history.at(-1).region);
        if(o.verb==='check')checkSkill(b,o.id,projected.pending.label);
        return {preview:{...base,cost:projected.pending.label},command};
      }
      const {doc,board:position,ctx}=board(b);
      const input={guided:{text,choice:o.choice,label:o.label}};
      const tactical=T.propose(doc,position,ctx,input);
      check(tactical.kind==='proposal'&&tactical.preview===o.preview&&tactical.cost===o.cost);
      return {preview:{...base,cost:o.cost,detail:o.preview},tactical};
    }
    // A review is a capability held by the controller, never serialized to
    // the assistant. Regenerate before confirmation, even on the same turn.
    function review(raw){
      return guard(()=>{
        const first=resolve(raw,read());let closed=false;
        const preview=A.freeze(first.preview);
        return Object.freeze({preview,cancel(){closed=true},confirm(){
          return guard(()=>{
            check(!closed);closed=true;
            // Use the same snapshot for binding, reconstruction and resolution.
            const b=read(),actual=resolve(raw,b);check(digest(first)===digest(actual));
            if(mode==='board'){
              const {doc,board:position,ctx}=board(b);
              return verifyBoard(doc,position,T.resolve(doc,position,ctx,actual.tactical,true));
            }
            // Story and world commands still use the ordinary writer and any
            // required in-game confirmation. No proposed flags are forwarded.
            return A.freeze(actual.command);
          });
        }});
      });
    }
    return Object.freeze({packet,review});
  });
}
module.exports=Object.freeze({open,registry});
