// No build: borrow the pinned public shell, fonts and meshes in a temp directory.
// Replace only the measured-board modules and apply the optional observer to copies.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {tower}=require('./square-handoff.cjs');
const pin=require('./pinned-android-html.cjs');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const board='game/board3d.js',ui='game/square-ui.js';
function fixture(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-tower-'));
 const clean=()=>fs.rmSync(dir,{force:true,recursive:true});
 try{
   let html=pin('0.35');
   const put=(start,end,content)=>{
     const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
     assert(a>=0&&b>a&&html.lastIndexOf(start)===a,start);
     html=html.slice(0,a)+content+html.slice(b);
   };
   const observer=read(board).includes('state.observePose')&&read(ui).includes('mini.pose(');
   fs.mkdirSync(path.join(dir,'game'));
   for(const f of [board,ui])fs.writeFileSync(path.join(dir,f),read(f));
   if(!observer)execFileSync('patch',['--batch','-p1','--fuzz=0','-i',path.join(root,'evidence/production/20/minimap35.patch')],{cwd:dir,stdio:'inherit',timeout:3000});
   const module=(start,source)=>put(start,'\n;\n',source);
   module('const Board3D=',fs.readFileSync(path.join(dir,board),'utf8'));
   module('const Square=',read('game/square.js'));
   module('const SquareSurface=',read('game/minimap.js')+'\n;\n'+fs.readFileSync(path.join(dir,ui),'utf8'));
   put('.sq-root{position:fixed;inset:0;','#areaRoot{',read('game/square.css'));
   html=html.replace('</style>\n</head>',()=>read('game/minimap.css')+'</style>\n</head>');
   assert(html.includes('.cm-root .cm-chart'));
   const file=path.join(dir,'ANDND-Play.html');
   fs.writeFileSync(file,html);
   return {url:pathToFileURL(file).href,dir,clean,observer};
 }catch(e){clean();throw e}
}
async function start(p){
 await p.evaluate(map=>{
   const host=document.getElementById('areaRoot');
   host.hidden=false;
   const saved=JSON.parse(sessionStorage.getItem('public-tower'));
   const state=saved?Square.validate(map,saved):Square.create(map,41,'wizard');
   window.towerChart=()=>Square.chart(map,SquareUI.current.state);
   SquareUI.mount(host,{map,state,dm:{read:()=>null,write:()=>false},
     close:()=>{host.hidden=true},save:s=>{
       sessionStorage.setItem('public-tower',JSON.stringify(s));
       return true;
     }});
 },tower(3));
 await p.waitForSelector('.cm-trigger');
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
module.exports={fixture,start};
if(require.main===module){
 const temp=fixture();
 try{
   // Both scripts read the temporary file. No release or app state is touched.
   for(const name of ['square-steady-ui','interior-controls']){
     execFileSync(process.execPath,[path.join(__dirname,name+'.cjs')],{
       cwd:temp.dir,stdio:'inherit',env:{...process.env,BELL_SHOTS:'',SQUARE_HTML:'',DM_HTML:''}});
   }
 }finally{temp.clean()}
}
