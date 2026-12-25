// Fake issuer and simulated vault. Only a loopback callback may open a socket.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {generateKeyPairSync,sign,createHash}=require('node:crypto');
const {storage}=require('../campaign/chatgpt-store47.cjs');
const {sessions,login,issuer,direct,resource}=require('../campaign/chatgpt-auth47.cjs');
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const client='oaiapp_demo';
function fake(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-auth-')),store=storage(root);
  const db=new Map(),hits=[];
  const state={root,store,db,hits,time:Date.now(),locked:false,scope:'openid offline_access resource.invoke '+direct,claims:{}};
  const vault={
    async put(slot,value){assert(!state.locked);db.set(slot,structuredClone(value))},
    async get(slot){assert(!state.locked);return structuredClone(db.get(slot))},
    async clear(slot){assert(!state.locked);db.delete(slot)}
  };
  function id(){
    const secs=Math.floor(state.time/1000);
    const payload=encode({alg:'RS256',kid:'unit'})+'.'+encode({iss:issuer,aud:state.client,sub:'fake-subject',nonce:state.url.searchParams.get('nonce'),iat:secs,exp:secs+3600,...state.claims});
    return payload+'.'+sign('sha256',Buffer.from(payload),privateKey).toString('base64url')+(state.tamper?'AAA':'');
  }
  async function fetcher(url,{body}){
    hits.push(url);
    assert.equal(new URL(url).origin,issuer);
    if(url.endsWith('/openid-configuration'))return Response.json({issuer,authorization_endpoint:issuer+'/api/accounts/authorize',
      token_endpoint:issuer+'/api/accounts/oauth/token',jwks_uri:issuer+'/.well-known/jwks.json',revocation_endpoint:issuer+'/revoke'});
    if(url.endsWith('jwks.json'))return Response.json({keys:[{...publicKey.export({format:'jwk'}),kid:'unit'}]});
    if(url.endsWith('/revoke')){
      assert.equal(body.get('token_type_hint'),'refresh_token');
      return new Response('',{status:200});
    }
    assert.equal(url,issuer+'/api/accounts/oauth/token');
    assert.equal(body.get('client_id'),state.client);assert.equal(body.get('resource'),resource);
    const initial=body.get('grant_type')==='authorization_code';
    if(initial){
      assert.equal(body.get('redirect_uri'),state.url.searchParams.get('redirect_uri'));
      assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'),state.url.searchParams.get('code_challenge'));
    }else{
      assert.equal(body.get('grant_type'),'refresh_token');assert(!body.has('scope'));
      assert(body.get('refresh_token').startsWith('refresh_fixture_'));
      if(state.grantError)return Response.json({error:state.grantError},{status:400});
    }
    return Response.json({token_type:'Bearer',access_token:'access_fixture_'+hits.length,
      refresh_token:'refresh_fixture_'+hits.length,expires_in:3600,scope:state.scope,...(initial?{id_token:id()}:{})});
  }
  const options={store,vault,fetcher,now:()=>state.time},session=sessions(options);
  const start=(which,issued=client)=>{
    state.client=issued;
    const a=session.begin('http://127.0.0.1:30000/auth/callback',which);
    state.url=new URL(a.url);
    const params=new URLSearchParams({state:state.url.searchParams.get('state'),client_id:issued,code:'fixture'});
    return {...a,params};
  };
  return Object.assign(state,{options,session,start,cleanup:()=>fs.rmSync(root,{recursive:true,force:true})});
}
async function test(){
  const f=fake(),{session:s,start}=f;
  try{
    assert.equal(s.status().state,'signed-out');
    for(const test of ['denied','state','missing','duplicate']){
      const {params,finish}=start();
      if(test==='denied')params.set('error','access_denied');
      if(test==='state')params.set('state','wrong');
      if(test==='missing')params.delete('client_id');
      if(test==='duplicate')params.append('code','twice');
      await assert.rejects(finish(params));
    }
    assert.equal(f.hits.length,0);
    for(const claims of [{aud:'wrong'},{iss:'wrong'},{nonce:'wrong'},{exp:1},{azp:'other'},{sub:null}]){
      f.claims=claims;const a=start();await assert.rejects(a.finish(a.params));
    }
    f.claims={};f.tamper=true;const bad=start();await assert.rejects(bad.finish(bad.params));f.tamper=false;
    assert.equal(f.db.size,0);
    f.scope='openid';const a=start();
    assert.equal((await a.finish(a.params)).state,'identity');
    await assert.rejects(a.finish(a.params));await assert.rejects(s.access(s.status().binding));
    const b=start();
    assert.equal(f.url.searchParams.get('client_id'),client);assert(!f.url.searchParams.has('agent_name_hint'));
    assert.equal(f.url.searchParams.get('prompt'),'consent');
    f.scope+=' offline_access resource.invoke '+direct;
    b.params.delete('client_id');
    assert.equal((await b.finish(b.params)).welcome,true);
    const binding=s.status().binding,restart=sessions(f.options);
    assert.deepEqual(restart.status(),s.status());
    f.locked=true;await assert.rejects(restart.access(binding));f.locked=false;
    const token=await s.access(binding);
    f.time+=3600000;
    const n=f.hits.length;
    const [m1,m2]=await Promise.all([s.access(binding),s.access(binding)]);
    assert.equal(f.hits.length,n+1);assert.equal(m1,m2);assert.notEqual(m1,token);
    assert.equal(await restart.access(binding),m1);
    for(const fail of ['client','subject']){
      const d=start();
      if(fail==='client')d.params.set('client_id','other');else f.claims={sub:'different'};
      await assert.rejects(d.finish(d.params));assert.equal(s.status().binding,binding);
    }
    f.claims={};
    const e=start(-1,'oaiapp_demo2');
    assert.equal((await e.finish(e.params)).welcome,false);
    assert.equal(f.db.size,2);await assert.rejects(s.access(binding));
    f.time+=3600000;f.grantError='invalid_grant';
    await assert.rejects(s.access(s.status().binding));
    assert.equal(s.status().state,'sign-in-required');
    assert.equal(f.db.size,1);
    const prior=start(0);
    await prior.finish(prior.params);
    const old=s.status().binding;
    assert.deepEqual(await s.signout(),{revoked:true,cleared:true});
    assert.equal(f.db.size,0);await assert.rejects(restart.access(old));
    for(const p of ['registration','attempts']){
      const file=path.join(f.root,'chatgpt47',p);
      assert.equal(fs.statSync(file).mode&0o777,0o600);
      assert.doesNotMatch(fs.readFileSync(file,'utf8'),/refresh_fixture_|access_fixture_|fake-subject|id_token|eyJ/);
    }
    console.log('PASS issuer, PKCE, nonce, scope, refusal, replay, rotation, restart, locked vault, account binding, revocation and redaction');
  }finally{f.cleanup()}
  const g=fake();
  try{
    let url;
    const result=await login(g.session,undefined,async local=>{
      assert.equal(new URL(local).hostname,'127.0.0.1');
      const page=await (await fetch(local)).text();
      assert.match(page,/Continue with ChatGPT/);assert.equal(g.hits.length,0);
      const go=new URL(page.match(/action="(\/continue\/[0-9a-f]+)"/)[1],local);
      assert.equal((await fetch(go)).status,404);
      assert.equal((await fetch(go,{method:'POST',headers:{origin:'https://example.org'}})).status,404);
      const redirect=await fetch(go,{method:'POST',headers:{origin:go.origin},redirect:'manual'});
      assert.equal(redirect.status,303);
      g.url=new URL(redirect.headers.get('location'));g.client=client;
      assert.equal(g.url.searchParams.get('client_id'),'dynamic_agent_client');
      assert.equal(g.url.searchParams.get('agent_name_hint'),'ANDND');
      url=new URL(g.url.searchParams.get('redirect_uri'));
      assert.equal(url.origin,new URL(local).origin);
      url.search=new URLSearchParams({code:'ok',state:g.url.searchParams.get('state'),client_id:client});
      await fetch(url);
    },5000);
    assert.equal(result.state,'ready');
    await assert.rejects(fetch(url));
    console.log('PASS single-use HTTP loopback and closed listener · zero remote calls');
  }finally{g.cleanup()}
}
if(require.main===module)test().catch(e=>{console.error(e);process.exitCode=1});
module.exports={fake};
