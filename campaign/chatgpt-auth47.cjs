// Public OAuth client for a personal local installation. No API key dependencies.
'use strict';
const {createHash,randomBytes,verify,createPublicKey}=require('node:crypto');
const http=require('node:http');
const {spawn}=require('node:child_process');
const {check,clientId,random,sha,keyring}=require('./chatgpt-store47.cjs');
const issuer='https://auth.openai.com',resource='https://api.openai.com/v1';
const auth=issuer+'/api/accounts/authorize',endpoint=issuer+'/api/accounts/oauth/token';
const direct='chatgpt.tokens.use.direct',scope='openid profile email offline_access resource.invoke '+direct;
const fresh=()=>randomBytes(32).toString('base64url');
const sane=s=>typeof s==='string'&&s.length>0&&s.length<=32768&&!/[\s\x00-\x1f]/u.test(s);
const form=values=>({method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(values)});
const terminal=new Set(['invalid_grant','invalid_refresh_token','token_expired','refresh_token_expired','refresh_token_invalidated','refresh_token_reused']);
function fault(state){return Object.assign(Error('ChatGPT connection failed'),{state})}
async function json(res,max=131072){
  let length=0;
  const parts=[];
  for await(const part of res.body){
    length+=part.length;check(length<=max);parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
function request(url,options){
  return fetch(url,{...options,redirect:'error',credentials:'omit',cache:'no-store'});
}
async function metadata(fetcher,signal){
  const response=await fetcher(issuer+'/.well-known/openid-configuration',{signal});
  check(response.status===200);
  const data=await json(response);
  check(data.issuer===issuer&&data.jwks_uri===issuer+'/.well-known/jwks.json'&&
    data.authorization_endpoint===auth&&data.token_endpoint===endpoint);
  return data;
}
async function identity(id,client,nonce,fetcher,signal,now){
  check(sane(id));
  const chunks=id.split('.');
  check(chunks.length===3&&chunks.every(x=>/^[A-Za-z0-9_-]+$/.test(x)));
  const decode=s=>JSON.parse(Buffer.from(s,'base64url').toString('utf8'));
  const header=decode(chunks[0]);
  check(sane(header.kid)&&!header.crit&&['RS256','ES256'].includes(header.alg));
  const info=await metadata(fetcher,signal);
  const res=await fetcher(info.jwks_uri,{signal});
  check(res.status===200);
  const keys=(await json(res)).keys.filter(x=>x.kid===header.kid&&(!x.use||x.use==='sig')&&(!x.alg||x.alg===header.alg));
  check(keys.length===1);
  const key=createPublicKey({key:keys[0],format:'jwk'}),ec=header.alg==='ES256';
  check(ec?key.asymmetricKeyType==='ec'&&keys[0].crv==='P-256':
    key.asymmetricKeyType==='rsa'&&key.asymmetricKeyDetails.modulusLength>=2048);
  check(verify('sha256',Buffer.from(chunks[0]+'.'+chunks[1]),ec?{key,dsaEncoding:'ieee-p1363'}:key,Buffer.from(chunks[2],'base64url')));
  const claims=decode(chunks[1]),time=now()/1000;
  const aud=Array.isArray(claims.aud)?claims.aud:[claims.aud];
  check(claims.iss===issuer&&aud.includes(client)&&
    (aud.length===1&&claims.azp===undefined||claims.azp===client)&&sane(claims.sub));
  check(Number.isSafeInteger(claims.exp)&&claims.exp>time&&Number.isSafeInteger(claims.iat)&&claims.iat<=time+60);
  check(claims.nbf===undefined||Number.isSafeInteger(claims.nbf)&&claims.nbf<=time+60);
  if(nonce!==undefined)check(claims.nonce===nonce);
  return sha(JSON.stringify([issuer,claims.sub]));
}
function tokens(data,previous,now){
  const granted=data.scope??previous?.scope;
  check(typeof granted==='string'&&sane(data.access_token)&&/^Bearer$/i.test(data.token_type)&&
    Number.isSafeInteger(data.expires_in)&&data.expires_in>0&&data.expires_in<=86400);
  const enabled=granted.split(/\s+/).includes(direct);
  const refresh=data.refresh_token;
  check(!enabled||sane(refresh)&&refresh!==previous?.refresh);
  const id=data.id_token??previous?.id;
  check(sane(id));
  return {access:data.access_token,refresh:refresh||null,id,scope:granted,expires:now()+data.expires_in*1000};
}
async function grant(fetcher,params,signal){
  const response=await fetcher(endpoint,{...form({...params,resource}),signal});
  const data=await json(response);
  if(response.status!==200){
    if(terminal.has(data.error?.code??data.error))throw fault('sign-in-required');
    throw fault('unavailable');
  }
  return data;
}

function sessions({store,vault=keyring,fetcher=request,now=Date.now}){
  const enabled=t=>typeof t.scope==='string'&&t.scope.split(/\s+/).includes(direct);
  function status(){
    try{
      const c=store.config(),p=c.profiles[c.selected];
      const state=!p||p.mode==='signed-out'?'signed-out':p.mode==='ready'?'ready':'sign-in-required';
      return {state,binding:c.binding};
    }catch(err){return {state:err.code==='ENOENT'?'signed-out':'unavailable',binding:''}}
  }
  // Registration is provisional until the browser response has been validated.
  function begin(redirect,choice){
    const c=store.initialize();
    const index=choice??c.selected;
    check(index===-1||Number.isInteger(index)&&index>=0&&index<c.profiles.length);
    const prior=c.profiles[index],state=fresh(),nonce=fresh(),verifier=fresh();
    const query=new URLSearchParams({client_id:prior?.client??'dynamic_agent_client',
      ...(prior?{}:{agent_name_hint:'ANDND'}),ext_agent_host_id:c.host,
      response_type:'code',redirect_uri:redirect,scope,resource,state,nonce,
      code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')});
    if(prior?.mode==='identity')query.set('prompt','consent');
    let used=false;
    async function finish(params){
      check(!used);used=true;
      for(const k of ['code','state','client_id','error'])check(params.getAll(k).length<=1);
      check(params.get('state')===state);
      if(params.has('error'))throw fault('declined');
      const code=params.get('code'),client=params.get('client_id')??prior?.client;
      check(sane(code)&&clientId(client)&&(!prior||client===prior.client));
      check(prior||c.profiles.length<16&&!c.profiles.some(p=>p.client===client));
      const unlock=store.lock('session');
      try{
        const latest=store.config();
        check(latest.binding===c.binding);
        c.localLimits=latest.localLimits;
        const signal=AbortSignal.timeout(25000);
        const data=await grant(fetcher,{grant_type:'authorization_code',client_id:client,code,
          code_verifier:verifier,redirect_uri:redirect},signal);
        const subject=await identity(data.id_token,client,nonce,fetcher,signal,now);
        check(!prior||prior.subject===subject);
        const secret=tokens(data,undefined,now);
        const mode=enabled(secret)?'ready':'identity';
        const slot=random(),selected=prior?index:c.profiles.length;
        const welcome=mode==='ready'&&!c.welcomed;
        const profile={client,subject,slot,mode};
        await vault.put(slot,{...secret,client,subject});
        try{
          c.profiles[selected]=profile;
          c.selected=selected;c.binding=random();c.welcomed||=welcome;
          store.save(c);
        }catch(err){await vault.clear(slot).catch(()=>{});throw err}
        if(prior&&prior.mode!=='signed-out')await vault.clear(prior.slot).catch(()=>{});
        return {state:mode,number:selected+1,welcome};
      }finally{unlock()}
    }
    return {url:auth+'?'+query,finish};
  }
  async function invalidate(binding){
    const unlock=store.lock('session');
    try{
      const c=store.config(),p=c.profiles[c.selected];
      if(c.binding===binding&&p?.mode==='ready'){
        p.mode='expired';c.binding=random();store.save(c);
        await vault.clear(p.slot).catch(()=>{});
      }
    }finally{unlock()}
  }
  const pending=new Map();
  async function issue(binding){
    const unlock=store.lock('session');
    try{
      const c=store.config(),p=c.profiles[c.selected];
      check(binding===c.binding&&p?.mode==='ready');
      const t=await vault.get(p.slot);
      check(t.client===p.client&&t.subject===p.subject&&enabled(t)&&sane(t.access)&&sane(t.refresh)&&Number.isSafeInteger(t.expires));
      if(t.expires>now()+60000)return t.access;
      const signal=AbortSignal.timeout(18000);
      let data;
      try{data=await grant(fetcher,{grant_type:'refresh_token',client_id:p.client,refresh_token:t.refresh},signal)}
      catch(e){
        if(e.state==='sign-in-required'){
          p.mode='expired';c.binding=random();store.save(c);
          await vault.clear(p.slot).catch(()=>{});
        }
        throw e;
      }
      if(data.id_token!==undefined)check(await identity(data.id_token,p.client,undefined,fetcher,signal,now)===p.subject);
      const next=tokens(data,t,now);
      await vault.put(p.slot,{...next,client:p.client,subject:p.subject});
      if(!enabled(next)){
        p.mode='identity';c.binding=random();store.save(c);
        throw fault('sign-in-required');
      }
      return next.access;
    }finally{unlock()}
  }
  function access(binding){
    if(!pending.has(binding))pending.set(binding,issue(binding).finally(()=>pending.delete(binding)));
    return pending.get(binding);
  }
  async function signout(index){
    const unlock=store.lock('session');
    try{
      const c=store.config();
      index??=c.selected;
      const p=c.profiles[index];check(p);
      // Disable new work first. The host drops any cached result under the old binding.
      p.mode='signed-out';c.binding=random();store.save(c);
      let revoked=false,cleared=false;
      try{
        const t=await vault.get(p.slot);
        check(t.client===p.client&&t.subject===p.subject);
        if(sane(t.refresh)){
          const signal=AbortSignal.timeout(12000);
          const url=new URL((await metadata(fetcher,signal)).revocation_endpoint);
          check(url.origin===issuer&&url.protocol==='https:'&&!url.username&&!url.password);
          const reply=await fetcher(url.href,{...form({client_id:p.client,token:t.refresh,token_type_hint:'refresh_token'}),signal});
          revoked=reply.status===200;await reply.body?.cancel();
        }else revoked=true;
      }catch{}
      try{await vault.clear(p.slot);cleared=true}catch{}
      return {revoked,cleared};
    }finally{unlock()}
  }
  return {status,begin,access,signout,invalidate};
}

// Launch a short-lived local page so no authorization URL, verifier or token is
// passed to a shell. The only public navigation is the system browser's redirect.
function openBrowser(url){
  const child=spawn('/usr/bin/xdg-open',[url],{stdio:'ignore'});
  return new Promise((ok,fail)=>{
    child.once('error',fail);
    child.once('exit',code=>code===0?ok():fail(Error('Browser unavailable')));
  });
}
function setupPage(res,title,copy,body='',code=200){
  res.writeHead(code,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});
  // Only fixed local text and a random form path enter this page. Never render
  // callback parameters, account identifiers, authorization URLs or errors.
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>ANDND · Ask the DM</title>
    <style>
    *{box-sizing:border-box}body{background:#071621;color:#e6eff2;margin:0;display:grid;min-height:100dvh;place-items:center;font:17px/1.55 system-ui}
    main{max-width:33rem;margin:1.2rem;padding:clamp(1.25rem,5vw,2.3rem);background:#0e2634;border:1px solid #726750;border-radius:18px}
    small{color:#a6dfda;font-weight:650;letter-spacing:.12em}h1{color:#ffde9f;font:2rem/1.2 Georgia,serif;margin:1rem 0}
    a{color:#a6dfda}button{font:600 1rem system-ui;color:#121212;background:#fff;border:0;border-radius:28px;padding:14px 22px;cursor:pointer}
    form{margin:1.5rem 0}p:last-child{margin-bottom:0}</style>
    <main><small>ANDND · ASK THE DM</small><h1>${title}</h1><p>${copy}</p>${body}
    <p><a href="https://chatgpt.com/settings/usage" rel="noreferrer" target="_blank">Manage usage in ChatGPT</a></p></main></html>`);
}
function login(session,selection,launch=openBrowser,timeout=600000){
  return new Promise((resolve,reject)=>{
    let origin,attempt,taken=false,started=false;
    const start='/start/'+random(),proceed='/continue/'+random();
    const server=http.createServer({maxHeaderSize:16384,requestTimeout:8000},async(req,res)=>{
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Referrer-Policy','no-referrer');
      res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
      res.setHeader('X-Content-Type-Options','nosniff');
      res.setHeader('Connection','close');
      res.setHeader('Content-Type','text/plain; charset=utf-8');
      const rejectRequest=()=>{res.writeHead(404);res.end('Unavailable')};
      if(!origin||taken||'http://'+req.headers.host!==origin||
        !req.url.startsWith('/')||req.url.startsWith('//'))return rejectRequest();
      let url;
      try{url=new URL(req.url,origin)}catch{return rejectRequest()}
      if(url.origin!==origin)return rejectRequest();
      if(!started&&req.method==='GET'&&url.pathname===start){
        return setupPage(res,'Connect your desktop',
          'Use your ChatGPT plan for questions you review and send from your own phone. Choose your own account and workspace in the next step.',
          '<p>Only this computer keeps the sign-in. Your game stays playable if you close this page.</p>'+
          '<p>Each question can use your ChatGPT plan allowance. There is no paid API fallback.</p>'+
          '<form method="post" action="'+proceed+'"><button>Continue with ChatGPT</button></form>');
      }
      if(!started&&req.method==='POST'&&url.pathname===proceed&&req.headers.origin===origin){
        try{attempt=session.begin(origin+'/auth/callback',selection)}catch(e){
          setupPage(res,'Setup unavailable','Check your selected connection and desktop storage. No request was sent.','',400);
          fail(e);return;
        }
        started=true;
        res.writeHead(303,{Location:attempt.url});res.end();return;
      }
      if(!started||req.method!=='GET'||url.pathname!=='/auth/callback')return rejectRequest();
      taken=true;clearTimeout(timer);server.close();
      try{
        const result=await attempt.finish(url.searchParams);
        if(result.state==='ready')setupPage(res,result.welcome?'Welcome to Ask the DM':'Desktop connected',
          'Using ChatGPT plan · Connection '+result.number+
          '. Open a campaign on your phone and tap Ask the DM. Review a question and its details before sending. You can adjust limits in ChatGPT Settings → Usage.');
        else setupPage(res,'Plan use is off','You signed in without granting plan use. You can keep playing or sign in again from the desktop.');
        resolve(result);
      }catch(e){
        setupPage(res,'Connection incomplete',e.state==='declined'?'Permission declined. Your existing setup is unchanged.':
          'Check the desktop keyring and your ChatGPT connection. Your game remains available.','',400);
        reject(e);
      }
    });
    function fail(e){
      if(taken)return;
      taken=true;clearTimeout(timer);server.close();server.closeAllConnections();reject(e);
    }
    const timer=setTimeout(()=>fail(fault('timeout')),timeout);
    server.on('error',fail);
    server.listen(0,'127.0.0.1',()=>{
      try{
        origin='http://127.0.0.1:'+server.address().port;
        Promise.resolve(launch(origin+start)).catch(fail);
      }catch(e){fail(e)}
    });
  });
}
module.exports={sessions,login,request,json,check,resource,issuer,direct,fault};
