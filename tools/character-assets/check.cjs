'use strict';
// Offline author review. The real picker and actor run inside the public
// app's screen shell. This fixture does not start a campaign or build a client.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {parseArgs}=require('node:util'),{createHash}=require('node:crypto');
const usage='node tools/character-assets/check.cjs [--figure ID] [--item ID] [--out NEW_DIRECTORY]';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function check(condition,reason){if(!condition)throw Error(reason)}
function options(args){
 const {values,tokens}=parseArgs({args,tokens:true,options:{
   figure:{type:'string'},item:{type:'string'},out:{type:'string'},help:{type:'boolean'}
 }});
 check(new Set(tokens.map(t=>t.name)).size===tokens.length,'Pass each option once');
 if(values.help)return values;
 check(values.figure||values.item,'Choose a figure or an item. '+usage);
 for(const [key,value] of Object.entries(values))check(value.trim(),'Empty --'+key);
 if(values.out)check(!fs.existsSync(values.out),'Use a new output directory');
 return values;
}
function load({figure,item}){
 const root=path.resolve('game'),file=name=>path.join(root,name),source=name=>fs.readFileSync(file(name),'utf8');
 // Refuse a stale or missing build before loading the generated module.
 const summary=require(path.resolve('tools/character-assets/build.cjs')).build({verify:true});
 const assets=require(file('hero-assets.js')),base=require(file('hero-appearance.js')).choices;
 for(const [kind,id,choices] of [['figure',figure,{...base,...assets.styles}],['item',item,assets.items]]){
  if(id!==undefined)check(Object.hasOwn(choices,id),'Unknown '+kind+' '+id+'. Available IDs are '+Object.keys(choices).join(', '));
 }
 const css='@font-face{font-family:Cinzel;font-weight:400 900;src:url(data:font/ttf;base64,'+
   fs.readFileSync(file('Cinzel.ttf')).toString('base64')+')}\n'+source('campaign.css')+'\n'+source('creator.css');
 const scripts=[source('hero-assets.js'),source('hero-equipment.js'),source('hero-appearance.js'),require(file('hero-pack.cjs')).script(),
   source('hero-styles.js'),source('room-hero.js'),host.toString(),source('campaign-app.js')];
 const html=source('index.html').replace('/*GAME_SKIN*/',()=>css).replace('/*GAME_CODE*/',()=>scripts.join('\n;\n'));
 return {html,registry:sha(scripts[0]),rig:summary.rig};
}
// CampaignApp invokes this fixture through the same UI contract as a campaign.
// The public class fallback and initial selection come from the actual catalog.
function CampaignUI(ui){
 globalThis.DMConnect={close(){return false}};
 return {cleanup(){},back(){return false},home(){
  HeroAppearance.picker(ui,{cls:Object.keys(HeroAppearance.choices)[0],pick:'auto',
    apply:pick=>{window.accepted=HeroAppearance.describe(pick)},back(){}});
 }};
}
const host=CampaignUI;

// Observe the selected geometry in the real editor WebGL context. Derive
// ranges from the uploaded style buffer and the live position attribute.
// Count changed pixels per draw so an occluded attachment is distinguishable
// from one that changes the image. Never rely on a private packed mesh offset.
function observe(){
 const buffers=new WeakMap(),proto=WebGLRenderingContext.prototype;
 const upload=proto.bufferData,draw=proto.drawArrays;
 proto.bufferData=function(target,data,usage){
  if(this.canvas.id==='hero-figure'&&target===this.ARRAY_BUFFER&&ArrayBuffer.isView(data)){
   const kit=HeroStyles.build(),delta=data.byteLength-kit.bytes.byteLength;
   const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
   if(delta>=0&&kit.bytes.every((n,i)=>bytes[delta+i]===n))buffers.set(this,{kit,delta});
  }
  return upload.apply(this,arguments);
 };
 function pixels(gl){
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,rgba=new Uint8Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
  return new Uint32Array(rgba.buffer);
 }
 proto.drawArrays=function(mode,first,count){
  const active=window.inspectPose,layout=buffers.get(this);
  if(!active||!layout)return draw.apply(this,arguments);
  const program=this.getParameter(this.CURRENT_PROGRAM),pos=this.getAttribLocation(program,'pos');
  const stride=this.getVertexAttrib(pos,this.VERTEX_ATTRIB_ARRAY_STRIDE);
  const id=active.ids.find(id=>{
   const part=layout.kit.styles[id];
   return part&&first===layout.delta/stride+part.start&&count===part.count;
  });
  if(!id)return draw.apply(this,arguments);
  const before=pixels(this),result=draw.apply(this,arguments),after=pixels(this);
  const [walk,phase,yaw]=this.getUniform(program,this.getUniformLocation(program,'gait'));
  let changed=0;
  for(let i=0;i<before.length;i++)if(before[i]!==after[i])changed++;
  active.parts[id]={triangles:count/3,changed,walk,phase,yaw};
  return result;
 };
}
async function capture(browser,html,selection,width,height){
 const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width,height},isMobile:true,hasTouch:true});
 try{
  const url='https://studio.invalid/',errors=[],views=[];
  await context.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
  await context.addInitScript(observe);
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror',e=>errors.push(e.message));
  // Advance the editor's own frame clock. No replacement pose or renderer.
  await page.clock.install({time:0});await page.clock.pauseAt(1000);
  await page.goto(url);
  await page.evaluate(()=>document.fonts.ready);
  const advance=async ms=>{
   await page.clock.runFor(ms);
   check(!errors.length,errors.join('\n'));
   check(await page.isHidden('#hero-fallback'),'WebGL preview unavailable');
  };
  await advance(32);
  const {figure,item}=selection;
  const ids=[figure,item&&'@'+item].filter(Boolean);
  const front=await page.evaluate(({figure,item})=>{
   function choose(el,id){
    if(!id)return;
    if(!el||!Array.from(el.options).some(o=>o.value===id))throw Error('Choice missing from editor '+id);
    el.value=id;el.dispatchEvent(new Event('change',{bubbles:true}));
   }
   choose(document.getElementById('hero-appearance'),figure);
   // The first populated socket retains the legacy ID. Its position is not
   // guaranteed once an author changes the set of available accessories.
   if(item){
    const slot=HeroAssets.itemSlots?.[item];
    const input=slot?Array.from(document.querySelectorAll('select[data-slot]')).find(el=>el.dataset.slot===slot)
                    :document.getElementById('hero-item');
    choose(input,item);
   }
   return item?HeroAssets.yaw[item]:Math.PI;
  },{figure,item});
  await advance(32);
  const click=id=>page.locator('#hero-'+id).evaluate(el=>el.click());
  async function pose(name,yaw,moving=false){
   await page.evaluate(ids=>{window.inspectPose={ids,parts:{}}},ids);
   await click('front');
   const turns=Math.round((yaw-Math.PI)/(Math.PI/4));
   for(let i=0;i<Math.abs(turns);i++)await click(turns<0?'right':'left');
   if(moving)await click('walk');
   await advance(32);
   const parts=()=>page.evaluate(()=>window.inspectPose.parts);
   const first=await parts();
   if(moving)await advance(128);
   const last=await parts();
   for(const id of ids){
    const r=last[id];
    check(r&&r.triangles>0,'No editor draw for '+id);
    check(Math.abs(r.yaw-yaw)<.0001&&(moving?r.walk>0&&first[id]?.phase!==r.phase:r.walk===0),'Wrong pose for '+id);
   }
   await page.evaluate(()=>{window.inspectPose=null});
   const png=await page.screenshot();
   check(png.readUInt32BE(16)===width&&png.readUInt32BE(20)===height,'Wrong phone dimensions');
   views.push({name,width,height,parts:last,png});
  }
  await pose('front',Math.PI);
  await pose('back',0);
  await pose('walk',front+Math.PI/4,true);
  for(const id of ids)check(views.some(v=>v.parts[id].changed>0),'No visible pixels for '+id);
  await click('apply');
  const pick=await page.evaluate(()=>window.accepted);
  const worn=pick?.v===3?pick.items:pick?.item?[pick.item]:[];
  check(pick?.style===(figure||'auto')&&Array.isArray(worn)&&
    (item?worn.length===1&&worn[0]===item:worn.length===0),'Selection did not survive Apply');
  check(!errors.length,errors.join('\n'));
  return views;
 }finally{await context.close()}
}
async function run(argv){
 const opts=options(argv);
 if(opts.help){console.log(usage+'\nPass at least one library ID. Run at the project root with Playwright and Chromium.');return}
 const {html,registry,rig}=load(opts);
 const {chromium}=require('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,
  args:['--disable-background-networking','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const views=[];
 try{for(const [w,h] of [[320,640],[390,844]])views.push(...await capture(browser,html,opts,w,h))}
 finally{await browser.close()}
 const out=opts.out?path.resolve(opts.out):fs.mkdtempSync(path.join(os.tmpdir(),'andnd-assets-'));
 if(opts.out){fs.mkdirSync(path.dirname(out),{recursive:true});fs.mkdirSync(out)}
 const files=views.map(({png,...v})=>{
   const file=v.width+'-'+v.name+'.png';
   fs.writeFileSync(path.join(out,file),png,{flag:'wx'});
   return {...v,file,sha256:sha(png)};
 });
 const report={scope:'editor',figure:opts.figure,item:opts.item,rig,registry,fixture:sha(html),files};
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log('Inspect '+files.length+' editor views and report.json in '+out);
}
if(require.main===module)run(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={options,load,run};
