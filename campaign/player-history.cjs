// Personal, offline advancement worksheet. Only ordered decisions persist.
// No party save, campaign permission or grant of a playable level is issued.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {Area:A,Characters:C}=require('./game-runtime.cjs');
const {check,fields,integer,key,plain,digest,list}=require('./rules-expansion/record.cjs');
const {review}=require('./player-review.cjs');
const {calculate}=require('./player-advancement.cjs');
const P=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../game/player-content.js'),'utf8')+
  '\n;PlayerContent',{Area:A,Characters:C});
const limit=128*1024;
function read(file,max=limit){
  const stat=fs.lstatSync(file);
  check(stat.isFile()&&stat.size<=max);
  return new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file));
}
const same=(x,y)=>A.canonical(x)===A.canonical(y);
function open(raw,index,study){
  return history(raw,index,study,null);
}
// Separate wire format. Enabling a reviewed worksheet branch confers no
// authority to change a pack, game profile, or the one-club worksheet.
function openClubs(raw,index,study,pages){
  const run=require('./club-lab31.cjs').prepare({text:raw,index,pages});
  return history(raw,index,study,run);
}
function history(raw,index,study,run){
  check(key(study));
  const format=run?'andnd.club-study.1':'andnd.study.1';
  // Validates both the reviewed pack bytes and the independently pinned
  // source index, including the source link, grants and every parent edge.
  review(A,P,C,raw,index);
  const pack=P.read(raw),trace=A.parse(index,512*1024,16);
  const enabled=trace.clubs.find(c=>c.enabled);
  check(pack.id==='pugilist'&&pack.revision===35&&pack.options[1].id==='sweet-science'&&
    enabled.firstLevel===3&&enabled.requires==='core-3-48');
  const scope=digest(A.canonical([format,study,digest(raw),digest(A.canonical(trace))]));
  function pathFor(selected){
    const eligible=new Map();
    // Follow only core dependencies and the single branch chosen at its gate.
    for(const row of trace.rows){
      if(row.requires==='base'||row.requires===selected.id||eligible.has(row.requires))
        eligible.set(row.id,row);
    }
    const rows=trace.progression.map(row=>row.grants.filter(id=>eligible.has(id)));
    check(new Set(rows.flat()).size===eligible.size&&(!selected.enabled||eligible.size===36));
    return {selected,rows,eligible};
  }
  const original=pathFor(enabled);
  const paths=run&&trace.clubs.map((club,i)=>{
    check(club.id==='club-'+(i+1)&&club.enabled===(i===6)&&club.firstLevel===enabled.firstLevel&&
      club.requires===enabled.requires);
    return pathFor(club);
  });
  const base=C.options(pack.id).scores[0];
  for(const k of C.study.improvements[0])base[k]--;
  const owned=new WeakSet();
  const textFor=commands=>A.canonical({format,scope,commands});
  function seal(commands,steps,actions=[]){
    const wire=textFor(commands);
    check(A.size(wire)<=limit);
    const head=digest(wire);
    const s=A.freeze({revision:commands.length,head,commands,steps,...(run?{playable:false,actions}:{})});
    owned.add(s);
    return s;
  }
  const start=()=>seal([],[]);
  const buildFor=levels=>({level:levels.length,scores:levels[0].scores,hpRolls:levels.slice(1).map(k=>k.hpRoll),
    improvements:levels.filter(x=>x.gains).map(({level,gains})=>({level,gains}))});
  function instruction(first,pick){
    if(pick.club===4)return {kind:'magic',language:pick.language};
    if(pick.club>5)return null;
    const existing=[...C.backgrounds[first.background],...first.skills].map(s=>s.toLowerCase().replaceAll(' ','-'));
    return {kind:'training',existing,select:pick.training};
  }
  function action(s,c){
    fields(c,['request','prior','level','event']);
    const n=s.steps.length;
    check(n>=enabled.firstLevel&&n===c.level&&s.actions.length<127);
    // Actions form one fixed-level suffix. Reconstruct every prior charge,
    // effect and expiry. A level change must fork from the pre-action head.
    const commands=s.commands.concat(c),levels=commands.slice(0,n);
    const pick=levels[enabled.firstLevel-1],build=buildFor(levels);
    const events=commands.slice(n).map(x=>x.event);
    check(!['magic','training'].includes(c.event.kind));
    let actions;
    if(paths[pick.club-1].selected.enabled){
      const event={kind:'sequence',events};
      actions=calculate(A,P,pack,{build,cases:[{level:n,event}]}).results[0].history;
    }else{
      const lesson=instruction(levels[0],pick);
      if(lesson)events.unshift(lesson);
      actions=run({branch:pick.club,build,events}).history.slice(lesson?1:0);
    }
    check(actions.length===s.actions.length+1&&same(actions.slice(0,-1),s.actions));
    return seal(commands,s.steps,actions);
  }
  function send(s,input){
    check(owned.has(s));plain(input);
    const c=structuredClone(input);
    check(key(c.request));
    const prior=s.commands.find(old=>old.request===c.request);
    if(prior){check(same(prior,c));return s}
    const n=c.level;
    check(c.prior===s.head&&integer(n,1,20));
    if(run&&Object.hasOwn(c,'event'))return action(s,c);
    check(s.revision===s.steps.length&&n===s.revision+1);
    const choosing=n===enabled.firstLevel;
    const branch=run&&n>=enabled.firstLevel?(choosing?c.club:s.commands[enabled.firstLevel-1].club):null;
    if(run&&n>=enabled.firstLevel)check(integer(branch,1,paths.length));
    const {selected,rows,eligible}=branch===null?original:paths[branch-1];
    const grants=rows[n-1],mustChoose=grants.includes('core-3-55');
    const options=choosing&&run&&branch<=5?[branch===4?'language':'training']:[];
    const required=n===1?['background','skills','kit','scores']:
      ['hpRoll',...(choosing?['club',...options]:[]),...(mustChoose?['gains']:[])];
    fields(c,['request','prior','level',...required]);
    if(n===1){
      check(same(c.scores,base));
      const options=C.options(pack.id,c.background,pack);
      list(c.skills,2,2);
      check(c.skills[0]!==c.skills[1]&&c.skills.every(k=>options.skills.includes(k)));
      C.study.resolveKit(c.kit);
    }
    if(choosing&&!run)check(c.club===pack.options[1].id);
    if(mustChoose)list(c.gains,2,2);
    const commands=s.commands.concat(c);
    const held=new Set(['base',...s.steps.flatMap(t=>t.grants)]);
    if(n>selected.firstLevel){
      check(held.has(selected.requires)&&commands[selected.firstLevel-1].club===(run?branch:pack.options[1].id));
      held.add(selected.id);
    }
    for(const id of grants){
      const row=eligible.get(id);
      check(held.has(row.requires)&&
        (row.firstLevel===n&&!held.has(id)||held.has(id)&&row.alsoAt?.includes(n)));
      held.add(id);
      if(id===selected.requires&&n===selected.firstLevel)held.add(selected.id);
    }
    const build=buildFor(commands);
    // Recalculate the complete prefix. This applies the score cap, d8
    // limits, retroactive Constitution changes and level 20 increase once.
    const result=calculate(A,P,pack,{build,cases:[]});
    // The original calculator models branch seven. Its extra actions and
    // discounts must never leak onto another branch, even in a preview.
    if(!selected.enabled)for(const step of result.steps){
      Object.assign(step,{counterCost:null,followCost:null,counterRefund:0,knockout:false});
    }
    check(same(result.steps.slice(0,-1),s.steps.map(t=>t.profile)));
    const profile=result.steps.at(-1),row=trace.progression[n-1];
    check(profile.level===n&&profile.proficiency===row.proficiency&&profile.die===row.die&&
      profile.maxMoxie===row.points&&profile.club===held.has(selected.id));
    const next={level:n,gate:run?'table only':row.gate,grants:grants.slice(),profile};
    if(choosing&&run){
      const lesson=instruction(commands[0],c);
      if(lesson)next.training=run({branch,build,events:[lesson]}).history[0].state.training;
    }
    return seal(commands,s.steps.concat(next));
  }
  function checkpoint(s){
    check(owned.has(s)&&s.revision);
    const text=textFor(s.commands);check(A.size(text)<=limit);
    return {text,head:s.head};
  }
  function restore(text,head){
    check(typeof text==='string'&&A.size(text)<=limit&&digest(text)===head);
    const data=A.parse(text,limit,12);
    fields(data,['format','scope','commands']);
    check(data.format===format&&data.scope===scope&&textFor(data.commands)===text);
    list(data.commands,1,run?147:20);
    let s=start();
    for(const c of data.commands){
      const n=send(s,c);
      check(n!==s);s=n;
    }
    check(s.head===head);
    return s;
  }
  function load(file,head){return restore(read(file),head)}
  function save(s,file){
    const {text,head}=checkpoint(s);
    const fd=fs.openSync(file,'wx',0o600);
    try{fs.writeFileSync(fd,text);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
    check(load(file,head).head===head);
    return head;
  }
  return Object.freeze({start,send,checkpoint,restore,save,load});
}
module.exports={open,openClubs};

if(require.main===module){
  try{
    const [verb,source,index,key,...args]=process.argv.slice(2);
    const clubs=args[0]==='--clubs';
    if(clubs)args.shift();
    const pages=clubs?args.shift():null;
    check(verb==='extend'?args.length===4:['start','verify'].includes(verb)&&args.length===2);
    const raw=read(source,65536),trace=read(index,512*1024);
    const api=clubs?openClubs(raw,trace,key,Array.from({length:11},(_,i)=>
      read(path.join(pages,'p'+String(i+1).padStart(2,'0')+'.txt')))):open(raw,trace,key);
    let state=verb==='start'?api.start():api.load(args[0],args[1]);
    if(verb!=='verify'){
      const decisions=A.parse(read(args.at(-2)),limit,12);
      list(decisions,1,clubs?147:20);
      for(const decision of decisions){
        check(!Object.hasOwn(decision,'prior'));
        state=api.send(state,{...decision,prior:state.head});
      }
      api.save(state,args.at(-1));
    }
    // This receipt is needed to reopen the file. Flush it for piped callers.
    const count=clubs?' and '+state.actions.length+' actions':'';
    fs.writeSync(1,'Verified '+state.steps.length+' ordered levels'+count+'. Detached history SHA-256 '+state.head+'\n');
  }catch{
    console.error('History refused. Check the reviewed edition, sequence, previous digest and unused output path.');
    process.exitCode=1;
  }
}
