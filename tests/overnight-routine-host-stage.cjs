'use strict';
// Apply just the coordinator-review patch in memory in a dedicated test
// process. No checkout write, service, enrollment or sign-in.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const here=path.resolve(__dirname,'..');
module.exports=function stage(){
  const files=['dm-house43','dm-reasoning/answer','ask-dm47','dm-reasoning/evidence-core',
    'session-desktop40','session-zero44'].map(n=>'campaign/'+n+'.cjs');
  if(fs.readFileSync(path.join(here,files[0]),'utf8').includes('function routine(state)'))return;
  const patch=fs.readFileSync(path.join(here,'evidence/production/spells/overnight/routine-host/host.patch'),'utf8');
  for(const name of files){
    const filename=path.join(here,name),m=new Module(filename,module);
    let text=fs.readFileSync(filename,'utf8'),offset=0;
    const section=patch.split(/^--- a\//m).find(s=>s.startsWith(name+'\n+++ b/'+name+'\n'));
    for(const body of section.split(/^@@ .*?@@\n/m).slice(1)){
      const lines=body.match(/[^\n]*\n/g);
      const extract=skip=>lines.filter(s=>s[0]!==skip).map(s=>s.slice(1)).join('');
      const before=extract('+'),after=extract('-'),at=text.indexOf(before,offset);
      if(at<0||text.indexOf(before,at+1)>=0)throw Error('Rebase host patch for '+name);
      text=text.slice(0,at)+after+text.slice(at+before.length);
      offset=at+after.length;
    }
    m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));
    require.cache[filename]=m;
    m._compile(text,filename);
    m.loaded=true;
  }
};
