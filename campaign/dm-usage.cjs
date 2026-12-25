// Local Linux desktop only. No credentials, prompts, responses or live game state.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {O_DIRECTORY,O_NOFOLLOW,O_RDONLY,O_NONBLOCK,O_CREAT,O_WRONLY}=fs.constants;
const digest=value=>createHash('sha256').update(value).digest('hex');
const hex=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
const count=(n,max=1_000_000_000)=>Number.isSafeInteger(n)&&n>=0&&!Object.is(n,-0)&&n<=max;
const statuses=['ok','failed','cancelled','unknown'];
class Refusal extends Error {
  constructor(code){super('Usage guard declined the request.');this.code=code;}
}
function check(valid,code='unavailable'){if(!valid)throw new Refusal(code);}
function guard(fn){
  try{return fn();}
  catch(e){if(e instanceof Refusal)throw e;throw new Refusal('unavailable');}
}
function fields(value,required,optional=[]){
  check(value&&[Object.prototype,null].includes(Object.getPrototypeOf(value)));
  for(const k of Reflect.ownKeys(value)){
    const d=Object.getOwnPropertyDescriptor(value,k);
    check((required.includes(k)||optional.includes(k))&&d.enumerable&&Object.hasOwn(d,'value'));
  }
  check(required.every(k=>Object.hasOwn(value,k)));
}
function owner(fd,directory=false){
  const s=fs.fstatSync(fd);
  check(s.uid===process.getuid()&&(s.mode&0o7777)===(directory?0o700:0o600));
  check(directory?s.isDirectory():s.isFile()&&s.nlink===1&&s.size<=4*1024*1024);
}
function openDirectory(root){
  const fd=fs.openSync(root,O_DIRECTORY|O_NOFOLLOW|O_RDONLY);
  try{owner(fd,true);return fd;}
  catch(e){fs.closeSync(fd);throw e;}
}
// flock locks the inherited open file description. The parent keeps it until
// finish or process exit. There is no time-based lock expiry or PID guessing.
function lock(fd){
  const r=spawnSync('/usr/bin/flock',['-n','-E','75','3'],{
    env:{},stdio:['ignore','ignore','ignore',fd],timeout:2000
  });
  check(r.status===0||r.status===75);
  return r.status===0;
}
const file=(fd,name)=>`/proc/self/fd/${fd}/${name}`;
function encode(value){
  const text=JSON.stringify(value);
  return digest(text)+'\n'+text+'\n';
}
function read(fd,name){
  const input=fs.openSync(file(fd,name),O_RDONLY|O_NOFOLLOW|O_NONBLOCK);
  try{
    owner(input);
    const text=fs.readFileSync(input,'utf8');
    const value=JSON.parse(text.slice(65));
    check(text===encode(value));
    return value;
  }finally{fs.closeSync(input);}
}
function write(fd,name,value){
  // We hold the exclusive directory lock. A crash during an atomic update
  // may leave incomplete scratch bytes. Only the renamed ledger is authoritative.
  const temp=file(fd,'.writing');
  const out=fs.openSync(temp,O_CREAT|O_WRONLY|O_NONBLOCK|O_NOFOLLOW,0o600);
  try{
    owner(out);
    fs.ftruncateSync(out,0);
    fs.writeFileSync(out,encode(value));
    fs.fsyncSync(out);
  }finally{fs.closeSync(out);}
  fs.renameSync(temp,file(fd,name));
  fs.fsyncSync(fd);
}
function validateLimits(limits){
  fields(limits,['maxRequests','maxInput','maxOutput','maxTotalRequests']);
  for(const [k,v] of Object.entries(limits))check(count(v,k.endsWith('Requests')?10_000:undefined)&&v>0);
}
function load(fd,config){
  const names=fs.readdirSync(file(fd,'.'));
  if(!names.length||names.length===1&&names[0]==='.writing')return {limits:config,rows:[]};
  check(names.every(n=>['limits','usage','.writing'].includes(n)));
  const limits=read(fd,'limits'),rows=read(fd,'usage');
  validateLimits(limits);
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=limits.maxTotalRequests);
  const seen=new Set();
  for(const row of rows){
    fields(row,['session','operation','input','output','status','inputTokens','outputTokens']);
    check(hex(row.session)&&hex(row.operation)&&!seen.has(row.operation));
    seen.add(row.operation);
    check(count(row.input)&&row.input>0&&count(row.output)&&row.output>0);
    check(count(row.inputTokens)&&count(row.outputTokens));
    check(statuses.includes(row.status)||row.status==='pending'&&row===rows.at(-1)&&
      row.inputTokens===0&&row.outputTokens===0);
  }
  return {limits,rows};
}
function totals(rows,session){
  const t={requests:0,input:0,output:0,inputTokens:0,outputTokens:0,pending:false,totalRequests:rows.length};
  for(const row of rows)if(row.session===session){
    t.requests++;
    for(const kind of ['input','output']){
      const actual=row[kind+'Tokens'];
      t[kind]+=Math.max(row[kind],actual);
      t[kind+'Tokens']+=actual;
    }
    if(row.status==='pending')t.pending=true;
  }
  return Object.freeze(t);
}
function create(options){
  fields(options,['directory'],['maxRequests','maxInput','maxOutput','maxTotalRequests']);
  const {directory,maxRequests=3,maxInput=48000,maxOutput=6000,maxTotalRequests=12}=options;
  const config={maxRequests,maxInput,maxOutput,maxTotalRequests};
  validateLimits(config);
  check(typeof directory==='string'&&directory.length>0);
  const root=path.resolve(directory);
  try{fs.mkdirSync(root,{mode:0o700});}
  catch(e){if(e.code!=='EEXIST')throw e;}
  fs.closeSync(openDirectory(root));
  let active=null;
  // Quotes never mutate the ledger. Recompute the same limits while holding
  // the reservation lock so two foreground processes cannot spend a stale quote.
  function reserve(request,review=false,expected=null){
    fields(request,['session','operation','input','output']);
    const {input,output}=request;
    check(hex(request.session)&&hex(request.operation)&&count(input)&&input>0&&count(output)&&output>0);
    const session=digest('session:'+request.session),operation=digest('operation:'+request.operation);
    const fd=openDirectory(root);
    try{
      const locked=lock(fd);
      const {limits,rows}=load(fd,config);
      check(!rows.some(r=>r.operation===operation),'duplicate');
      check(locked&&!active,'busy');
      const used=totals(rows,session);
      // Reopening with higher settings never widens this directory's limits.
      const cap=k=>Math.min(limits[k],config[k]);
      const left=cap('maxTotalRequests')-rows.length;
      const play=Math.min(cap('maxRequests')-used.requests,
        Math.floor((cap('maxInput')-used.input)/input),
        Math.floor((cap('maxOutput')-used.output)/output));
      check(left>0&&play>0,'budget');
      // A previous response beyond the reserved envelope suspends new
      // dispatches. Keep the original 0.19 row format and duplicate keys.
      check(!rows.some(r=>r.inputTokens>r.input||r.outputTokens>r.output),'budget');
      const allowance=Object.freeze({play:Math.min(play,left),total:left,input,output});
      if(review){fs.closeSync(fd);return allowance;}
      if(expected){
        fields(expected,['play','total','input','output']);
        check(Object.keys(allowance).every(k=>expected[k]===allowance[k]),'changed');
      }
      if(!rows.length){
        const parent=fs.openSync(path.dirname(root),O_DIRECTORY|O_RDONLY);
        try{fs.fsyncSync(parent);}finally{fs.closeSync(parent);}
        write(fd,'limits',limits);
      }
      // Only the kernel's next exclusive holder can observe an abandoned call.
      // Preserve its allocation and operation forever, even after cancellation.
      if(rows.at(-1)?.status==='pending')rows.at(-1).status='unknown';
      rows.push({session,operation,input,output,status:'pending',inputTokens:0,outputTokens:0});
      write(fd,'usage',rows);
      const ticket=Object.freeze({});
      active={ticket,fd,operation};
      return ticket;
    }catch(e){fs.closeSync(fd);throw e;}
  }
  function finish(ticket,result){
    check(active&&ticket===active.ticket);
    const {fd,operation}=active;
    try{
      fields(result,['status'],['inputTokens','outputTokens']);
      const {status,inputTokens=0,outputTokens=0}=result;
      check(statuses.includes(status)&&count(inputTokens)&&count(outputTokens));
      owner(fd,true);
      const {rows}=load(fd,config),row=rows.at(-1);
      check(row?.operation===operation&&row.status==='pending');
      Object.assign(row,{status,inputTokens,outputTokens});
      write(fd,'usage',rows);
    }finally{active=null;fs.closeSync(fd);}
  }
  function summary(session){
    check(hex(session));
    const fd=openDirectory(root);
    try{return totals(load(fd,config).rows,digest('session:'+session));}
    finally{fs.closeSync(fd);}
  }
  function audit(){
    const fd=openDirectory(root);
    try{
      const {rows}=load(fd,config);
      const report={version:1,attempts:rows.length,reservedInput:0,reservedOutput:0,
        knownInput:0,knownOutput:0,unmeasured:0,overruns:0,
        outcomes:{pending:0,ok:0,failed:0,cancelled:0,unknown:0}};
      for(const r of rows){
        report.outcomes[r.status]++;
        report.reservedInput+=Math.max(r.input,r.inputTokens);
        report.reservedOutput+=Math.max(r.output,r.outputTokens);
        report.knownInput+=r.inputTokens;report.knownOutput+=r.outputTokens;
        if(!r.inputTokens&&!r.outputTokens)report.unmeasured++;
        if(r.inputTokens>r.input||r.outputTokens>r.output)report.overruns++;
      }
      return report;
    }finally{fs.closeSync(fd);}
  }
  return Object.freeze({
    quote:request=>guard(()=>reserve(request,true)),
    audit:()=>guard(audit),
    reserve:(request,expected)=>guard(()=>reserve(request,false,expected)),
    finish:(ticket,result)=>guard(()=>finish(ticket,result)),
    summary:session=>guard(()=>summary(session))
  });
}
module.exports={usage:options=>guard(()=>create(options))};
