'use strict';
// Run only against temporary copies. The real app, release and desktop stay untouched.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const project=path.join(__dirname,'..');
const patch=path.join(project,'evidence/production/spells/overnight/portraits/integration.patch');
const pkg='android/src/io/joey/briarwick';
function stage(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-thumb-'));
 const cleanup=()=>fs.rmSync(root,{recursive:true,force:true});
 try{
   for(const name of [pkg,'android/AndroidManifest.xml','game'])
     fs.cpSync(path.join(project,name),path.join(root,name),{recursive:true});
   const integrated=fs.readFileSync(path.join(root,'game/build.cjs'),'utf8').includes("'local-portraits'");
   if(!integrated)execFileSync('patch',['--batch','--forward','--fuzz=0','-p1','-i',patch],{cwd:root,stdio:'inherit'});
   return {root,pkg,cleanup};
 }catch(e){cleanup();throw e}
}
module.exports=stage;
