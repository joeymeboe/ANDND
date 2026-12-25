'use strict';
// Prepare a one-field unit change. The release coordinator must explicitly
// request a write. Never restart a service, publish an APK or touch a save.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto');
const {release,liveName}=require('../../mapmaking/v2/release/manage.cjs');
const unit='andnd-zerotier.service',file=path.resolve(__dirname,'../..',unit);
const installed=path.join(os.homedir(),'.config/systemd/user',unit);
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
function main(from,to,flag,...rest){
  check(!rest.length&&from&&to&&from!==to&&[undefined,'--write'].includes(flag),
    'Use FROM TO [--write]');
  if(flag==='--write')require('../../../tools/architecture_audit/guidance/gate.cjs').requireGate('select',{from,to});
  const current=release(from),target=release(to);
  const linked=fs.realpathSync(installed)===file;
  check(liveName()===from,'Check selected service unit');
  const stat=fs.lstatSync(file);
  check(stat.isFile()&&stat.uid===process.getuid()&&stat.nlink===1,'Check unit ownership');
  const before=fs.readFileSync(file,'utf8');
  // Some installations have a regular, byte-identical unit rather than a
  // link. Refuse local overrides or a link to any other target.
  if(!linked){
    const s=fs.lstatSync(installed);
    check(s.isFile()&&s.uid===process.getuid()&&s.nlink===1&&
      fs.readFileSync(installed,'utf8')===before,'Review installed unit differences');
  }
  const token=name=>' private/zerotier44/'+name+'/campaign/session-zero44.cjs';
  check(before.split(token(from)).length===2&&before.split('\n').filter(l=>l.startsWith('ExecStart=')).length===1,
    'Review the current start command');
  const after=before.replace(token(from),token(to));
  check(after.replace(token(to),token(from))===before,'Unexpected service changes');
  if(!flag)return {from,to,changed:false};
  for(const dir of [current,target]){
    const entry=path.join(dir,'campaign/session-zero44.cjs');
    check(fs.realpathSync(entry)===entry&&fs.lstatSync(entry).isFile()&&
      fs.readFileSync(entry,'utf8').includes("path.resolve(__dirname,'../../..')"),
      'Check desktop release and shared root');
  }
  // Re-check the signed selection immediately before replacement. Only the
  // executable path changes. Preserve the independent systemd file, if any.
  const places=linked?[file]:[file,installed];
  function replace(dest,expected,next){
    const st=fs.lstatSync(dest);
    check(st.isFile()&&st.nlink===1&&st.uid===process.getuid()&&
      fs.readFileSync(dest,'utf8')===expected,'Unit changed during review');
    const temp=dest+'.'+randomUUID()+'.tmp';
    try{
      fs.writeFileSync(temp,next,{flag:'wx',mode:st.mode&0o777,flush:true});
      check(fs.lstatSync(dest).ino===st.ino&&fs.readFileSync(dest,'utf8')===expected,'Unit changed during preparation');
      fs.renameSync(temp,dest);
    }finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
  }
  require('../../../tools/architecture_audit/guidance/gate.cjs').requireGate('select',{from,to});
  const written=[];
  try{
    for(const dest of places){replace(dest,before,after);written.push(dest)}
    check(liveName()===to&&fs.readFileSync(installed,'utf8')===after,'Unit installation mismatch');
  }catch(e){
    for(const dest of written.reverse())replace(dest,after,before);
    throw e;
  }
  return {from,to,changed:true};
}
if(require.main===module)console.log(JSON.stringify(main(...process.argv.slice(2))));
