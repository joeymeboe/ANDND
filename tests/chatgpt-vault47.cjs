// Explicit desktop check. Only a fresh disposable entry in the ANDND namespace.
'use strict';
const {random,keyring}=require('../campaign/chatgpt-store47.cjs');
async function check(){
  const slot=random(),dummy={marker:random()};
  try{
    await keyring.put(slot,dummy);
    if((await keyring.get(slot)).marker!==dummy.marker)throw Error('Dummy entry mismatch');
  }finally{await keyring.clear(slot)}
  console.log('PASS temporary ANDND keyring entry stored, recovered and removed');
}
if(require.main===module)check().catch(()=>{console.error('Temporary desktop keyring check failed');process.exitCode=1});
