// Restricted desktop audit over two host-verified journal checkpoints. No
// authoring text, player dialogue or additions to either journal are returned.
'use strict';
const {Area:A}=require('../game-runtime.cjs');
const {check,digest,fields}=require('../rules-expansion/record.cjs');
const {open}=require('../dm-session40.cjs');
const pin='96d041ec20bc8c91737a70ecd669a881e2c1a477daa203607ab0a689ec1d2a59';
const original='5575a2229f0d4b448dd92c864449ef24e0656041c712e108696439238e62fcb4';
const creator='04d62e84d745a2c7bbccf73df21829b3bb59384690a94fdf554161dc8810cae9';
const tag=x=>digest(A.canonical(x));
const same=(x,y)=>check(A.canonical(x)===A.canonical(y));
const actors=['hero','ally'];
function bind(role,source,version=original){
  check(role==='editor'&&typeof source==='string'&&digest(source)===pin);
  // Select the edition from the trusted journal owner, never the submitted play.
  check(version===original||version===creator);
  const definition=JSON.parse(source),dm=open({creator:version===creator}),a=dm.catalog();
  check(version===dm.revision&&definition.authority==='disposable-review-only');
  const events=new Map(a.events.map(e=>[e.id,e]));
  const local=definition.events.filter(x=>x.category==='local'&&events.get(x.id)?.on==='finish');
  const signalRoute=definition.rules.houseExit,hear=definition.actors.waiting;
  check(local.length===3&&a.routes.some(r=>r.id===signalRoute&&[r.from,r.to].includes(hear)));
  // Rebuild the observations from the authenticated decisions. A journal
  // audience is a different property from owning the underlying evidence.
  function read(state,head){
    const saved=dm.restore(state,head),s=saved.play;
    const at={hero:a.entry,ally:a.entry},known={hero:[],ally:[]};
    const deliveries=[],owners=Object.fromEntries(a.items.map(x=>[x.id,x.at]));
    const living=()=>lost?['hero']:actors.slice();
    let grouped=false,lost=false,gate=false,pending=null,finish=null,roll=0;
    const learn=(k,id,h)=>{
      if(known[k].includes(id))return;
      known[k].push(id);
      deliveries.push({turn:h.turn,kind:'observation',audience:[k],proof:tag([pin,h.id,id,k])});
    };
    for(const h of s.history){
      const k=h.actor,other=k==='hero'?'ally':'hero',here=at[k],x=h.action;
      check(!finish&&living().includes(k));
      if(x.verb==='cancel'){check(pending);pending=null;continue}
      if(x.verb==='consider'){
        // In this adapter the only considered actions are the catalog's
        // personal conversations. The index also depends on available items.
        const i=x.n-a.items.filter(t=>owners[t.id]===here||
                        !lost&&owners[t.id]===k&&at[other]===here).length;
        const p=a.people.filter(p=>p.at===here)[i];
        check(!pending&&p&&definition.actors.members.includes(p.id));
        pending={verb:'talk',id:p.id};continue;
      }
      if(['check','finish','give'].includes(x.verb)){
        check(!pending);
        pending=x;continue;
      }
      check(!!pending===(x.verb==='confirm'));
      const {verb,id}=pending||x;
      pending=null;
      if(verb==='switch')continue;
      if(verb==='loss'){
        lost=true;grouped=false;
        for(const id of Object.keys(owners))if(owners[id]==='ally')owners[id]='hero';
        same(h.audience,['hero']);continue;
      }
      if(verb==='victory'){
        for(const who of h.audience){check(living().includes(who));learn(who,a.encounter.victoryFact,h)}
        continue;
      }
      if(verb==='group'){grouped=!grouped;continue}
      if(verb==='go'){
        const route=a.routes.find(r=>r.id===id);
        check(id!==definition.rules.concealedRoute&&[route.from,route.to].includes(here));
        const to=route.from===here?route.to:route.from;
        same(h.audience,grouped?[k,other]:[k]);
        for(const who of h.audience){check(at[who]===here);at[who]=to}
        if(!gate&&id===signalRoute){
          gate=true;
          const audience=living().filter(w=>at[w]===hear);
          deliveries.push({turn:h.turn,kind:'signal',audience,proof:tag([pin,h.id,hear,audience])});
        }
        continue;
      }
      if(verb==='take'||verb==='give'){
        check(owners[id]===(verb==='take'?here:k));
        owners[id]=verb==='take'?k:other;
        same(h.audience,!lost&&at[other]===here?[k,other]:[k]);
        deliveries.push({turn:h.turn,kind:'transfer',audience:h.audience,proof:tag([pin,h.id,id,owners[id]])});
        continue;
      }
      if(verb==='talk'){
        const response=definition.actors.responses.find(p=>p.id===id),e=events.get(response.event);
        check(e.person===id&&response.known.includes(e.fact)&&e.fact!==definition.actors.origin);
        same(h.audience,[k]);learn(k,e.fact,h);continue;
      }
      const e=events.get(id);
      check(e.at===here&&e.on===verb&&(e.needs||[]).every(f=>known[k].includes(f)));
      if(verb==='finish'){
        check(local.some(l=>l.id===id&&l.place===here)&&h.turn===s.revision&&s.ending===id);
        same(h.audience,living());
        finish={turn:h.turn,kind:'local',audience:h.audience,owner:k,
          present:living().filter(w=>at[w]===here),proof:tag([pin,h.id,k,id,e.needs])};
        deliveries.push(finish);
        continue;
      }
      same(h.audience,[k]);
      if(verb==='check'){
        const r=s.rolls[roll++];
        check(r.event===id&&r.actor===k&&r.id===h.id);
        if(!r.success)continue;
      }else check(['inspect','reveal'].includes(verb));
      learn(k,e.fact,h);
    }
    same(known,s.known);same(at,s.at);same(owners,s.owners);
    check(lost===!!s.lostAlly&&grouped===s.grouped&&roll===s.rolls.length);
    check(!!s.ending===!!finish&&!!s.pending===!!pending);
    if(pending)same(s.pending.action,pending);
    const view=dm.view(saved);
    const defeat=saved.battle?.board.outcome==='defeat';
    const status=finish?'local':defeat?'defeat':view.paused?'pause':pending?.verb==='finish'?'proposed':
      saved.battle?.board.outcome==='withdrawal'?'withdrawal':'open';
    if(finish||defeat||view.paused)check(view.actions.length===0);
    if(finish)check(!view.pending&&view.outcome===events.get(s.ending).text);
    if(pending?.verb==='finish'&&!view.paused)same(view.actions.map(x=>x.verb),['confirm','cancel']);
    return {s,commands:saved.battle?.commands??[],status,deliveries};
  }
  function compare(before,after,heads){
    fields(heads,['before','after']);
    const left=read(before,heads.before),right=read(after,heads.after);
    for(const key of ['play','seed','partyBuild'])same(left.s[key]??null,right.s[key]??null);
    const prefix=(x,y)=>same(x,y.slice(0,x.length));
    prefix(left.s.history,right.s.history);prefix(left.commands,right.commands);
    prefix(left.deliveries,right.deliveries);
    // A side command can complete without advancing story history. Verify
    // it has not been inserted into an already closed turn of the prefix.
    for(const c of right.commands.slice(left.commands.length))check(c.turn>=left.s.revision);
    const delta=right.deliveries.slice(left.deliveries.length);
    return A.freeze({proof:tag([pin,version,heads,delta]),status:right.status,delta,
                     clock:null,report:null,faction:null,continuation:null,permissions:[]});
  }
  return Object.freeze({compare,accept:(a,b,h,x)=>same(compare(a,b,h),x)});
}
module.exports={bind};
