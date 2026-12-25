// Reopen the same recovery route on the pinned public payload, substituting
// only the scoped map module and CSS. No build, assembled app or device.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const digest=data=>createHash('sha256').update(data).digest('hex');
const read=f=>fs.readFileSync(path.join(__dirname,'../game',f),'utf8');
let html=require('./pinned-android-html.cjs')('0.36');
console.log('Signed 0.36 public base',digest(html));
function swap(file,begin,stop){
 const i=html.indexOf(begin),j=html.indexOf(stop,i);
 assert(i>0&&j>i&&i===html.lastIndexOf(begin));
 html=html.slice(0,i)+read(file)+html.slice(j);
 console.log(file,digest(read(file)));
}
swap('minimap.css','/* The host owns its place in the HUD.','\n@font-face{font-family:Cinzel');
swap('minimap.js','// Read-only orthographic model of the player','\n;\n');
console.log('Isolated candidate',digest(html));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-hud-')),file=path.join(dir,'ANDND-Play.html');
try{
 fs.writeFileSync(file,html,{mode:0o600});
 for(const name of ['production-access26','square-steady-ui','interior-controls']){
   execFileSync(process.execPath,[path.join(__dirname,name+'.cjs'),file,'--move-restart'],{
     cwd:dir,stdio:'inherit',env:{...process.env,BELL_SHOTS:'',SQUARE_HTML:'',DM_HTML:''}});
 }
}finally{fs.rmSync(dir,{recursive:true,force:true})}
