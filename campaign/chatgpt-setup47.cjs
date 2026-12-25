#!/usr/bin/env node
// Local desktop setup only. No request to a model is possible from this command.
'use strict';
const path=require('node:path');
const {storage}=require('./chatgpt-store47.cjs');
const {sessions,login}=require('./chatgpt-auth47.cjs');
const usage='https://chatgpt.com/settings/usage';
async function main([action='status',arg,...extra]){
  process.umask(0o077);
  const store=storage(path.resolve(__dirname,'../private')),session=sessions({store});
  if(action==='limits'&&!extra.length&&['on','off'].includes(arg)){
    const unlock=store.lock('session');
    try{
      const config=store.config();
      config.localLimits=arg==='on';
      store.save(config);
      console.log('ANDND local request limits '+arg+'. Attempt history preserved.');
    }finally{unlock()}
    return;
  }
  if(extra.length||arg!==undefined&&!/^[1-9][0-9]?$/.test(arg)||
      !['status','sign-in','add','sign-out'].includes(action)||arg&&['status','add'].includes(action))
    throw Error('Invalid command');
  const index=arg===undefined?undefined:Number(arg)-1;
  if(action==='status'){
    let c;
    try{c=store.config()}catch(e){if(e.code!=='ENOENT')throw e}
    console.log('ANDND · ChatGPT · '+session.status().state);
    c?.profiles.forEach((p,i)=>console.log((i===c.selected?'Selected · ':'')+'Connection '+(i+1)+' · '+p.mode));
    if(c){
      const log=store.attempts();
      const caps=require('./chatgpt47.cjs').limits(c);
      console.log('Local attempts reserved or used across all plays · '+log.rows.length);
      console.log('Local request limits · '+(caps?caps.play+' per campaign and '+caps.total+' total':'off'));
    }
    console.log('Manage usage · '+usage);
    console.log('Run node campaign/chatgpt-setup47.cjs sign-in to continue with ChatGPT.');
    console.log('Use sign-in NUMBER for a saved connection, add for a different account, or sign-out to disconnect.');
    return;
  }
  if(action==='sign-out'){
    const {revoked,cleared}=await session.signout(index);
    console.log('Local plan use disabled. Your ZeroTier connection and saves are unchanged.');
    if(!cleared)console.log('The keyring did not confirm removal. Unlock it and repeat sign-out.');
    if(!revoked)console.log('Remote revocation unconfirmed. Disconnect ANDND in ChatGPT settings.');
    return;
  }
  console.log('Continue with ChatGPT · ANDND');
  console.log('Select your own ChatGPT account and workspace in the browser. Only enable plan use for your own enrolled phone.');
  console.log('After approval, only sending a reviewed Ask the DM question uses your ChatGPT allowance. No API key fallback.');
  console.log('Manage usage · '+usage);
  const r=await login(session,action==='add'?-1:index);
  console.log('Connection '+r.number+' · '+(r.state==='ready'?'Using ChatGPT plan':'Signed in without plan permission. Sign in again to enable Ask the DM.'));
  if(r.welcome)console.log('Welcome. Open Ask the DM on the phone. You can review usage and adjust limits in ChatGPT Settings → Usage.');
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{
  console.error(e.state==='declined'?'Permission declined. Your previous connection is unchanged.':
    e.state==='timeout'?'Sign-in timed out. Start again when ready.':
    'Unable to complete setup. Check the account number, desktop browser, unlocked keyring and network connection. Run status to inspect the local connection.');
  process.exitCode=1;
});
