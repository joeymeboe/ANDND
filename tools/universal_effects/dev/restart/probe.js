// Runs only inside a separate Android instrumentation APK on a fresh AVD.
// The worker is the sole writer. A bounded read transaction can delay a write.
async function probe(config) {
  'use strict';
  const {phase, seat, recipient, width}=config;
  const find = s => document.querySelector(s);
  const sleep = ms => new Promise(r => setTimeout(r,ms));
  const check = (ok,msg) => { if (!ok) throw Error(msg); };
  async function wait(f,msg,ms=14000) {
    const end=performance.now()+ms;
    while (!await f()) {
      check(performance.now()<end,msg);
      await sleep(50);
    }
  }
  const button=(key,scope='')=>scope+' [data-do="'+key+'"]';
  async function click(s) {
    const visible=()=>find(s)?.getClientRects().length && !find(s).disabled;
    await wait(visible,'No usable '+s);
    find(s).click();
  }
  const hit = (key,scope) => click(button(key,scope));
  const serial = () => Number(find('#table').dataset.serial);
  const place = () => find('#table').dataset.place;
  async function act(key,scope) {
    const n=serial();
    await hit(key,scope);
    await wait(()=>serial()===n+1,'Uncommitted '+key,key.startsWith('use/')?85000:14000);
  }
  async function use(id) {
    await hit('places');
    await act('use/'+id,'#panel');
  }
  async function go(dest) {
    const id=map.links.find(l=>l.from===place() && l.to===dest)?.id;
    check(id,'Missing link '+dest);
    await use(id);
    check(place()===dest,'Wrong destination');
  }
  async function set(s,value) {
    await wait(()=>find(s)?.getClientRects().length,'Missing '+s);
    const e=find(s);
    if (e.value===value) return;
    e.value=value;
    check(e.value===value,'Invalid option '+s);
    e.dispatchEvent(new Event('input',{bubbles:true}));
    e.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const who=k=>k===seat?'Iris':'Rowan';
  async function create() {
    if (find('[data-area=create]')) await click('[data-area=create]');
    else { await hit('more'); await hit('new'); }
    await click(seat==='hero'?'#session-mystic':'#session-fighter');
    for(const k of ['hero','ally']){
      if(k==='ally')await click('#session-switch-ally');
      await set('#session-class',k===seat?'mystic':'fighter');
      await set('#session-name',who(k));
      if(k===seat){
        await set('#session-pick-mystic-order-0','avatar');
        await set('#session-pick-mystic-disciplines-0','psionic-restoration');
        check(find('#session-panel').innerText.includes('Order grant · Mantle of Pride'),'No grant');
      }else{
        await click('#session-tab-scores');
        await set('#session-base-str','15');
        await click('#session-done');
      }
    }
    await click('#session-preview');
    await click('#session-start');
    await wait(()=>serial()===0&&!find('#table').hidden,'Party did not start');
    if(seat==='ally'){ await hit('more'); await act('control'); }
    if(phase==='walking')return;
    await act('use/'+map.entrance,'#markers');
    await go('foyer');
  }
  const observations=[];
  async function quote(n) {
    await hit('power');
    await hit('price/price.p'+n);
    check(find('#result').textContent.includes('Choose a target for '+6*n+' temporary HP.'),'Wrong preview');
  }
  async function compareOffer() {
    const start=serial(),loc=place();
    await quote(2);
    await hit('roster');
    const recipients=[...document.querySelectorAll('#panel [data-do^="target/"]')].map(b=>b.dataset.do).sort();
    check(recipients.includes('target/'+recipient),'Legal recipient missing at '+loc);
    await hit('back','#panel');await hit('clear');
    check(serial()===start,'Preview changed state');
    observations.push({preview:loc,targets:recipients,price:2,temporary:12});
  }
  async function charge(n,way='panel') {
    await quote(n);
    if(way==='figure'){
      // Use the ordinary saved camera and actual grid location to tap the figure.
      const {s}=await read('local',id), b=find('#board').getBoundingClientRect();
      const lens=JSON.parse(localStorage.getItem('dev74.camera.'+id)).lens;
      const [tx,ty,tz]=lens.target,[x,y]=s.positions[recipient];
      const dx=x+.5-tx,dy=y+.5-ty,h=.75-tz;
      const a=Math.cos(lens.yaw),c=Math.sin(lens.yaw);
      const fx=b.left+b.width/2+(a*dx+c*dy)*lens.scale;
      const fy=b.top+b.height/2-((c*dx-a*dy)*Math.sin(lens.tilt)+h*Math.cos(lens.tilt))*lens.scale;
      check(document.elementFromPoint(fx,fy)===find('#board'),'Figure obstructed');
      const start=serial();
      window.__tap74={u:fx/innerWidth,v:fy/innerHeight};
      await wait(()=>serial()===start+1,'Native figure tap did not select');
    }else if(way==='label'){
      await act('target/'+recipient,'#markers');
    }else{
      await hit('roster');
      await act('target/'+recipient,'#panel');
    }
    check(find('#result').innerText.includes('Give '+who(recipient)+' '+6*n+' temporary HP for '+n+' psi?'),'Incorrect quote');
    observations.push({route:way,price:n,recipient,place:place()});
  }
  const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(JSON.stringify(value)))),x=>x.toString(16).padStart(2,'0')).join('');
  const req = r => new Promise((ok,bad)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});
  const open = () => {
    const r=indexedDB.open('andnd-development-74');
    r.onupgradeneeded=()=>r.transaction.abort();
    return req(r);
  };
  const read=(name,key)=>req(db.transaction(name).objectStore(name).get(key));
  const list=name=>req(db.transaction(name).objectStore(name).getAll(IDBKeyRange.bound([id],[id,[]])));
  async function sample() {
    const record=await read('local',id), {s,h,choice}=record;
    check(s.serial===serial() && s.place===place() && s.id===id,'Display differs from persisted state');
    check(Boolean(choice)===Boolean(find(button('confirm'))),'Decision controls differ');
    const text=find('#result').textContent;
    if(s.actor===seat)check(text.includes(who(seat)+' · '+s.psi[seat]+' psi'),'Displayed psi differs');
    if(choice)check(text.includes('Give '+who(recipient)+' 6 temporary HP for 1 psi?'),'Lost quote');
    const ops=await list('ops'), mail=await list('mail'), seen=await list('seen');
    const remote=await read('replica',id);
    return {serial:s.serial,place:s.place,actor:s.actor,head:h,record:await hash(record),
      positions:s.positions,draws:s.draws,clock:s.clock,hp:s.hp,party:await hash(s.draft),edition:await hash(s.edition),
      choice:choice?.decision??null,psi:s.psi[seat],pools:s.pools.map(p=>[p.effect.subject,p.remaining.atoms]),
      spent:s.spent.length,ops:ops.length,paid:ops.filter(x=>x.row).length,receipts:await hash(ops),
      mail:mail.length,outbox:await hash(mail),seen:seen.length,ack:await hash(seen),
      replica:remote.h,remoteSerial:remote.s.serial,combat:!!s.turn,actions:s.turn?.actions??null};
  }
  async function barrier() {
    // A repeated get holds no data changes. Android kills the process with this read open.
    const tx=db.transaction('mail','readonly'),box=tx.objectStore('mail'),until=performance.now()+18000;
    let held=false;
    tx.oncomplete=tx.onabort=()=>{held=false};
    function keep(){
      held=true;
      if(performance.now()<until)box.get([id,0]).onsuccess=keep;
    }
    box.get([id,0]).onsuccess=keep;
    await wait(()=>held,'Failed to lock outbox');
    return ()=>held?Math.max(0,Math.floor(until-performance.now())):0;
  }
  async function fight() {
    await compareOffer();
    await go('porch'); await go('village-1'); await compareOffer();
    await hit('places');
    check(find('#panel [data-do="use/enter-e4"]')?.disabled,'Missing locked crossing');
    await hit('back','#panel');observations.push({denied:'enter-e4'});
    await go('interior-e2'); await compareOffer(); await go('village-1');
    for(let i=1;i<=19;i++) await use('leg-'+i);
    await compareOffer(); await hit('more'); await act('control');
    check(!find('#bar [data-do=power]'),'Power available to untrained Fighter');
    await use('fire'); await use('tale');
    const room=find('#board').dataset.generation;
    await use('insult');
    check(room===find('#board').dataset.generation,'Combat replaced the map');
    const turn=()=>find('.ct-card[aria-current=true]')?.dataset.unit;
    // Preserve the encounter for the Mystic even if the Fighter wins initiative.
    for(let i=0;i<12&&turn()!==seat;i++)await act('end');
    check(turn()===seat,'Mystic did not get a turn');
    await charge(2); await act('confirm');
  }
  async function journeyHome() {
    check(find('.ct-tracker'),'Combat lost on restart');
    const room=find('#board').dataset.generation;
    await act('end');
    for(let i=0;i<30&&find('.ct-tracker');i++){
      if(find('#bar [data-do=attack]'))await act('attack');
      if(find('.ct-tracker'))await act('end');
    }
    check(room===find('#board').dataset.generation,'Combat return replaced the map');
    const {s}=await read('local',id);
    check(!s.turn&&!s.ended,'No legal combat victory');
    const rows=(await list('ops')).sort((a,b)=>a.serial-b.serial);
    check(rows.some(x=>x.request.action.op==='attack'),'No party attack');
    const hits=rows.filter(x=>x.serial>startOfReturn).flatMap(x=>x.lines);
    const absorbed=hits.reduce((sum,str)=>sum+Number(str.match(/ · (\d+) absorbed$/)?.[1]||0),0);
    const left=s.pools[0]?.remaining.atoms??0;
    check(left===12-absorbed,'Protection changed without corresponding damage');
    observations.push({victory:true,absorbed,remaining:left});
    for(let i=19;i>=1;i--)await use('back-leg-'+i);
    await go('porch'); await go('foyer');
  }
  async function connect(){
    await hit('more'); await hit('replica');
    await wait(()=>!find('#panel').children.length,'Replica panel remained open');
  }
  async function interrupt(walkOnly) {
    const anchor=await sample();
    await hit('places');await hit('use/leg-1','#panel');
    const stop=()=>find(button('stop'));
    await wait(()=>Number(stop()?.dataset.steps)>=2,'No visible route');
    const moving=await sample();
    check(moving.record===anchor.record && moving.outbox===anchor.outbox,'Premature movement');
    const b=stop().getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
    check(document.elementFromPoint(x,y)===stop(),'Obscured Stop');
    observations.push({steps:Number(stop().dataset.steps),unchanged:moving.head});
    if(walkOnly)return;
    window.__tap74={u:x/innerWidth,v:y/innerHeight};
    await wait(()=>!stop()&&serial()===anchor.serial+1,'Stop did not commit one prefix');
    await compareOffer();
    const s=await sample();
    check(s.actor===seat&&s.place===anchor.place&&s.clock>=anchor.clock+2&&
      s.clock<anchor.clock+100&&String(s.positions[seat])!==String(anchor.positions[seat]),'Invalid stopped position');
  }
  let db,id,map,startOfReturn;
  try {
    await wait(()=>find('[data-area=create]')||(!find('#table').hidden&&Number.isInteger(serial())),'No campaign UI');
    check(innerWidth===Number(width),'Unexpected width '+innerWidth);
    let before,after,blocked;
    if(phase==='pending'||phase==='battle'||phase==='home')map=await (await fetch('map.json')).json();
    if(phase==='pending'||phase==='walking')await create();
    db=await open();id=await read('local','current');
    check(/^play\.p[a-f0-9]{32}$/.test(id),'Missing current campaign');
    if(phase==='pending'){
      for(const way of ['label','figure']){
        await charge(1,way);await act('cancel');
        const {s}=await read('local',id);
        check(s.actor===seat&&s.psi[seat]===4&&!s.pending&&!s.spent.length&&!s.pools.length,'Cancellation charged');
      }
      await charge(1);
    }
    before=await sample();
    if(phase==='walking'||phase==='halt')await interrupt(phase==='walking');
    else if(phase==='unpaid'){
      await compareOffer();
      check(before.mail>0,'Missing stopped walk');
      await connect();
      await wait(async()=>!(await list('mail')).length,'Walk not delivered');
      await charge(1);
      await wait(async()=>!(await list('mail')).length,'Could not isolate payment');
    }else if(phase==='blocked'){
      blocked=await barrier();
      await hit('confirm');
      await sleep(400);
      check(blocked()&&serial()===before.serial,'Write passed blocked outbox');
    }else if(phase==='paid')await act('confirm');
    else if(phase==='battle')await fight();
    else if(phase==='home'){startOfReturn=before.serial;await journeyHome();}
    else if(phase==='lost'||phase==='ack'){
      const expected=phase==='lost'?before.serial:1;
      if(phase==='lost'){
        const [packet,...extra]=await list('mail');
        check(!extra.length&&packet?.row&&packet.serial===expected,'Payment was not first in queue');
        observations.push({paidEnvelope:expected,receipt:await hash(packet.row.receipt)});
      }
      blocked=await barrier();
      await connect();
      // The ack transaction needs both mail and replica. Reading replica
      // behind it would wait for our own mail barrier. Prove acceptance
      // from the next cold start before reconnecting, never from this delay.
      await sleep(1200);
    }else if(phase==='drain'||phase==='resend'){
      if(phase==='resend'){
        const proof=await read('seen',[id,before.serial]),[packet,...extra]=await list('mail');
        check(!extra.length&&packet?.row&&packet.serial===before.serial&&proof?.packet&&
          before.remoteSerial===before.serial&&before.replica===before.head&&
          await hash(proof.packet)===await hash(packet),'Missing or changed paid receipt after restart');
        observations.push({paidEnvelope:packet.serial,receipt:await hash(packet.row.receipt)});
      }
      await connect();
      await wait(async()=> (await list('mail')).length===0,'Replay incomplete',40000);
      await hit('more');
      await wait(()=>find('#backup')?.innerText.includes('Replica matches'),'Replica mismatch');
    }else if(phase==='expire'){
      await hit('more');await act('rest');
      check(find('#result').textContent.includes('temporary protection expired'),'Missing expiry feedback');
    }else if(phase==='rested'){
      await hit('seat/'+recipient);
      check(find('#panel').textContent.includes(' 0 temporary HP'),'Stale temporary HP');
    }else check(['pending','reopen','final'].includes(phase),'Invalid phase');
    // The worker may be queued for a write, so avoid starting another read of a blocked store.
    after=blocked?null:await sample();
    check(!blocked||blocked(),'Read barrier expired');
    window.__restart74={phase,seat,recipient,width:innerWidth,before,after,blocked:!!blocked,barrierMsLeft:blocked?blocked():0,observations};
  }catch(error){
    window.__restart74={error:String(error),detail:document.body.innerText.slice(-310),phase};
  }
}
