'use strict';
// Public, synthetic geometry. Reuse the real palette, dispatcher, player clock
// and offline gallery backdrop without a session, asset download or game RNG.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const dst='evidence/production/animation-engine/v1/';
const files=['examples/magic/scene.js','game/magic-materials.js','game/magic-directed.js',
  'game/magic-draw.js','game/magic-player.js'];
async function main(){
  const executablePath=process.env.CHROME||(fs.existsSync('/tmp/chromium')?'/tmp/chromium':undefined);
  const browser=await chromium.launch({executablePath,headless:true});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:320,height:568}});
    for(const f of files)await page.addScriptTag({path:path.resolve(f)});
    const result=await page.evaluate(()=>{
      const ok=(b,msg)=>{if(!b)throw new Error(msg)};
      const xy=(x,y)=>({x,y}),A=xy(49,72),B=xy(264,72),C=xy(246,29);
      const canvas=(w,h)=>{const e=document.createElement('canvas');e.width=w;e.height=h;return e};
      const art=canvas(320,130),c=art.getContext('2d',{willReadFrequently:true});
      const sheet=canvas(1020,936),g=sheet.getContext('2d');
      g.fillStyle='#0b1220';g.fillRect(0,0,sheet.width,sheet.height);
      g.fillStyle='#eac887';g.font='bold 12px sans-serif';g.fillText('ANDND     /     DIRECTED MAGIC                                       01    •    WITNESSED EFFECTS',20,26);
      let index=0;
      const frames=[];
      function frame(kind,material,t,phase='hit',extra={}){
        const {count=1,...fields}=extra;
        return {from:A,to:B,cue:{kind,material,phase,count},t,age:t*.88,scale:1,
          detail:2,reduced:false,seed:70401,w:320,h:130,...fields};
      }
      function render(f,name){
        c.clearRect(0,0,320,130);
        const snapshot=JSON.stringify(f);
        ok(MagicDraw.draw(c,f),'unavailable kind');
        ok(JSON.stringify(f)===snapshot,'mutation');
        const data=c.getImageData(0,0,320,130).data;
        const mask=new Uint8Array(320*130);
        let n=0,left=320,right=-1,top=130,bottom=-1;
        for(let i=0;i<mask.length;i++){
          mask[i]=data[i*4+3];
          if(!mask[i])continue;
          const x=i%320,y=Math.floor(i/320);
          n++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
        if(name){
          const x=20+(index%3)*330,y=42+Math.floor(index/3)*179;
          g.save();g.translate(x,y);GalleryScene.paint(g);
          const points=new Set([f.from,f.to,...(f.targets||[])]);
          for(const p of points)if(p)GalleryScene.marker(g,p);
          if(f.clip){
            g.beginPath();f.clip.forEach(p=>g.lineTo(p.x,p.y));g.closePath();
            g.setLineDash([3,4]);g.strokeStyle='#f7e5aa99';g.stroke();g.setLineDash([]);
          }
          g.drawImage(art,0,0);g.fillStyle='#edd7a6';g.font='bold 13px sans-serif';
          g.fillText(name,1,153);g.restore();
          frames.push({name,t:f.t,phase:f.cue.phase,pixels:n,bounds:n?[left,top,right,bottom]:null});
          index++;
        }
        return {mask,n,left,right,top,bottom,data};
      }
      const ray=(t,phase='hit',material='ice',extra={})=>frame('ray',material,t,phase,extra);
      const launch=render(ray(.21),'Frost  /  Launch');
      const cold=render(ray(.48),'Frost  /  Travel'),acid=render(ray(.48,'hit','acid'),'Acid  /  Same path');
      ok(cold.mask.every((v,i)=>v===acid.mask[i])&&cold.data.some((v,i)=>v!==acid.data[i]),'geometry changed');
      const impact=render(ray(.77),'Frost  /  Contact'),miss=render(ray(.77,'miss'),'Frost  /  Miss');
      const clear=render(ray(1),'Frost  /  Cleared');
      ok(launch.right<cold.right&&cold.right<impact.right&&impact.right===B.x-1&&miss.right<impact.right-6&&!clear.n,'ray visibility');
      const short=render(ray(.77,'hit','ice',{to:xy(107,72)}));
      ok(short.right===106&&short.n>0,'short endpoint');
      const line=render(frame('beam','lightning',.54,'cast'),'Line  /  Extending');
      const tether=render(frame('beam','lightning',.2,'hold'),'Witch Bolt  /  Held');
      const moved=render(frame('beam','lightning',.9,'hold',{to:xy(171,72)}),'Witch Bolt  /  Moved endpoint');
      const width=v=>v.mask.reduce((n,a,i)=>n+Number(!!a&&i%320===120),0);
      ok(line.right<tether.right&&moved.right===170&&width(moved)===width(tether),'beam drift');
      ok(!render(frame('beam','lightning',.4,'end')).n&&!render(frame('beam','lightning',.2,'hold',{to:null})).n,'stale beam');
      const base=frame('missile','force',.42,'hit',{count:3});
      const split=frame('missile','force',.42,'hit',{count:4,targets:[B,B,B,C]});
      const blocks=frame('missile','force',.76,'block',{count:3});
      render(base,'Magic Missile  /  Three darts');render(split,'Split volley  /  Three and one');
      render(blocks,'Shield  /  Blocked');
      const darts=MagicDirected.paths(split);
      ok(MagicDirected.paths(base).length===3&&new Set(darts.map(d=>d.lane)).size===4&&
        darts.every((d,i)=>d.to===split.targets[i]&&d.stop===.7),'volley order');
      ok(!render({...split,targets:[B,B,null,C]}).n,'missing recipient');
      const arc=frame('arc','lightning',.69,'hit',{to:xy(162,62),targets:[B,C,xy(228,108)]});
      const branches=MagicDirected.paths(arc);
      ok(branches.length===4&&branches.slice(1).every((d,i)=>d.from===arc.to&&
        d.to===arc.targets[i]&&d.start>=branches[0].stop&&d.start>branches[i].start),'fork order');
      ok(!render({...arc,targets:[B,null,C]}).n,'unknown fork');
      render(arc,'Lightning  /  Ordered forks');
      const cone=frame('spray','fire',.62,'cast',{clip:[A,xy(244,31),xy(244,111)]});
      const wave=frame('wave','water',.60,'cast',{clip:[xy(48,42),xy(228,42),xy(228,102),xy(48,102)]});
      const spray=render(cone,'Breath  /  Approved cone');
      const water=render(wave,'Tidal Wave  /  Moving front');
      ok(spray.left>=49&&spray.right<244&&spray.n>500&&water.right<228&&water.right>=222&&
        water.top>=42&&water.bottom<102&&water.n>100,'mask leak');
      const static1=render({...split,t:0,reduced:true,detail:0});
      const static2=render({...split,t:.97,reduced:true,detail:0});
      ok(static1.n&&static1.data.every((v,i)=>v===static2.data[i]),'reduced motion');
      const stamp='5'.repeat(64);
      const cue={...split.cue,from:'source',to:'target',id:'a'.repeat(16),
        targets:['target','target','target','actor']};
      ok(MagicDraw.valid({v:1,events:[cue],active:[],stamp},stamp)&&
        !MagicDraw.valid({v:1,events:[{...cue,targets:['target','hidden','target','actor']}],active:[],stamp},stamp),'wire');
      let now=0,queue=null,settled=0,painted=[];
      const player=MagicPlayer.timeline({now:()=>now,request:f=>{queue=f;return 1},cancel:()=>{queue=null},
        edge:(name,item,phase)=>{if(phase==='finish')settled++},
        paint:items=>{painted=items.map(({item,t})=>render({...item.sample,t}).n)}});
      player.play('magic',[[{sample:split,duration:880}]]);
      now=616;queue();ok(painted.length===1&&painted[0]>0,'group sample');
      now=880;queue();ok(settled===1&&!painted.length&&!player.pending,'single group cleanup');
      player.dispose();
      return {frames,volley:darts.map(({to,lane,stop})=>({to,lane,stop})),settled,beamWidth:width(tether),
        forkStarts:branches.map(d=>d.start),png:sheet.toDataURL().split(',')[1]};
    });
    const {png,...receipt}=result;
    const hash=data=>createHash('sha256').update(data).digest('hex');
    const image=Buffer.from(png,'base64');
    fs.writeFileSync(dst+'chat3-directed.png',image);
    const inputs=Object.fromEntries(files.map(f=>[f,hash(fs.readFileSync(f))]));
    fs.writeFileSync(dst+'chat3-directed.json',JSON.stringify({inputs,render:hash(image),...receipt},null,2)+'\n');
    console.log('PASS directed motion, palette substitution, 3 + 1, ordered forks, visibility, static and cleanup');
  }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1});
