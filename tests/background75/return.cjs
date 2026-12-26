'use strict';
// Inert owner harness. Only the new functions in the reviewed delta enter
// the context. No existing game, replay routine, save or network is loaded.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const crypto = require('node:crypto');
const base = 'evidence/production/background75/r2/owners.';
const patch = fs.readFileSync(base+'patch','utf8');
assert.equal(crypto.createHash('sha256').update(patch).digest('hex'),
    JSON.parse(fs.readFileSync(base+'json')).patch);
const lines = patch.split('\n');
function added(start,end) {
    const first = lines.findIndex(line=>line==='+'+start);
    assert.ok(first>=0,start);
    const last = lines.indexOf('+'+end,first+1);
    assert.ok(last>first);
    return lines.slice(first,last+1).map(line=>{
        assert.equal(line[0],'+');
        return line.slice(1);
    }).join('\n');
}
const source = [
    added(' let pendingReturn=null;', ' }'),
    added(' async function verifyReturn(m){',' }'),
    added(' async function currentResume(play,view){',' }'),
    added(' function resumeDisplay(signal,wanted){',' }'),
    added(' window.andndZeroReply=(id,raw)=>{',' };'),
    'function visibility(){',added('   if(document.hidden){','   }'),'}'
].join('\n');

(async()=>{
    const play='sample', view={actor:'seat',revision:2,stamp:'pin'};
    const retained={id:8,play,view}, disk={before:'two',a:'two',b:'two'};
    const h={disk,text:'two',status:{ready:true},outbox:['keep']};
    const document=new EventTarget(), shown=retained, stack=[];
    let read=0, change=()=>{}, copies={a:'two',b:'two'};
    const ctx={
        document, window:{}, retained, shown, runtime:{}, heads:new Map([[play,h]]),
        receiving:new Map(),local:()=>true,writing:()=>false,conflict:()=>false,broken:false,
        journal:async(...args)=>{assert.deepEqual(args,[play]);read++;change();return copies},
        call:(op,m)=>{assert.equal(op,'verify-return');return ctx.verifyReturn(m)},
        resumeProgress:(...row)=>stack.push(row),clearTimeout(){},timer:0,refresh(){},
        bridge:{reading:id=>id==='read'}
    };
    vm.runInNewContext("'use strict';\n"+source,ctx,{codeGeneration:{strings:false,wasm:false}});
    const take=()=>ctx.currentResume(play,view);
    ctx.rememberReturn(shown,h);
    assert.equal(await take(),true);
    assert.equal(await take(),false);
    assert.equal(read,1);
    for(const unsafe of [{dirty:true},{error:'storage'},{receipt:true},{selecting:true}]){
        ctx.rememberReturn(shown,h);
        Object.assign(h,unsafe);
        assert.equal(await take(),false);
        for(const field of Object.keys(unsafe))delete h[field];
    }
    assert.equal(read,1);
    ctx.rememberReturn(shown,h);
    copies.b='different';
    assert.equal(await take(),false);
    copies.b='two';
    ctx.rememberReturn(shown,h);
    change=()=>{h.text='newer'};
    assert.equal(await take(),false);
    assert.deepEqual(h.outbox,['keep']);
    assert.equal(h.text,'newer');
    const hide=value=>{document.hidden=value;document.dispatchEvent(new Event('visibilitychange'))};
    const controller=new AbortController(), modal=ctx.resumeDisplay(controller.signal,()=>true);
    hide(true);
    modal.progress(11,1,6);modal.progress(11,4,6);modal.progress(21);
    assert.deepEqual(stack,[]);
    hide(false);
    assert.deepEqual(stack,[[11,4,6]]);
    hide(true);
    modal.progress(11,6,6);
    const done=modal.finish();
    assert.ok(done&&modal.away);
    hide(false);await done;
    assert.deepEqual(stack,[[11,4,6]]);
    const abandon=ctx.resumeDisplay(controller.signal,()=>true);
    hide(true);abandon.progress(7);controller.abort();hide(false);
    assert.equal(stack.length,1);
    let result;
    ctx.flight={id:'read',hold:r=>ctx.flight.held=r,finish:r=>{result=r;ctx.flight=null},
        cancel:()=>assert.fail('cancelled an authorized read')};
    hide(true);ctx.visibility();
    ctx.window.andndZeroReply('stale','wrong');
    assert.equal(ctx.flight.held,undefined);
    ctx.window.andndZeroReply('read','data');
    assert.equal(result,undefined);
    hide(false);ctx.visibility();
    assert.equal(result,'data');
    ctx.flight={id:'command',cancel:()=>{ctx.flight=null}};
    hide(true);ctx.visibility();assert.equal(ctx.flight,null);
    console.log('PASS one return, changed copies, dirty/error/receipt/conflict, concurrent head, unsent suffix, hidden cover, Back, deferred read');
})().catch(error=>{console.error(error);process.exitCode=1});
