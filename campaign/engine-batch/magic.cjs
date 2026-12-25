'use strict';
// Offline command traces only. No pixel verdict, reader grants or playback.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const inventory=require('../magic-spells-build.cjs');

function renderer(){
  const context=vm.createContext({});
  for(const name of ['materials','area','burst','directed','draw']){
    const filename=path.resolve(__dirname,'../../game/magic-'+name+'.js');
    vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
  }
  return vm.runInContext('MagicDraw',context);
}

// Record the Canvas subset used by the three drawing passes. Stack state
// matters for opacity. The trace includes palette stops and transforms.
function probe(draw,recipe,reduced){
  const trace=[],stack=[];
  let paints=0,alpha=1;
  function record(op,...args){
    if(args.some(v=>v==null||typeof v==='number'&&!Number.isFinite(v)))throw Error('Invalid '+op);
    trace.push([op,...args]);
  }
  const ctx={
    get globalAlpha(){return alpha},
    set globalAlpha(v){record('alpha',v);alpha=v},
    save(){record('save');stack.push(alpha)},
    restore(){if(!stack.length)throw Error('Unexpected restore');record('restore');alpha=stack.pop()}
  };
  for(const op of 'arc beginPath bezierCurveTo clip closePath ellipse lineTo moveTo quadraticCurveTo rect rotate scale translate'.split(' '))
    ctx[op]=(...args)=>record(op,...args);
  for(const op of ['fill','stroke','fillRect'])
    ctx[op]=(...args)=>{record(op,...args);if(alpha>0)paints++};
  for(const op of ['createLinearGradient','createRadialGradient']){
    ctx[op]=(...args)=>{
      record(op,...args);
      const gradient=trace.length;
      return {gradient,addColorStop:(...stop)=>record('stop',gradient,...stop)};
    };
  }
  for(const prop of ['fillStyle','strokeStyle','lineWidth','lineJoin','lineCap'])
    Object.defineProperty(ctx,prop,{set:v=>record(prop,v)});
  const cue={...recipe,id:'0'.repeat(16),count:1,from:'actor',to:'target'};
  const stamp='0'.repeat(64),held=cue.phase==='hold';
  if(!draw.valid({v:1,stamp,active:held?[cue]:[],events:held?[]:[cue]},stamp))throw Error('Invalid cue');
  const frame={cue,from:{x:49,y:72},to:{x:244,y:72},w:320,h:130,t:.52,age:.46,
    seed:70401,scale:1,reduced,detail:reduced?0:2};
  if(!draw.draw(ctx,frame)||stack.length)throw Error('Renderer rejected cue or leaked state');
  return {reduced,paints,sha256:createHash('sha256').update(JSON.stringify(trace)).digest('hex')};
}

function batch({baseline,origins},draw){
  const groups=new Map();
  function add(id,group,detail,ref){
    if(!groups.has(id))groups.set(id,{id,group,state:'ready',issues:[],data:{...detail,refs:[]}});
    groups.get(id).data.refs.push(ref);
  }
  function link({kind,material},phase,ref){
    add(['recipe',kind,material,phase].join('/'),kind,{recipe:{kind,material,phase}},ref);
  }
  for(const r of baseline){
    for(const [variant,shape] of [[null,r.shape],...Object.entries(r.variants)]){
      const ref={channel:'catalog',id:r.id,variant,revision:r.revision};
      if(shape)link(shape,'cast',ref);
      else add('silent/catalog','catalog',{policy:'silent'},{...ref,gate:variant===null?r.defaultGate:'Silent variant'});
    }
  }
  for(const r of origins){
    const channel={playable:'live',fixture:'demo',held:'held'}[r.status];
    const ref={channel,...r};
    if(r.status==='held'||!r.kind){
      const policy=r.status==='held'?'unsupported':r.disposition==='outside'?'outside':'silent';
      add([policy,channel,r.category,r.origin,r.source].join('/'),r.category,{policy},ref);
    }else for(const phase of r.phases??[r.phase])link(r,phase,ref);
  }
  const rows=[...groups.values()];
  const summary={spells:baseline.length,origins:origins.length,live:0,demo:0,unsupported:0,
    silent:0,outside:0,recipes:0,recipeUses:0,probes:0,ready:0,review:0,held:0};
  for(const r of origins)if(r.status!=='held')summary[r.status==='playable'?'live':'demo']++;
  for(const row of rows){
    const {data}=row,{policy,refs,recipe}=data;
    // Preview spell counts and coincidental ability names are not IDs.
    data.spells=[...new Set(refs.map(r=>r.channel==='catalog'||r.category==='spell'?
      r.id:r.delegatedTo).filter(Boolean))].sort();
    if(policy)summary[policy]+=refs.length;
    if(policy==='unsupported'){
      row.state='held';
      row.issues.push({code:'unsupported-reader',action:'Keep suppressed until the exact source and mode are approved.'});
    }
    if(recipe){
      summary.recipes++;summary.recipeUses+=refs.length;
      // Impact-only bursts intentionally omit the missed impact.
      data.expectPaint=!(recipe.phase==='miss'&&['burst','splash'].includes(recipe.kind));
      data.samples=[];
      try{
        for(const reduced of [false,true]){
          const sample=probe(draw,recipe,reduced);
          data.samples.push(sample);summary.probes++;
          if((sample.paints>0)!==data.expectPaint)throw Error('Unexpected paint count');
        }
      }catch(e){
        row.state='review';
        data.failure=String(e.message);
        row.issues.push({code:'renderer-probe',action:'Inspect the failing phase in the offline gallery and check its paint policy.'});
      }
    }
    summary[row.state]++;
  }
  return {rows,summary};
}
function build(){return batch(inventory.compile(inventory.inputs()),renderer())}
module.exports={build,batch};
