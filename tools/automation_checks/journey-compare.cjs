'use strict';
// For the disposable package launcher, with pipefail enabled:
// unzip -p "$fixture" "assets/$name" | node tools/automation_checks/journey-compare.cjs "$assets/$name"
// Keep cmp as the mandatory byte check. Buffer one entry so an early mismatch
// never shortens the read or requires another extraction to diagnose.
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {buffer}=require('node:stream/consumers');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const fingerprint=data=>({bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});

async function compare(expectedPath,observed){
  // A second "-" would ask cmp to compare stdin with itself.
  if(!expectedPath||expectedPath==='-'||!Buffer.isBuffer(observed))throw Error('Expected a reference file and raw fixture bytes');
  const check=spawn('cmp',['-s','--','-',expectedPath],{stdio:['pipe','ignore','ignore']});
  // cmp may close its input at the first different byte. Only a clean
  // completion and an uninterrupted write can establish equality.
  let writeFailed=false;
  check.stdin.on('error',()=>{writeFailed=true});
  check.stdin.end(observed);
  const [status]=await once(check,'close');
  if(status===0&&!writeFailed)return null;
  const expected=readFileSync(expectedPath);
  const prefix=observed.length<expected.length&&observed.equals(expected.subarray(0,observed.length));
  const reason=status!==1?'comparison-failed':prefix?'short-prefix':
    observed.length===expected.length?'changed-bytes':'different-length';
  return {reason,expected:fingerprint(expected),observed:fingerprint(observed)};
}
module.exports={compare};
if(require.main===module)(async()=>{
  try{
    if(process.argv.length!==3)throw Error();
    const refusal=await compare(process.argv[2],await buffer(process.stdin));
    if(refusal){
      console.error(JSON.stringify(refusal));
      process.exitCode=refusal.reason==='comparison-failed'?2:1;
    }
  }catch{
    console.error('Fixture comparison unavailable');
    process.exitCode=2;
  }
})();
