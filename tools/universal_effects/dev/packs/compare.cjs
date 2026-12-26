'use strict';
const {chromium}=require('playwright'),fs=require('node:fs');
const root='https://effects-pack.dev74.invalid/';
const scripts=new Map(['runtime.js','exercise.js'].map(k=>[root+k,fs.readFileSync(k)]));
const input=JSON.parse(fs.readFileSync('packs.json','utf8'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[2],headless:true,
   args:['--disable-background-networking','--disable-component-update','--no-first-run']});
 try{
   const context=await browser.newContext({serviceWorkers:'block',offline:true});
   await context.route('**/*',r=>{
     const url=r.request().url();
     if(url===root)return r.fulfill({contentType:'text/html',body:'<!doctype html><script src="runtime.js"></script><script src="exercise.js"></script>'});
     if(scripts.has(url))return r.fulfill({contentType:'text/javascript',body:scripts.get(url)});
     return r.abort();
   });
   const page=await context.newPage();
   await page.goto(root);
   const result=await page.evaluate(arg=>exercise74(arg),input);
   process.stdout.write(JSON.stringify(result));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
