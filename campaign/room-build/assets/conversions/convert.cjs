'use strict';
// Static Blender OBJ subset used by the admitted packs. No remote lookup,
// embedded material loading, unsupported polygons, animation or code paths.
const fs=require('node:fs');
const path=require('node:path');
const {check,round,normal,shape}=require('./mesh.cjs');
const admission=require('../sources/admission.cjs');
const tableTop=(z,w,d)=>[{id:'top',center:[0,0,z],size:[w,d]}];
// OBJ coordinates have no intrinsic unit. These fixed scenic scales use the
// seat height, adjacent reference models and reviewed tabletop heights.
const recipes=[
  ['timber-chair','chair',['chair_A_wood'],6.4,'floor'],
  ['timber-stool','stool',['chair_stool_wood'],6,'floor'],
  ['single-bed','bed',['bed_single_A'],4.5,'floor'],
  ['panel-low','cabinet',['cabinet_medium'],5,'floor',{surfaces:tableTop(5,9,4)}],
  ['panel-tall','cabinet',['cabinet_medium'],5,'floor',{tiers:4}],
  ['bound-books','books',['book_set'],4,'top'],
  ['table-candles','candelabrum',['candle_triple'],3,'top'],
  ['small-cask','cask',['barrel_small'],2,'top'],
  ['oak-shelf','shelf',['shelf_large'],3/.449999,'wall',{surfaces:tableTop(3,12,2)}],
  ['long-table','table',['table_long'],5,'floor',{lateral:true,surfaces:tableTop(5,18,8)}],
  ['banded-trunk','chest',['chest','chest_lid'],4,'floor']
];
const readVector=(tokens,len)=>{
  const p=tokens.map(Number);
  check(p.length===len&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=64),'Bad OBJ vector');
  return p;
};
function parse(bytes) {
  check(Buffer.isBuffer(bytes)&&bytes.length&&bytes.length<=500000,'Bad OBJ input');
  const vs=[],uv=[],ns=[],tris=[];
  for(const row of bytes.toString('utf8').split(/\r?\n/)){
    const [op,...args]=row.trim().split(/\s+/);
    if(op===''||op.startsWith('#')||['mtllib','o','usemtl','s'].includes(op)) continue;
    if(op==='v') vs.push(readVector(args,3));
    else if(op==='vn') ns.push(readVector(args,3));
    else if(op==='vt') {
      const t=readVector(args,2);
      check(t.every(v=>v>=0&&v<=1),'Texture coordinate outside atlas');
      uv.push(t);
    } else if(op==='f'){
      check(args.length===3||args.length===4,'Unsupported OBJ face');
      const corners=args.map(x=>{
        check(/^[1-9]\d*\/[1-9]\d*\/[1-9]\d*$/.test(x),'Bad OBJ reference');
        const [v,t,n]=x.split('/').map(i=>Number(i)-1);
        check(vs[v]&&uv[t]&&ns[n],'Missing OBJ index');
        return [vs[v],uv[t]];
      });
      for(let i=2;i<corners.length;i++){
        const a=[corners[0],corners[i-1],corners[i]];
        const pts=a.map(c=>c[0]);
        check(Math.hypot(...normal(pts))>1e-10,'Degenerate OBJ face');
        tris.push({pts,tex:a.map(c=>c[1])});
      }
    }else throw new RangeError('Unsupported OBJ record');
  }
  check(tris.length>0&&tris.length<=8000,'Invalid OBJ size');
  return tris;
}
function sample(im,tex) {
  const [u,v]=[0,1].map(i=>tex.reduce((s,t)=>s+t[i],0)/3);
  const x=Math.min(im.width-1,Math.floor(im.width*u));
  const y=Math.min(im.height-1,Math.floor(im.height*(1-v)));
  const k=4*(y*im.width+x);
  check(im.data[k+3]===255,'Non-opaque source');
  return im.data.subarray(k,k+3).toString('hex');
}
// Cluster similar atlas shades at the model boundary. Keep a deterministic
// representative from the actual samples instead of creating arbitrary colors.
function simplify(faces) {
  const frequency=new Map();
  for (const f of faces) frequency.set(f.material,(frequency.get(f.material)||0)+1);
  const keys=[...frequency].sort(([a,n],[b,m])=>m-n||(a<b?-1:a>b?1:0));
  const chosen=[], remap=new Map();
  for (const [key] of keys) {
    const rgb=Array.from(Buffer.from(key.slice(4),'hex'));
    const match=chosen.find(c=>rgb.every((v,i)=>Math.abs(v-c.rgb[i])<=9));
    if (!match) chosen.push({key,rgb});
    remap.set(key,match?.key||key);
  }
  return faces.map(f=>({...f,material:remap.get(f.material)}));
}
function convert(archive) {
  const {PNG}=require('pngjs');
  const originals=admission.open(archive), textures=new Map(), raw=new Map();
  for(const [stem,{obj,png}] of originals){
    if(!textures.has(png)) textures.set(png,PNG.sync.read(png));
    const im=textures.get(png);
    const faces=parse(obj).map(({pts,tex})=>{
      // Local X reversal compensates the Y/Z swap. Winding is preserved.
      const points=pts.map(([x,y,z])=>[-x,z,y]);
      return {points,material:'rgb-'+sample(im,tex),kind:stem};
    });
    raw.set(stem,faces);
  }
  const models=recipes.map(([id,kind,inputs,scale,support,options={}])=>{
    const {tiers=1,lateral=false,surfaces=[]}=options;
    const colors={}, faces=[];
    // The trunk halves share an authored transform. Center only after joining.
    for(let tier=0;tier<tiers;tier++) for(const stem of inputs) {
      for(const f of raw.get(stem)){
        // The pinned cabinet uses discrete meshes for feet (0..0.2),
        // body (0.2..0.8) and crown (0.8..1). Repeat only the drawer
        // body, keeping a single base and cap and preserving drawer fronts.
        if(tiers>1){
          const z=f.points.map(v=>v[2]);
          if(tier>0 && Math.max(...z)<=.200001 && Math.min(...z)<.199999) continue;
          if(tier<tiers-1 && Math.min(...z)>=.799999 && Math.max(...z)>.800001) continue;
          // At section interfaces an internal flat cap must not survive.
          if(tier>0 && z.every(v=>Math.abs(v-.2)<1e-6)) continue;
          if(tier<tiers-1 && z.every(v=>Math.abs(v-.8)<1e-6)) continue;
        }
        colors[f.material]=f.material.slice(4);
        const points=f.points.map(([x,y,z])=>{
          const [u,v]=lateral?[-y,x]:[x,y];
          return [u*scale,v*scale,(z+tier*.6)*scale].map(round);
        });
        faces.push({...f,kind,points});
      }
    }
    const sources=inputs.map(stem=>{
      const {pack,revision,license,sources}=originals.get(stem).source;
      return {stem,pack,revision,license,files:sources.map(f=>[f.file,f.sha256])};
    });
    return shape({id,kind,support,surfaces,source:{type:'kaykit',sources,scale,tiers,lateral}},simplify(faces),colors);
  });
  models.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return {models,raw};
}
if(require.main===module){
  const {models}=convert(process.argv[2]);
  fs.writeFileSync(path.join(__dirname,'converted.json'),JSON.stringify({version:1,models})+'\n');
  console.log(models.map(m=>[m.id,m.size,m.geometry.triangles.length,Object.keys(m.geometry.colors).length]));
}
module.exports={parse,convert};

