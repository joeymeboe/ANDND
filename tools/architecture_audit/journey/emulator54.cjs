'use strict';
// Empty emulator home, no device enumeration or adb invocation.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const sdk=path.resolve(__dirname,'../../../private/phone/sdk');
const tools=['emulator/emulator','cmdline-tools/latest/bin/avdmanager','platform-tools/adb','system-images/android-35/google_apis/x86_64/system.img'];
const available=Object.fromEntries(tools.map(t=>[t,fs.existsSync(path.join(sdk,t))]));
const home=fs.mkdtempSync('/tmp/andnd-avd-check-');
try{
 const env={PATH:'/usr/bin:/bin',HOME:home,ANDROID_HOME:sdk,ANDROID_USER_HOME:home,ANDROID_EMULATOR_HOME:home,ANDROID_AVD_HOME:home,TMPDIR:home};
 const result=cp.spawnSync(path.join(sdk,tools[0]),['-accel-check'],{cwd:home,env,timeout:12000,encoding:'utf8'});
 const kvm=fs.existsSync('/dev/kvm'),status=result.status;
 const missing=!kvm&&status===8&&result.stdout.includes('/dev/kvm is not found');
 const usable=Object.values(available).every(Boolean)&&kvm&&status===0&&!result.error;
 console.log(JSON.stringify({available,kvm,status,usable,missing,deviceContact:false,profile:'temporary empty'}));
}finally{fs.rmSync(home,{recursive:true,force:true})}
