// A local, deterministic story writer. Author data and play state stay with
// the host. Only view() and packet() are intended for a player-facing consumer.
const DMWorld=(()=>{
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const A=node?require('./area.js'):Area;
  const rules=node?require('./dm-rules.js'):DMRules;
  const {canonical,hash,copy,freeze,plain}=A;
  const digest=x=>hash(canonical(x));
  function check(ok){if(!ok)throw Error('World decision unavailable.');}
  function fields(x,required,optional=''){
    check(x&&typeof x==='object'&&!Array.isArray(x));
    const names=required.split(' '),allowed=names.concat(optional.split(' '));
    for(const k of Reflect.ownKeys(x)){
      const d=Object.getOwnPropertyDescriptor(x,k);
      check(d.enumerable&&Object.hasOwn(d,'value')&&allowed.includes(k));
    }
    check(names.every(k=>Object.hasOwn(x,k)));
  }
  const number=(x,a=0,b=100000)=>Number.isSafeInteger(x)&&!Object.is(x,-0)&&x>=a&&x<=b;
  const key=x=>typeof x==='string'&&/^[a-z][a-z0-9._-]{0,62}$/.test(x)&&
    !['prototype','constructor'].includes(x)&&!Object.hasOwn(Object.prototype,x);
  const phrase=(x,n=120)=>plain(x,n)&&!/[<>\r\n]/u.test(x);
  const list=(a,min=0,max=256)=>{check(Array.isArray(a)&&a.length>=min&&a.length<=max);return a;};
  const unique=a=>new Set(a).size===a.length;
  const map=(a,fn)=>Object.fromEntries(a.map(x=>[x.id,fn(x)]));
  const table=(a,min=0)=>{
    const rows=list(a,min);
    check(rows.every(x=>key(x.id))&&unique(rows.map(x=>x.id)));
    return map(rows,x=>x);
  };
  const transitions={unknown:['offered','active'],offered:['declined','active','failed'],active:['completed','failed'],
    completed:[],declined:[],failed:[]};

  function compile(input,{mod=rules.mod}={}){
    const d=freeze(A.parse(canonical(input),524288,16)),basis=digest(d);
    fields(d,'version id revision entry social actors roles people claims regions links items flags quests factions events outcomes actions');
    check(d.version===1&&key(d.id)&&number(d.revision,1)&&typeof d.social==='boolean');
    const regions=table(d.regions,1),actors=table(d.actors,1),roles=table(d.roles,1),people=table(d.people),
      claims=table(d.claims),items=table(d.items),quests=table(d.quests),factions=table(d.factions),
      events=table(d.events),links=table(d.links),outcomes=table(d.outcomes);
    const actions=table([...d.actions,...d.links],1);
    const ids=a=>Object.keys(a),has=(a,k)=>key(k)&&Object.hasOwn(a,k);
    const contains=(a,x)=>list(x).every(id=>has(a,id))&&unique(x);
    check(has(regions,d.entry)&&list(d.flags).every(key)&&unique(d.flags));
    check(unique([...ids(people),...ids(actors),...ids(regions),'spent','party','self','all']));
    const flags=Object.fromEntries(d.flags.map(id=>[id,false]));
    const ability={};
    for(const r of d.regions){
      fields(r,'id name revision approved entry');
      check(phrase(r.name)&&number(r.revision,1)&&r.approved===true&&key(r.entry));
    }
    for(const a of d.actors){
      fields(a,'id name charisma','sheet');
      check(phrase(a.name)&&number(a.charisma,1,30));
      if(a.sheet)check(a.sheet.id===a.id&&a.sheet.scores.cha===a.charisma);
      ability[a.id]=d.social?mod(a.charisma):0;
      check(number(ability[a.id],-10,10));
    }
    for(const r of d.roles){
      fields(r,'id motive bias traits');
      check(phrase(r.motive)&&number(r.bias,-5,5)&&list(r.traits,1,24).every(t=>phrase(t,64))&&unique(r.traits));
    }
    for(const c of d.claims){
      fields(c,'id topic text release','corrects');
      check(key(c.topic)&&phrase(c.text,200)&&['public','private','restricted'].includes(c.release));
      if(c.corrects!==undefined)check(has(claims,c.corrects)&&c.corrects!==c.id&&claims[c.corrects].topic===c.topic);
    }
    for(const p of d.people){
      fields(p,'id name at role knows','bias reserved trait travels');
      check(phrase(p.name)&&has(roles,p.role)&&has(regions,p.at)&&contains(claims,p.knows));
      if('bias'in p)check(number(p.bias,-5,5));
      if('trait'in p)check(roles[p.role].traits.includes(p.trait));
      for(const k of ['travels','reserved'])if(k in p)check(typeof p[k]==='boolean');
    }
    for(const f of d.factions){
      fields(f,'id motive members supply');
      check(phrase(f.motive)&&contains(people,f.members)&&f.members.length&&number(f.supply));
    }
    for(const i of d.items){
      fields(i,'id name at');
      check(phrase(i.name)&&has(regions,i.at));
    }
    for(const q of d.quests){
      fields(q,'id title goal giver revision');
      check(phrase(q.title)&&phrase(q.goal,200)&&number(q.revision,1)&&(q.giver===null||has(people,q.giver)));
    }
    const npcsAndActors={...people,...actors};
    function validCondition(c){
      const [kind,k,x]=list(c,2,3),pair=c.length===2;
      switch(kind){
        case 'flag':return !pair&&has(flags,k)&&typeof x==='boolean';
        case 'quest':return !pair&&has(quests,k)&&has(transitions,x);
        case 'has':return pair&&has(items,k);
        case 'item':return !pair&&has(items,k)&&(has(regions,x)||x==='spent'||has(actors,x));
        case 'actor':return pair&&has(actors,k);
        case 'at':return pair&&has(regions,k);
        case 'knows':return !pair&&has(npcsAndActors,k)&&has(claims,x);
        case 'before':case 'from':return pair&&number(k);
        case 'member':return pair&&has(actors,k);
        case 'promised':return !pair&&has(people,k)&&has(claims,x);
        default:return false;
      }
    }
    const validEffects=(effects,event=false)=>{
      for(const e of list(effects,0,24)){
        const [kind,k,x,y]=list(e,2,4),len=e.length;
        switch(kind){
          case 'flag':check(len===3&&has(flags,k)&&typeof x==='boolean');break;
          case 'quest':check(len===3&&has(quests,k)&&has(transitions,x)&&x!=='unknown');break;
          case 'take':case 'spend':check(!event&&len===2&&has(items,k));break;
          case 'money':check(!event&&len===2&&number(k,-1000,1000));break;
          case 'see':check(len===3&&has(claims,k)&&(has(npcsAndActors,x)||['party','self'].includes(x)));break;
          case 'tell':case 'promise':check(!event&&len===3&&has(people,k)&&has(claims,x)&&claims[x].release!=='restricted');break;
          case 'settle':check(!event&&len===4&&has(people,k)&&has(claims,x)&&['kept','broken'].includes(y));break;
          case 'report':check(len===4&&has(claims,k)&&claims[k].release==='public'&&has(npcsAndActors,x)&&has(npcsAndActors,y)&&x!==y);break;
          case 'schedule':check(!event&&len===2&&has(events,k));break;
          case 'pause':check(event&&len===2&&key(k));break;
          case 'switch':check(!event&&len===2&&has(actors,k));break;
          case 'member':check(!event&&len===3&&has(actors,k)&&typeof x==='boolean');break;
          default:check(false);
        }
      }
    };
    const ranks=new Set(),prompts=new Set(),answers=new Set();
    for(const ev of d.events){
      fields(ev,'id delay rank count every when effects','faction agent cost cancelOn');
      check(number(ev.delay,1)&&number(ev.rank)&&!ranks.has(ev.rank));
      ranks.add(ev.rank);
      check(number(ev.count,1,256)&&number(ev.every,0)&&((ev.count>1)===(ev.every>0)));
      check(list(ev.when).every(validCondition)&&ev.delay+ev.every*(ev.count-1)<=100000);
      if('cancelOn'in ev)check(has(flags,ev.cancelOn));
      if('faction'in ev){
        check(has(factions,ev.faction)&&factions[ev.faction].members.includes(ev.agent)&&number(ev.cost));
      }else check(!('agent'in ev||'cost'in ev));
      validEffects(ev.effects,true);
      for(const [kind,k,source] of ev.effects){
        if(kind==='pause')prompts.add(k);
        if(kind==='report')check(source===ev.agent);
      }
    }
    ranks.clear();
    for(const o of d.outcomes){
      fields(o,'id type rank review when text audience','recover');
      check(key(o.review)&&['terminal','setback'].includes(o.type)&&phrase(o.text,240)&&number(o.rank));
      check(!ranks.has(o.rank)&&list(o.when,1).every(validCondition)&&['self','party'].includes(o.audience));
      ranks.add(o.rank);
      if(o.type==='setback'){check(has(actions,o.recover));prompts.add(o.id);}
      else check(!('recover'in o));
    }
    for(const a of Object.values(actions)){
      check(!['confirm','cancel','speak'].includes(a.id));
      if(has(links,a.id)){
        fields(a,'id from to label cost when pair exit entry');
        check(has(regions,a.from)&&has(regions,a.to)&&a.from!==a.to&&key(a.exit)&&a.entry===regions[a.to].entry);
        if(a.pair!==null){
          const back=links[a.pair];
          check(has(links,a.pair)&&back.pair===a.id&&back.from===a.to&&back.to===a.from&&
            back.exit===a.entry&&a.exit===back.entry);
        }
      }else{
        fields(a,'id label cost when effects','at person confirm answer check');
        if('at'in a)check(has(regions,a.at));
        if('person'in a)check(has(people,a.person));
        if('confirm'in a)check(typeof a.confirm==='boolean');
        if('answer'in a){check(prompts.has(a.answer));answers.add(a.answer);}
        validEffects(a.effects);
        if(a.check){
          fields(a.check,'request failure');
          check(a.confirm);
          for(const actor of d.actors){
            const plan=rules.preview(actor.sheet,a.check.request);
            check(plan.dice===1&&!plan.costs.length);
          }
          validEffects(a.check.failure);
        }
        for(const [kind,k,v] of a.effects){
          if(['tell','promise','settle'].includes(kind))check(k===a.person);
          if(kind==='promise')check(a.confirm===true);
          if(kind==='quest'&&v==='offered')check(quests[k].giver===a.person);
        }
      }
      check(phrase(a.label)&&number(a.cost,0,1000)&&list(a.when).every(validCondition));
    }
    for(const id of prompts)check(answers.has(id));
    for(const o of d.outcomes)if(o.type==='setback')check(actions[o.recover].answer===o.id);
    // A declared dependency with no producer is a broken import. A closure
    // over outputs also rejects positive cycles with no entry action.
    const reach=new Set([d.entry]),made=new Set(),started=new Set(),produced=new Set();
    let old;
    do{
      old=reach.size+made.size+started.size+produced.size;
      for(const a of [...Object.values(actions),...d.events]){
        if(a.at&&!reach.has(a.at)||a.from&&!reach.has(a.from)||has(events,a.id)&&!started.has(a.id))continue;
        if(a.when.some(([type,k,val])=>type==='flag'&&val&&!made.has(k)||
          type==='quest'&&val!=='unknown'&&!produced.has(k+':'+val)))continue;
        if(a.to)reach.add(a.to);
        for(const [kind,k,val] of [...a.effects||[],...a.check?.failure||[]]){
          if(kind==='flag'&&val)made.add(k);
          if(kind==='schedule')started.add(k);
          if(kind==='quest')produced.add(k+':'+val);
        }
      }
    }while(old!==reach.size+made.size+started.size+produced.size);
    check(d.regions.every(x=>reach.has(x.id))&&d.flags.every(k=>made.has(k))&&d.events.every(e=>started.has(e.id)));
    check(d.quests.every(q=>produced.has(q.id+':active')));

    const trusted=new WeakSet();
    function seal(s){
      freeze(s);
      trusted.add(s);
      return s;
    }
    const valid=s=>check(trusted.has(s));
    const includes=(s,id)=>has(actors,id)?s.members.includes(id):people[id]?.travels||people[id]?.at===s.place;
    const recall=(s,id,claim)=>s.confidences[id]?.[s.actor]?.[claim]??s.knowledge[id][claim];
    const openPromise=(s,person,id)=>s.promises.find(p=>p.person===person&&p.owner===s.actor&&p.id===id&&p.status==='open');
    const conditions=(s,when)=>when.every(([kind,k,x])=>{
      switch(kind){
        case 'flag':return s.flags[k]===x;
        case 'quest':return s.quests[k].state===x;
        case 'has':return s.items[k]===s.actor;
        case 'item':return s.items[k]===x;
        case 'actor':return s.actor===k;
        case 'at':return s.place===k;
        case 'before':return s.time<k;
        case 'from':return s.time>=k;
        case 'knows':return !!recall(s,k,x);
        case 'member':return s.members.includes(k);
        case 'promised':return !!openPromise(s,k,x);
      }
    });
    function possible(s,effects,event=false){
      return effects.every(([k,id,x,y])=>{
        switch(k){
          case 'take':return s.items[id]===s.place;
          case 'spend':return s.items[id]===s.actor;
          case 'quest':return transitions[s.quests[id].state].includes(x)&&
            (!['declined','completed'].includes(x)||s.quests[id].owner===s.actor);
          case 'money':return s.money+id>=0;
          case 'schedule':return !s.scheduled.includes(id);
          case 'promise':return !s.promises.some(p=>p.id===x&&p.owner===s.actor&&p.person===id);
          case 'settle':return !!openPromise(s,id,x);
          case 'report':return recall(s,x,id)?.via==='direct'&&!recall(s,y,id)&&
            (event||x===s.actor&&includes(s,y));
          case 'switch':return s.members.includes(id)&&id!==s.actor;
          case 'member':return id!==s.actor&&x!==s.members.includes(id);
          default:return true;
        }
      });
    }
    function packet(s,person,options={}){
      valid(s);
      check(has(people,person)&&includes(s,person)&&!s.ending);
      check(Object.keys(options).every(k=>['audience','topic','revision'].includes(k)));
      const {audience=[s.actor],topic=null,revision=s.revision}=options;
      check(revision===s.revision&&contains(actors,audience)&&audience.includes(s.actor)&&audience.every(a=>includes(s,a)));
      check(topic===null||key(topic));
      const p=people[person],role=roles[p.role],social=ability[s.actor]+s.trust[person][s.actor]+(p.bias??role.bias);
      const tone=p.reserved?'reserved':social<0?'wary':social>=2?'warm':'neutral';
      const alone=audience.length===1;
      const visible=Object.entries({...s.knowledge[person],...s.confidences[person][s.actor]}).flatMap(([id,m])=>{
        const c=claims[id];
        if(topic!==null&&topic!==c.topic)return [];
        if(c.release!=='public'&&!(c.release==='private'&&alone&&m.owner===s.actor))return [];
        return [{text:c.text,source:m.via,revision:m.revision,topic:c.topic}];
      });
      // Quoted player speech is a local claim, never evidence for an action.
      if(alone&&(topic===null||topic==='speech')){
        const recent=s.recent[person]?.[s.actor]??[];
        for(const n of recent){
          const m=s.speech[n];
          visible.push({text:m.text,source:'speech',revision:m.revision,topic:'speech'});
        }
      }
      const promises=alone?s.promises.filter(r=>r.person===person&&r.owner===s.actor)
        .sort((a,b)=>Number(b.status==='open')-Number(a.status==='open')||a.revision-b.revision)
        .slice(0,4).map(r=>({text:claims[r.id].text,status:r.status,revision:r.resolved??r.revision})):[];
      return freeze({play:s.play,revision:s.revision,speaker:person,name:p.name,actor:s.actor,audience:[...audience],
        tone,traits:s.traits[person]?[s.traits[person]]:[],claims:visible.sort((a,b)=>b.revision-a.revision).slice(0,6),promises});
    }
    function save(s){
      valid(s);
      const text=canonical({version:1,basis,play:s.play,seed:s.seed,history:s.history,head:s.head});
      return {text,head:hash(text)};
    }
    function restore(text,head){
      check(typeof text==='string'&&text.length<=8*1024*1024&&hash(text)===head);
      const v=A.parse(text,8*1024*1024,8);
      fields(v,'version basis play seed history head');
      check(v.version===1&&v.basis===basis&&canonical(v)===text);
      list(v.history,0,4096);
      throw Error('World history requires the original replay reader.');
    }
    return Object.freeze({basis,packet,save,restore});
  }
  // A local store provides read() and commit(expectedHead, nextCheckpoint).
  // The storage owner must compare-and-swap atomically, and supply an independent
  // trusted head when restoring untrusted bytes. Never trust fields from a view.
  function writer(game,store,play='trial',seed=1){
    function load(){
      const raw=store.read();
      const state=game.restore(raw.text,raw.head);
      check(state.play===play&&state.seed===seed);
      return {state,head:raw.head};
    }
    let current=load();
    return Object.freeze({
      get state(){return current.state;},
      reopen(){current=load();return current.state;},
    });
  }
  return Object.freeze({compile,writer});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=DMWorld;
