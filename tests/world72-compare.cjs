'use strict';
// Assemble the two independent phone-sized player captures without modifying the
// underlying pixels. The reference is the client and rules worker from 0.151.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{PNG}=require('pngjs');
const {capture}=require('./world72-house.cjs');
const root=path.resolve(__dirname,'../private/world72'),evidence=path.resolve(__dirname,'../evidence/production/world72/A');
const ids=['den','hall'],title={den:'Hunting den',hall:'Main hall'};
const version=fs.readFileSync(path.join(__dirname,'../android/AndroidManifest.xml'),'utf8').match(/android:versionName="([0-9.]+)"/)[1];
const read=(label,id,ext)=>fs.readFileSync(path.join(root,label+'-'+id+'.'+ext));
async function paired(id,page){
  const a=JSON.parse(read('original',id,'json')),b=JSON.parse(read('rebuilt',id,'json'));
  for(const field of ['screen','revision','actors','actions','control','routes','triangles','pack','forbidden','width','height'])
    assert.deepEqual(a[field],b[field],id+' '+field);
  const lensDelta=Math.max(...a.camera.flat().map((n,i)=>Math.abs(n-b.camera.flat()[i])));
  assert(lensDelta<.001,'camera differs '+id+' '+lensDelta);
  const pair=['original','rebuilt'].map(name=>read(name,id,'png'));
  const [first,last]=pair.map(src=>PNG.sync.read(src));
  assert.equal(first.width,last.width);assert.equal(first.height,last.height);
  let changed=0,over8=0;
  for(let i=0;i<first.data.length;i+=4){
    const delta=Math.max(...[0,1,2].map(k=>Math.abs(first.data[i+k]-last.data[i+k])));
    if(delta)changed++;if(delta>8)over8++;
  }
  const w=first.width,h=first.height;
  await page.setViewportSize({width:w*2+18,height:h+106});
  const panes=pair.map((png,i)=>'<section><div>'+(i?'Reconstructed · '+version:'Original · 0.151')+
    '</div><img alt="'+title[id]+'" width="'+w+'" height="'+h+'" src="data:image/png;base64,'+png.toString('base64')+'"></section>').join('');
  await page.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0;display:flex;gap:18px;color:#f1dbaf;background:#142733}section{background:#081522}div{height:106px;text-align:center;font:600 39px/106px system-ui,sans-serif}img{display:block}</style>'+panes);
  await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));
  await page.screenshot({path:path.join(root,'compare-'+id+'.png')});
  return {section:title[id],lensDelta,changed,over8,pixels:w*h,original:a,rebuilt:b};
}
async function main(){
  fs.mkdirSync(evidence,{recursive:true});
  if(!process.argv.includes('--layout-only')){
    // The worker contains the renderer mesh helpers as well as the rules.
    // Only the helpers may differ for this comparison.
    const before=fs.readFileSync(path.join(root,'baseline/worker.js'),'utf8');
    const after=require('../campaign/offline/build-worker.cjs').build();
    const ruleStart='if(globalThis.name!=="andnd-room-clips-1"){';
    assert(before.includes(ruleStart)&&after.includes(ruleStart));
    assert(before.slice(before.indexOf(ruleStart))===after.slice(after.indexOf(ruleStart)),'rules differ from the APK');
    if(process.argv.includes('--fresh')){
      const {execFileSync}=require('node:child_process');
      for(const name of ['packet-build','legacy','studies','details','fittings'])
        execFileSync(process.execPath,[path.join(root,name+'.cjs')],{cwd:path.resolve(__dirname,'..'),stdio:'inherit'});
    }
    const {rebuild,receipt}=require('../campaign/world72/reconstruct.cjs').open(root);
    const regenerated=new Set();
    const pack=require('../campaign/offline/pack/index.cjs').compile({
      rebuild(id,source){
        const row=rebuild(id,source);
        assert.notEqual(row.scene,source.scene);
        assert.notEqual(row.scene.pieces,source.scene.pieces);
        regenerated.add(id);
        return row;
      }
    });
    const report=receipt();
    assert.equal(regenerated.size,65);
    assert(ids.every(id=>regenerated.has(id)));
    const out=path.join(evidence,'../D');
    fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(path.join(out,'reconstruction.json'),JSON.stringify(report,null,2)+'\n');
    console.log(report);
    for(const id of ids)await capture('rebuilt',id,pack);
  }
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true,deviceScaleFactor:1});
    const rows=[];
    for(const id of ids)rows.push(await paired(id,page));
    fs.writeFileSync(path.join(evidence,'comparison.json'),JSON.stringify(rows,null,2)+'\n');
    console.log(rows.map(({section,changed,over8,pixels,lensDelta})=>({section,changed,over8,pixels,lensDelta})));
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,900));process.exitCode=1});
