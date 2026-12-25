'use strict';
// Offline authoring only. Supply actual state in view.geo or view.frame.
// Never construct the renderer input by filtering to the expected IDs.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {frame}=require('../v2/unified/preview.cjs'),inspect=require('./visual-browser.cjs');
const {assemble}=require('../../../game/build.cjs');
const {overlaps}=require('../../room-build/placement/clearance/index.cjs');
const hash=x=>crypto.createHash('sha256').update(Buffer.isBuffer(x)?x:JSON.stringify(x)).digest('hex');
const validRect=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[2]>0&&r[3]>0;

function scene(geo,v,width){
  const g=v.geo||geo,props=g.placements.filter(p=>p.at[0]===v.at[0]);
  // A separate index pass labels the unchanged triangles of inert props.
  // These artificial actions never reach a rendered or tapped frame.
  const index=frame({...g,actions:props.map(p=>({id:p.id,prop:p.id}))},v.at,width);
  const actual=v.frame?{...v.frame,width}:frame(g,v.at,width);
  const objects=props.map((p,i)=>{
    const [start,count]=index.picks[i].ranges[0];
    return {id:p.id,start,count,interactive:g.actions.some(a=>a.prop===p.id)};
  });
  const issues=[];
  if(hash(actual.orbit.tri)!==hash(index.orbit.tri))throw Error('Unverified mesh ordering');
  const cells=new Map();
  for(const [i,p] of props.entries()){
    const {start,count}=objects[i],key=String(p.at);
    const here=cells.get(key)??[];
    for(const q of here){
      if(p.parent===q.id||q.parent===p.id)continue;
      if(validRect(p.rect)&&validRect(q.rect)&&!overlaps(p.rect,q.rect))continue;
      issues.push('overlap '+q.id+' '+p.id);
    }
    here.push(p);cells.set(key,here);
    const ids=new Set(index.orbit.tri.slice(start,start+count).flatMap(t=>t.slice(0,3)));
    for(const j of ids)if(index.orbit.xyz[j].some((x,k)=>Math.abs(x-actual.orbit.xyz[j][k])>.001)){
      issues.push('scale or position '+p.id);break;
    }
  }
  const hidden=new Set(v.hidden||[]),denied=new Set(v.hiddenMarkers||[]);
  for(const p of props)if(hidden.has(p.id))issues.push('hidden prop '+p.id);
  for(const a of geo.actions)if(hidden.has(a.prop))denied.add(a.id);
  for(const p of actual.portals)if(denied.has(p.choice)&&!p.hidden&&!p.secret&&p.visible!==false&&p.discovered!==false)
    issues.push('hidden marker '+p.choice);
  return {actual,objects,issues};
}

function clear(o){
  const [x,y,r,b]=o.box;
  return !o.clipped&&o.pixels>=Math.max(24,(r-x)*(b-y)*.12);
}

function findings(v,angles){
  const issues=[];
  if(angles.some(a=>a.contrast<120))issues.push("blank canvas");
  const visible=new Set([...(v.visible||[]),...(v.markers||[]).map(m=>m.prop)]);
  for(const id of visible){
    const samples=angles.map(a=>a.objects.find(o=>o.id===id)).filter(Boolean);
    if(!samples.length)issues.push('missing '+id);
    else if(samples.every(o=>o.clipped))issues.push('clipped '+id);
    else if(!samples.some(clear))issues.push('occluded or too small '+id);
  }
  for(const {id,prop} of v.markers||[]){
    const reachable=angles.some(a=>{
      const o=a.objects.find(o=>o.id===prop),pin=a.pins.find(p=>p.id===id);
      return o&&clear(o)&&o.taps.includes(id)&&pin&&!pin.overlaps&&pin.changed>=30&&pin.taps.includes(id);
    });
    if(!reachable)issues.push('unreachable tap '+id+' on '+prop);
  }
  return issues;
}

function save(dir,bytes){
  const digest=hash(bytes),file=path.join(dir,digest+'.png');
  if(!fs.existsSync(file))fs.writeFileSync(file,bytes,{flag:'wx',mode:0o600});
  else if(hash(fs.readFileSync(file))!==digest)throw Error('Capture hash mismatch');
  return digest;
}
function crop(dir,image,box){
  const {PNG}=require('pngjs'),src=PNG.sync.read(image);
  const [x,y,r,b]=box||[0,0,src.width,src.height];
  const left=Math.min(src.width-40,Math.max(0,x-16)),top=Math.min(src.height-40,Math.max(0,y-16));
  const width=Math.max(40,Math.min(src.width,r+16)-left),height=Math.max(40,Math.min(src.height,b+16)-top);
  const out=new PNG({width,height});
  PNG.bitblt(src,out,left,top,width,height,0,0);
  return save(dir,PNG.sync.write(out));
}

async function audit(geo,views,dir){
  const holds=[],frames=[],changes=[],cache=new Map();
  if(!views?.length)return {ok:false,holds:['No visual checks requested'],frames,changes};
  const root=path.resolve(__dirname,'../../../private'),dest=path.resolve(dir);
  if(![root,'/tmp'].some(p=>dest.startsWith(p+'/')))throw Error('Private capture directory required');
  fs.mkdirSync(dest,{recursive:true,mode:0o700});
  if(fs.realpathSync(dest)!==dest)throw Error('Use a direct private directory');
  const hook='const instance={board,buttons,stop,tools,handoff,';
  const html=assemble();
  if(html.split(hook).length!==2)throw Error('Review RoomView inspection adapter');
  const client=html.replace(hook,hook+'inspectVisual:()=>({orbit,markers,choices}),');
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true});
    if(views.some(v=>v.pan))await page.addInitScript(()=>{
      localStorage.setItem('andnd.camera.mode.1','free');
    });
    await page.route('**/*',r=>r.request().url()==='https://example.test/'?
      r.fulfill({contentType:'text/html',body:client}):r.abort());
    await page.goto('https://example.test/');
    for(const width of [320,390]){
      await page.setViewportSize({width,height:760});
      let previous;
      for(const v of views){
        const row={width,name:v.name,angles:[],issues:[]};
        frames.push(row);
        try{
          const {actual,objects,issues}=scene(geo,v,width);
          row.input=hash([actual,objects,v.combat]);
          row.issues.push(...issues);
          const lenses=[[0,.72],[Math.PI,.72],[Math.PI/2,1.25],[-Math.PI/2,1.25]];
          for(const [yaw,tilt,focus] of lenses){
            const key=hash([row.input,yaw,tilt,focus]);
            if(!cache.has(key)){
              const result=await page.evaluate(inspect,{frame:actual,objects,combat:v.combat,yaw,tilt,focus});
              if(focus)result.pan=focus;
              for(const k of ['plain','marked'])result[k]=save(dest,Buffer.from(result[k].split(',')[1],'base64'));
              cache.set(key,result);
            }
            row.angles.push(cache.get(key));
            const pending=findings(v,row.angles);
            if(!pending.length||pending.every(s=>s.startsWith('missing ')))break;
            // A distant item may require panning a phone-sized viewport.
            // Keep the initial framing in the evidence. Never pan the actor,
            // change the scale or manufacture new markers to make a test pass.
            if(v.pan&&row.angles.length===1){
              const extra=[];
              for(const obj of objects){
                if(!pending.includes('clipped '+obj.id))continue;
                const xyz=actual.orbit.tri.slice(obj.start,obj.start+obj.count)
                  .flatMap(t=>t.slice(0,3).map(i=>actual.orbit.xyz[i]));
                if(!xyz.length)continue;
                const center=[0,1,2].map(i=>xyz.reduce((s,q)=>s+q[i],0)/xyz.length);
                extra.push([0,.72,center]);
              }
              lenses.splice(1,0,...extra);
            }
          }
          row.issues.push(...findings(v,row.angles));
          const first=row.angles[0];
          if(row.issues.length){
            const target=first.objects.find(o=>row.issues.some(s=>s.split(' ').includes(o.id)));
            row.crop=crop(dest,fs.readFileSync(path.join(dest,first.marked+'.png')),target?.box);
          }
          if(previous){
            const before=previous.angles[0],after=first;
            const ids=a=>new Set(a.objects.map(o=>o.id));
            const diff=(a,b)=>[...ids(a)].filter(id=>!ids(b).has(id));
            changes.push({width,from:previous.name,to:v.name,before:before.marked,after:after.marked,
              changed:before.marked!==after.marked,added:diff(after,before),removed:diff(before,after)});
          }
          previous=row;
        }catch(error){row.issues.push(error.message);previous=null}
        holds.push(...row.issues.map(s=>width+' '+v.name+' '+s));
      }
    }
  }finally{await browser.close()}
  const result={ok:!holds.length,holds,frames,changes,captures:cache.size,
    input:hash([geo,views]),implementation:hash([hash(html),hash(fs.readFileSync(__filename)),String(inspect),
      hash(fs.readFileSync(require.resolve('../v2/unified/preview.cjs')))])};
  const output=hash(result),file=path.join(dest,output+'.json');
  if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify(result),{mode:0o600,flag:'wx'});
  else if(hash(fs.readFileSync(file))!==output)throw Error('Audit hash mismatch');
  return {...result,output};
}
module.exports={audit,scene};
