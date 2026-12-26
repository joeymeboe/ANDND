'use strict';
// A quick contract check. This records the production actor's draw requests.
// Inspect rendered captures separately on the actual WebGL path.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {compile,read}=require('../tools/character-assets/build.cjs');
const digest=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
function check({html,files={}}){
 const game=path.resolve('game'),src=k=>files[k+'.js']??fs.readFileSync(path.join(game,k+'.js'),'utf8');
 const generated=src('hero-assets'),appearance=src('hero-appearance'),styles=src('hero-styles'),actor=src('room-hero');
 const {code,summary}=compile(read());
 A.equal(code,generated,'registry differs from library');
 A.equal(html.split('const HeroAssets=').length,2);
 A(html.indexOf(generated)>=0&&html.indexOf(appearance)>html.indexOf(generated));
 A(html.includes(styles)&&html.includes(actor));
 A(!/fetch\(|localStorage|XMLHttpRequest|https?:|eval\(|<\/script/i.test(generated));
 const mesh=require(path.join(game,'hero-pack.cjs')).script();
 const run=(assets,fn)=>vm.runInNewContext([mesh,assets,appearance,styles,actor,'('+fn.toString()+')()'].join('\n;\n'),
    {A,atob,summary},{timeout:5000});
 const original=run('',()=>{
   const old=HeroStyles.build(),a=HeroAppearance;
   A.equal(a.value('rogue'),'rogue');A.equal(a.value('wayfarer'),'auto');
   A.equal(a.value({...a.describe('rogue'),v:2,item:'sun-satchel'}),'rogue');
   return old.bytes;
 });
 const out=run(generated,()=>{
   const a=HeroAppearance,kit=HeroStyles.build(),asset=HeroAssets;
   A.equal(HeroStyles.build(),kit);
   A.equal(asset.v,1);
   const before=['rogue','warrior','cleric','wizard','ranger','barbarian','monk','bard'];
   A.deepEqual(Object.keys(a.choices),[...before,...Object.keys(asset.styles)]);
   for(const name of before){A.equal(a.resolve(name,'auto'),name);A.equal(a.value(name),name)}
   const play='1'.repeat(32),store=new Map();
   globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
   const old={...a.describe('cleric'),cloth:4};
   const worn={...a.describe('wayfarer'),v:2,item:'sun-satchel',hair:3,hairColor:2,build:1};
   A.equal(a.value('wayfarer'),'wayfarer');
   A.deepEqual(a.value(worn),worn);
   A.deepEqual(a.value(old),old);
   A.deepEqual(a.value({...worn,item:'retired'}),{...a.describe('wayfarer'),hair:3,hairColor:2,build:1});
   A.deepEqual(a.resolve('ranger',{...worn,style:'retired'}),{...worn,style:'ranger'});
   A.equal(a.value({...worn,v:3}),'auto');
   const rows=a.read(play);
   rows.hero={base:'wizard',pick:worn};rows.ally={base:'warrior',pick:old};
   A(a.write(play,rows));A.deepEqual(a.read(play),rows);
   A.deepEqual(a.models(play,{actor:'hero',role:'wizard',companion:{role:'warrior'}}),[worn,old]);
   A.deepEqual(a.models(play,{actor:'ally',role:'warrior',companion:{role:'wizard'}}),[old,worn]);
   A.deepEqual([...store.keys()],['andnd.appearance.1.'+play]);
   const materials={};
   let extra=0;
   for(const {id,triangles} of summary.assets){
    const range=kit.styles[(Object.hasOwn(asset.items,id)?'@':'')+id];
    A.equal(range.count,triangles*3);
    extra+=range.count*16;
    const tags=new Set();
    for(let i=range.start;i<range.start+range.count;i++)tags.add(kit.bytes[i*16+15]);
    materials[id]=[...tags].sort((a,b)=>a-b);
    A(materials[id].every(n=>n===2||n===255));
   }
   A.deepEqual(materials.wayfarer,[2,255]);A.deepEqual(materials['sun-satchel'],[255]);
   const calls=[],uniforms={};let uploads=0,deletions=0,offset;
   function uniform(k,...args){uniforms[k]=args}
   const gl={
    getUniformLocation:(_,id)=>id,
    createProgram:()=>({}),createShader:()=>({}),createBuffer:()=>({}),getExtension:()=>null,
    getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false,
    getParameter:()=>0,getVertexAttrib:()=>false,isEnabled:()=>false,
    uniform4f:uniform,uniform3fv:uniform,uniform2f:uniform,uniform1f:uniform,
    bufferData:(_,b)=>{uploads++;offset=(b.length-kit.bytes.length)/16},
    drawArrays:(_,start,count)=>calls.push({start,count,...uniforms}),deleteBuffer:()=>deletions++
   };
   for(const f of ['shaderSource','compileShader','attachShader','bindAttribLocation','linkProgram','bindBuffer',
    'deleteShader','deleteProgram','useProgram','enableVertexAttribArray','vertexAttribPointer','enable',
    'polygonOffset','disable','disableVertexAttribArray'])gl[f]=()=>{};
   const actor=RoomHero.create(gl),pos=[2,3,0],pitch=Math.PI;
   let samples=0;
   for(const build of [0,1,2])for(const [stride,phase] of [[0,0],[1,Math.PI/2],[1,-Math.PI/2]]){
    calls.length=0;
    actor.draw({},[{model:{...worn,build},position:pos,yaw:pitch,phase,stride,selected:true},
      {model:old,position:[3,4,0],yaw:0,stride:0,phase:0,selected:false}]);
    for(const id of ['wayfarer','@sun-satchel']){
     const p=kit.styles[id],hits=calls.filter(c=>c.start===p.start+offset);
     A.equal(hits.length,1);
     const [hit]=hits;
     A.equal(hit.count,p.count);A.deepEqual(hit.origin,[pos]);
     A.deepEqual(hit.gait.slice(0,3),[stride,phase,pitch]);
     A.deepEqual(hit.gait,calls[0].gait);A.deepEqual(hit.tailoring,calls[0].tailoring);
     A.equal(hit.tailoring[0],[0,-.18,.23][build]);
     A.deepEqual(hit.base,[2]);
    }
    samples++;
   }
   actor.dispose();A.equal(uploads,1);A.equal(deletions,1);
   return {bytes:kit.bytes,extra,samples,materials,uploads,deletions};
 });
 const {bytes,...proof}=out;
 A.equal(bytes.length-original.length,proof.extra);
 A(Buffer.from(original).equals(Buffer.from(bytes.subarray(0,original.length))));
 return {registry:digest(generated),client:digest(html),legacyGeometryBytes:original.length,...proof};
}
if(require.main===module){
 const {html,files}=process.argv[2]?require(path.resolve(process.argv[2]))():{html:require('../game/build.cjs').assemble()};
 console.log(JSON.stringify(check({html,files})));
}
module.exports=check;
