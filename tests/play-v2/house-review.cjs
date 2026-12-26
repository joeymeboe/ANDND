'use strict';
// Display actual test captures at each CSS pixel, one row per profile.
// Keep both full-resolution originals and the review contact sheet private.
const path=require('node:path'),fs=require('node:fs'),A=require('node:assert/strict');
const {createHash}=require('node:crypto'),sharp=require('sharp');
const work=path.resolve(__dirname,'../../private/house-parity-v2');
async function sheet(sets,tag){
 A(/^[\w-]+$/.test(tag));
 const images=[];
 let width=0,height=0;
 for(const [id,...cases] of sets){
   A(/^(linked|air|flight|extras)-[AB]-[a-zA-Z0-9]{6}$/.test(id));
   const dir=path.join(work,id);A.equal(fs.realpathSync(dir),dir);
   const r=JSON.parse(fs.readFileSync(path.join(dir,'run.json')));
   let top=height,left=0;
   for(const key of cases){
     const row=r.shots.find(a=>a.key===key);A(row,key);
     const src=path.join(dir,row.file);A.equal(fs.realpathSync(src),src);A.equal(path.dirname(src),dir);
     const b=fs.readFileSync(src);
     A.equal(createHash('sha256').update(b).digest('hex'),row.hash);
     A.equal(row.width,r.width*2);
     const input=await sharp(b).resize(r.width).png().toBuffer();
     images.push({input,left,top});left+=r.width;height=Math.max(height,top+row.height/2);
   }
   width=Math.max(width,left);
 }
 const result=path.join(work,'captures-'+tag+'.png');
 fs.writeFileSync(result,await sharp({create:{width,height,channels:3,background:'#06101c'}}).composite(images).png().toBuffer(),{mode:0o600});
 return result;
}
module.exports={sheet};
