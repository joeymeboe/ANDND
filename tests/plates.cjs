const {chromium}=require('playwright'),fs=require('node:fs');
(async()=>{
let b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
let page=await b.newPage({viewport:{width:382,height:840},offline:true});
page.on('pageerror',console.log);page.on('console',c=>console.log(c.text()));
await page.setContent('<body style="margin:0"><canvas width=382 height=840></canvas>');
await page.addScriptTag({content:fs.readFileSync('game/renderer.js','utf8')});
await page.evaluate(([meta,base64])=>{
window.cam=new Lens();cam.fit(382,840);
window.world=createWorld(document.querySelector('canvas'),meta,base64);
window.run=a=>{cam.angle=a;cam.fit(382,840);world.draw(cam,{battle:null,hero:{x:-.8,y:-1,yaw:2.55},mara:{x:1.8,y:1.8,yaw:-.58},steps:[]},0)};
},[JSON.parse(fs.readFileSync('game/scene.json')),fs.readFileSync('game/scene.bin').toString('base64')]);
for(const [i,ang] of [-.17,1.57,3.33,-.85].entries()){
await page.evaluate(v=>run(v),ang);await page.screenshot({path:'draft/real'+i+'.png'});
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
