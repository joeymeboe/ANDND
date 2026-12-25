// Emit the actual mesh ranges after prop splitting, along with visibility decisions.
const fs=require('node:fs');
const meta=JSON.parse(fs.readFileSync('game/scene.json')), sets=meta.meshes.slice();
const bytes=new Uint8Array(fs.readFileSync('game/scene.bin'));
const {Lens,streetCutaways}=new Function(fs.readFileSync('game/renderer.js','utf8')+'\nreturn {Lens,streetCutaways}')();
const cfg=streetCutaways(sets,meta,bytes),cam=new Lens(),hero={},state={hero,mara:{x:1.8,y:1.8}};
const rays=[];
for(let x of [-2.79,-2,0,2,2.79])for(let y of [-5.2,-3.5,-1.7,0,1.1,2.8,3.33,3.6,4.9,6.25]){
  for(let pitch of [.51,.63,.97,Math.PI/2])for(let i=0;i<36;i++){
    Object.assign(hero,{x,y});
    Object.assign(cam,{x:x*.81,y:y+.65,pitch,zoom:1,angle:i*2*Math.PI/36});
    cam.fit(382,840);cfg.update(cam,state);
    const eye=[cam.x+cam.s*cam.b*cam.focal,cam.y-cam.c*cam.b*cam.focal,cam.a*cam.focal];
    rays.push([eye,[x,y],pitch,i,[...cfg.hidden]]);
  }
}
fs.mkdirSync('draft',{recursive:true});
fs.writeFileSync('draft/visibility.json',JSON.stringify({sets,rays}));
fs.writeFileSync('draft/visibility.bin',bytes);
