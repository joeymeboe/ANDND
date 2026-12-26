'use strict';
// Exercise the observers the page will actually receive. No app, worker,
// browser or saved campaign is started. The only package stand-in is this file.
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const {compare}=require('../tools/automation_checks/journey-compare.cjs');
const {watchGait}=require('../tools/automation_checks/journey-gait.cjs');
function inPage(fn,page){
  page.window=page;
  return vm.runInNewContext('('+fn.toString()+')',page);
}
function replies(bridge,flag){
  const received=[];
  const page={performance,roomJourney:{received:d=>received.push(d)},localStorage:{getItem:()=>true},sessionStorage:{},
    Worker:class {addEventListener(type,fn){this[type]=fn}}};
  inPage(bridge,page)('synthetic');
  const worker=new page.Worker('/house-worker.js'),send=data=>worker.message({data});
  const phase={id:1,resumeStage:[11,1,3,5,800]},save={saveState:true,play:'synthetic',status:{saving:true}},
    saved={...save,status:{saving:false,saveError:null,seq:2,pending:0}},retry={id:1,retry:true};
  // A background transfer retry may carry a reason but never a command
  // result. Local writer failures use status.saveError and must be sticky.
  for(const notice of [save,phase,saved,retry,{...retry,reason:undefined},
    {...retry,reason:'backup-receipt'},{...retry,reason:'LOCAL_STORAGE'}]){
    send(notice);
    A.equal(page.fixture[flag],false);A.equal(received.length,0);
  }
  if(flag==='fault')A.equal(page.fixture.status,saved.status);
  const value={stamp:'synthetic',revision:1};
  const reply={id:1,ok:true,status:{pending:1},proof:'synthetic',value};
  send(reply);
  A.equal(received.length,1);A.equal(received[0].value,value);
  const view=page.fixture.view;
  for(const saveError of ['LOCAL_QUOTA','LOCAL_STORAGE','LOCAL_READ']){
    for(const msg of [save,reply]){
      page.fixture[flag]=false;
      send({...msg,status:{...msg.status,saveError}});
      send(saved);send(retry);
      A.equal(page.fixture[flag],true,flag+' missed '+saveError);
      A.equal(received.length,1);A.equal(page.fixture.view,view);
    }
  }
  for(const bad of [null,undefined,false,[],{},'wrong',
    {id:1,ok:false,status:{}},{...phase,ok:false},{...save,ok:false},
    {...phase,ok:true},{...phase,id:'1'},{...phase,resumeStage:[11]},
    {...phase,resumeStage:[11,1,3,5,NaN]},{...phase,resumeStage:new Array(5)},
    {saveState:true},{...save,error:'failure'},{...save,play:''},{...save,play:undefined},
    {...save,status:null},{...save,status:[]},{...save,status:{saving:'yes'}},
    {...save,retry:true},{...save,ok:true},{...save,value},{...phase,value},
    {retry:true},{...retry,ok:false},{...retry,error:'failure'},{...retry,reason:1},
    {...retry,retry:'yes'},{...retry,value},{...reply,status:undefined},{...reply,value:null},
    {...reply,ok:false},{...reply,ok:'true'},{...reply,id:null},{...reply,error:'failure'}]){
    page.fixture[flag]=false;send(bad);
    A.equal(page.fixture[flag],true,flag+' accepted '+JSON.stringify(bad));
    A.equal(received.length,1);A.equal(page.fixture.view,view);
  }
  for(const type of ['error','messageerror']){
    page.fixture[flag]=false;worker[type]({});
    A.equal(page.fixture[flag],true);
  }
}
replies(require('./house42-play.cjs').bridge,'failed');
// The local-first file imports the pack and Playwright eagerly. Keep just
// the serializable observer, with all module loads disabled in this context.
const driver={module:{},process:{env:{}},require:()=>({})};
vm.runInNewContext(fs.readFileSync(require.resolve('./local-first-journey.cjs'),'utf8'),driver);
replies(driver.module.exports.bridge,'fault');

const calls=[],gaits=[];
class GL{
  getUniformLocation(p,name){return name==='absent'?null:{p,name}}
  uniform3fv(){}
  uniform1f(){}
  uniform4f(...args){calls.push([this,...args]);return 42}
}
const gl=new GL(),proto=GL.prototype,get=proto.getUniformLocation,write=proto.uniform4f;
function paint(){
  const gait=gl.getUniformLocation(1,'gait'),material=gl.getUniformLocation(2,'color');
  A.equal(gl.uniform4f(gait,1,.5,0,.1),42);
  gl.uniform4f(material,0,1,1,1);
  gl.uniform4f(gl.getUniformLocation(1,'absent'),0,0,0,0);
  A.deepEqual(calls.splice(0),[[gl,gait,1,.5,0,.1],[gl,material,0,1,1,1],[gl,null,0,0,0,0]]);
}
const reset=inPage(watchGait,{})(proto,(...v)=>gaits.push(v));
paint();reset();A.deepEqual(gaits,[[1,.5,0,.1]]);
A.equal(proto.uniform4f,write);A.equal(proto.getUniformLocation,get);
let pose;
class Context{drawImage(){} arc(){}}
class Canvas{matches(){return false}}
inPage(require('./room-journey.cjs').install,{WebGLRenderingContext:GL,HTMLCanvasElement:Canvas,
  CanvasRenderingContext2D:Context,performance,journeyTrace:{blit:p=>pose=p}})();
paint();
gl.uniform1f(gl.getUniformLocation(1,'base'),1);
const pen=new Context();pen.canvas={matches:()=>true};pen.drawImage(new Canvas());
A.deepEqual([pose.stride,pose.phase],[1,.5]);

async function comparison(){
 const bytes=fs.readFileSync(__filename),changed=Buffer.from(bytes);changed[0]^=1;
 await A.rejects(compare('-',bytes),/reference file/);
 const pin=b=>({bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});
 for(const [input,reason] of [[bytes,null],[bytes.subarray(0,31),'short-prefix'],[changed,'changed-bytes'],
   [changed.subarray(0,31),'different-length']]){
  const result=await compare(__filename,input);
  A.deepEqual(result,reason?{reason,expected:pin(bytes),observed:pin(input)}:null);
 }
 console.log('PASS two journey bridges, two named gait observers and four byte comparisons');
}
comparison().catch(e=>{console.error(e);process.exitCode=1});
