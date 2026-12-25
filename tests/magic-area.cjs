// Developer gallery only. Uses the project's existing disposable Chromium.
'use strict';
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const demo=pathToFileURL(path.resolve(__dirname,'../examples/magic/index.html')).href;
const output=path.resolve(__dirname,'../evidence/production/animation-engine/v1');
const file=key=>path.join(output,'chat4-'+key);
async function preview(page){
  await page.screenshot({path:file('gallery.png')});
  const png=await page.evaluate(()=>{
    const grid=document.createElement('canvas');
    grid.width=1440;grid.height=4*219;
    const c=grid.getContext('2d'),tile=MagicGallery.tile(960);
    c.fillStyle='#101620';c.fillRect(0,0,grid.width,grid.height);
    c.font='14px system-ui';c.fillStyle='#ecd29f';
    const cells=[
      ['wall','earth'],['wall','ice'],['wall','water'],
      ['aura','radiant'],['heal','nature'],['ward','force'],
      ['vines','nature'],['glyph','psychic'],['field','acid'],
      ['teleport','shadow',1660],['wall','fire'],['layers','ice',1420]
    ];
    cells.forEach(([kind,m,t=1370],i)=>{
      const x=i%3*480,y=Math.floor(i/3)*219;
      MagicGallery.paint(tile,kind,m,t,{breach:i===2});
      c.drawImage(tile,x,y+24,480,195);
      c.fillText(kind.toUpperCase()+'   /   '+m,x+10,y+17);
    });
    return grid.toDataURL();
  });
  fs.writeFileSync(file('area.png'),Buffer.from(png.split(',')[1],'base64'));
}
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1240,height:800},reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',req=>{if(!req.url().startsWith('file:'))errors.push(req.url())});
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
    await page.goto(demo);await page.evaluate(()=>document.fonts.ready);
    assert.deepEqual(errors,[]);
    if(process.argv[2]!=='proof')await preview(page);
    if(process.argv[2]!=='preview')await proof(page,process.argv[2]==='layers');
    assert.deepEqual(errors,[]);
    console.log('Gallery OK',process.argv[2]||'all');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});

async function proof(page,layersOnly){
  const result=await page.evaluate(async only=>{
    const {paint,tile,sample}=MagicGallery;
    const canvas=tile(320),c=canvas.getContext('2d',{willReadFrequently:true});
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const check=(ok,msg)=>{if(!ok)throw Error(msg)};
    const digest=async data=>{
      const bytes=data instanceof Uint8Array?data:new TextEncoder().encode(JSON.stringify(data));
      const d=await crypto.subtle.digest('SHA-256',bytes);
      return Array.from(new Uint8Array(d),n=>n.toString(16).padStart(2,'0')).join('');
    };
    function snap(kind,m,ms,options={}){
      const {frames,markers}=paint(canvas,kind,m,ms,{...options,transparent:true});
      const rgba=new Uint8Array(c.getImageData(0,0,320,130).data.buffer);
      return {frames,markers,rgba,alpha:rgba.filter((v,i)=>i%4===3)};
    }
    const empty=img=>!img.alpha.some(Boolean);
    const report={geometry:{},states:{}};
    const signature=({frames})=>frames.map(f=>[f.cue.kind,f.cue.phase,f.cue.id]);
    if(!only){
    const wall=(m,ms,options={})=>snap('wall',m,ms,{frost:false,...options});
    const mesh=img=>MagicArea.wallGeometry(img.frames[0]);
    const toGray=m=>{
      const channels=m.slice(1).match(/../g).map(x=>parseInt(x,16));
      return Math.round(channels[0]*.213+channels[1]*.715+channels[2]*.072);
    };
    for(const name of MagicDraw.materials){
      const p=MagicMaterials.get(name);
      check(p&&Object.isFrozen(p)&&Object.values(p).every(v=>/^#[0-9a-f]{6}$/i.test(v)),'palette '+name);
      check(toGray(p.dark)+90<toGray(p.core)&&toGray(p.base)<toGray(p.light),'edges '+name);
    }
    check(!MagicMaterials.get('constructor')&&!MagicMaterials.get('unknown'),'unreviewed palette');
    for(const ms of [285,1370,2200]){
      const stone=wall('earth',ms),ice=wall('ice',ms);
      const outline=await digest(stone.alpha);
      check(!empty(stone)&&same(mesh(stone),mesh(ice))&&outline===await digest(ice.alpha),'panel mismatch '+ms);
      check(await digest(stone.rgba)!==await digest(ice.rgba),'palette unchanged');
      report.geometry[ms]={blocks:await digest(mesh(stone)),silhouette:outline};
      if(ms===1370){
        const again=wall('earth',ms),frozen=wall('ice',ms,{frost:true});
        check(await digest(again.rgba)===await digest(stone.rgba),'fixed clock drift');
        check(same(mesh(ice),mesh(frozen))&&await digest(ice.rgba)!==await digest(frozen.rgba),'optional frost');
        report.duplicate=await digest(again.rgba);
        const gap=mesh(stone).filter(p=>p.i!==4);
        for(const m of ['earth','ice','water','fire']){
          const breached=wall(m,ms,{breach:true});
          check(same(mesh(breached),gap)&&!breached.alpha[93*320+178],'breach '+m);
        }
        report.geometry.breach=await digest(gap);
        const still=wall('ice',1000,{frost:true,reduced:true,detail:0});
        check(!empty(still)&&await digest(still.rgba)===await digest(wall('ice',1700,
          {frost:true,reduced:true,detail:0}).rgba),'still motion');
      }
    }
    const vines=snap('vines','nature',1200),free=snap('vines','nature',1640);
    const [left,right]=vines.markers;
    check(vines.frames[1]?.wraps.length===1&&same(vines.frames[1].wraps[0],left)&&free.frames.length===1,
      'one distinct wrap');
    const mask=new Path2D();
    for(const [x,y] of vines.frames[0].cue.segments)mask.lineTo(x*320,y*130);
    mask.closePath();
    c.lineWidth=Math.SQRT2; // Include edge pixels whose corners meet the clip.
    let changed=0;
    for(let i=0;i<vines.alpha.length;i++){
      const x=i%320,y=Math.floor(i/320);
      if(vines.alpha[i]){
        check(c.isPointInPath(mask,x+.5,y+.5)||c.isPointInStroke(mask,x+.5,y+.5),'growth escaped');
      }
      if(vines.rgba[i*4+1]!==free.rgba[i*4+1]){
        check(Math.abs(x-left.x)<23&&Math.abs(y-left.y)<16&&x<right.x-25,'unaffected subject changed');
        changed++;
      }
    }
    check(changed>30&&!empty(free),'released terrain');
    const unseen=snap('glyph','radiant',1300,{reveal:false}),removed=snap('glyph','radiant',2210);
    check(empty(unseen)&&empty(removed)&&await digest(unseen.rgba)===await digest(removed.rgba),'observer leak');
    report.states.glyph=[600,1300,2210].map(ms=>signature(snap('glyph','radiant',ms)));
    check(report.states.glyph.flat().map(r=>r[1]).join(',')==='hold,hit','glyph phases');
    report.states.vines=[signature(vines),signature(free)];
    for(const kind of ['ward','aura','heal','layers']){
      const shots=[800,1430,1930,2400].map(ms=>snap(kind,'ice',ms));
      check(empty(shots.at(-1))&&!empty(shots[0]),'cleanup '+kind);
      report.states[kind]=shots.map(signature);
      if(kind==='aura'||kind==='ward'){
        const first=shots[0].frames.at(-1),last=shots[1].frames.at(-1);
        check(first.cue.id===last.cue.id&&same(first.to,shots[0].markers[0])&&
          same(last.to,shots[1].markers[0])&&first.to.x!==last.to.x,'attachment '+kind);
      }
    }
    check(report.states.ward[0].length===2&&report.states.ward[1].length===1,'ward cleanup');
    }
    const layers=sample('layers','ice',1430);
    const restored=layers.frames.filter(f=>f.cue.phase==='hold');
    check(restored.length===3&&restored.every(f=>!['burst','glyph'].includes(f.cue.kind)),'held layers');
    // Repaint only approved holds on a clean surface. This is a projection
    // check. MagicPlayer owns the authoritative lifecycle and stamp tests.
    const rows=[
      ['Stone · color only','wall','earth',1370,{frost:false}],
      ['Ice · color only','wall','ice',1370,{frost:false}],
      ['Ice · frost','wall','ice',1370,{}],
      ['Shared gap · earth','wall','earth',1370,{breach:true}],
      ['Shared gap · ice','wall','ice',1370,{breach:true}],
      ['Shared gap · water','wall','water',1370,{breach:true}],
      ['Stone · grayscale','wall','earth',1370,{gray:true}],
      ['Ice · grayscale','wall','ice',1370,{gray:true,frost:false}],
      ['Frost · grayscale','wall','ice',1370,{gray:true}],
      ['Unseen','glyph','radiant',1300,{reveal:false}],
      ['Revealed · activated','glyph','radiant',1300,{}],
      ['Removed','glyph','radiant',2210,{}],
      ['One coil','vines','nature',1200,{}],['Released','vines','nature',1640,{}],['Expired','vines','nature',2400,{}],
      ['Layered','layers','ice',1430,{}],['Reduced','layers','ice',1430,{detail:0,reduced:true}],
      ['Restored · active only','layers','ice',1430,{activeOnly:true}]
    ];
    const grid=document.createElement('canvas');
    grid.width=3*400;grid.height=6*190;
    const ctx=grid.getContext('2d'),tmp=tile(640);
    ctx.fillStyle='#101620';ctx.fillRect(0,0,grid.width,grid.height);
    ctx.font='14px system-ui';ctx.fillStyle='#f2d6a8';
    rows.forEach(([title,k,m,ms,opt],i)=>{
      const x=i%3*400,y=Math.floor(i/3)*190;
      const rendered=paint(tmp,k,m,ms,opt);
      if(opt.activeOnly)check(same(restored,rendered.frames),'restore changed the active cues');
      ctx.fillText(title,x+10,y+18);ctx.save();if(opt.gray)ctx.filter='grayscale(1)';
      ctx.drawImage(tmp,x,y+27,400,162.5);ctx.restore();
    });
    return {report,grid:grid.toDataURL()};
  },layersOnly);
  fs.writeFileSync(file('proof.png'),Buffer.from(result.grid.split(',')[1],'base64'));
  if(layersOnly)return;
  await page.setViewportSize({width:390,height:844});
  await page.check('#breach');await page.uncheck('#frost');await page.check('#reduced');
  await page.click('#next');
  assert.equal(await page.inputValue('#clock'),'1800');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:file('compact.png'),fullPage:true});
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
  assert.equal(download.suggestedFilename(),'wall-earth-ice.png');
  assert.equal(await download.failure(),null);
  fs.writeFileSync(file('trace.json'),JSON.stringify(result.report,null,2)+'\n');
}
