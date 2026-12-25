// Assemble an offline review from actual test frames.
const fs=require('node:fs'), sharp=require('sharp');
async function main(){
 const shots=[
   ['Exploration','evidence/v02/route.png','A three-stop walking route around Mara.'],
   ['Combat','evidence/v02/combat.png','Your first turn against the wolf.'],
   ['End Turn','evidence/v02/end-turn-412.png','The hourglass glows after eight steps on the trail.'],
   ['Camera cutaway','draft/orbit3.png','The building at the lower right blocks the view into its interior.'],
   ['Update setup','evidence/v02/updater/01-setup.png','Android creates Documents/ANDND at first launch.'],
   ['Update ready','evidence/v02/updater/05-update.png','A test upgrade on the Android emulator. The release sent to the phone is 0.2.'],
 ];
 const sections=[];
 for(const [title,file,alt] of shots){
   const image=await sharp(file).resize({width:580,withoutEnlargement:true}).webp({quality:94}).toBuffer();
   sections.push('<figure><h2>'+title+'</h2><img alt="'+alt+'" src="data:image/webp;base64,'+image.toString('base64')+'"><figcaption>'+alt+'</figcaption></figure>');
 }
 const css='*{box-sizing:border-box}body{background:#08131f;color:#ffe6b6;font:15px/1.45 system-ui;margin:0 auto;padding:26px 5vw;max-width:1440px}h1,h2{font-family:Georgia,serif;font-weight:500}h1{font-size:32px;margin:0 0 10px}h2{font-size:23px;margin:15px 0 10px}figcaption{color:#c1d2da;margin:9px 0 16px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:8px 22px}img{display:block;width:100%;border-radius:10px;border:1px solid #8d734b}figure{margin:0}header{border-bottom:1px solid #815f3f}small{font-weight:bold;letter-spacing:.16em;color:#8bf2d9}';
 fs.writeFileSync('ANDND-Preview.html','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ANDND · Game screens</title><style>'+css+'</style><header><small>ANDND 0.2</small><h1>Bell Lane</h1></header><main>'+sections.join('')+'</main></html>');
}
main().catch(e=>{console.error(e);process.exitCode=1});
