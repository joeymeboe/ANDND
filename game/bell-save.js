// Two independent generations for the Bell Lane adventure. The old street,
// practice, layout and spell keys have their own lifetimes.
const BellSave = (() => {
  'use strict';
  const key = 'andnd.bell.v1';
  const check = (ok, reason) => { if (!ok) throw Error(reason); };
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const uint32 = n => natural(n) && n <= 0xffffffff;
  const point = p => Number.isFinite(p?.x) && Number.isFinite(p.y) &&
    p.x >= streetBounds.left && p.x <= streetBounds.right &&
    p.y >= streetBounds.bottom && p.y <= streetBounds.top;
  const lines = a => Array.isArray(a) && a.every(t => typeof t === 'string');
  const uniqueValues = (a, valid) => Array.isArray(a) && a.every(valid) && new Set(a).size === a.length;
  const scenes = ['street','dialogue','choice','fight','bypass','result'];
  const results = ['victory','bypass','withdrawal','defeat'];

  // A checksum detects damaged storage, not modifications by a trusted client.
  function digest(text) {
    let hash = 2166136261;
    for (let i=0; i<text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
  }
  function validBook(book,max=SpellPractice.maximum,profile) {
    const P=SpellPractice;
    return typeof book?.sort === 'string' && Object.hasOwn(P.order,book.sort) &&
      typeof book.filters?.available === 'boolean' &&
      P.fields.every(f => uniqueValues(book.filters[f],v=>P.groups[f].includes(v))) &&
      uniqueValues(book.uses,id=>!!P.get(id,profile)) && !!book.counts &&
      Object.entries(book.counts).every(([id,n])=>P.get(id,profile) && natural(n)) &&
      Array.isArray(book.slots) && book.slots.length === P.maximum.length &&
      book.slots.every((n,i)=>natural(n) && n <= max[i]);
  }
  function validate(s) {
    check([1,2,3,4].includes(s?.version) && natural(s.revision) && typeof s.run==='string' && s.run.length &&
      uint32(s.seed) && natural(s.encounter) && natural(s.withdrawals) &&
      s.withdrawals<=s.encounter, 'Unrecognized adventure save.');
    check([0,1,2,3].includes(s.story) && s.maraKnows === (s.story===3) &&
      (scenes.includes(s.scene)||s.version===4&&s.scene==='explore') && ['unknown','guarded','clear'].includes(s.route) &&
      lines(s.journal) && lines(s.log), 'Invalid quest progress.');
    check(Array.isArray(s.rolls) && s.rolls.every((r,i,a)=>natural(r?.command) &&
      r.command>0 && (!i || r.command>=a[i-1].command) && typeof r.kind==='string' &&
      [4,6,8,10,20].includes(r.sides) && natural(r.value) && r.value>0 && r.value<=r.sides),
      'Invalid encounter roll history.');
    check(point(s.player) && Number.isFinite(s.player.yaw) && (s.walk===null ||
      (s.scene==='street' && Array.isArray(s.walk?.path) && s.walk.path.every(point) &&
      typeof s.walk.talk==='boolean'&&(!Object.hasOwn(s.walk,'bakery')||
      (s.version===4&&s.walk.bakery===true&&!s.walk.talk&&s.walk.path.length>0&&
        dist(s.walk.path.at(-1),bakeryLanding)<.01)))), 'Invalid street position.');
    const current=s.version>=3,tactical=current&&s.scene==='fight';
    const profile=s.version>=2?Characters.profile(s.actors.hero):null;
    check(natural(s.hp) && s.hp<=(profile?.maxHp??WolfRules.heroMax) && natural(s.foe) && s.foe<=WolfRules.wolfMax &&
      validBook(s.book,profile?.maxSlots,profile), 'Invalid adventure resources.');
    check(s.topic==='' || (s.scene==='dialogue' && ['when','other'].includes(s.topic)),
      'Invalid conversation.');
    const cleared=s.version===4&&s.story===1&&s.route==='clear'&&s.approach!==null;
    const patrol=s.version===4&&s.story===3&&s.world?.patrol;
    check((s.scene==='result' ? results.includes(s.result) : s.result===null) &&
      (tactical||(s.hp===0)===(s.result==='defeat')) &&
      (s.result!=='withdrawal' || (s.withdrawals>0 && (s.story===1||patrol?.hp>0))) &&
      (s.result!=='defeat' || s.story===1||patrol) &&
      (s.result!=='victory' || (cleared||s.story===2 && s.route==='clear'||patrol?.hp===0)) &&
      (s.result!=='bypass' || (s.story===2 && s.route==='guarded')) &&
      (s.route!=='clear' || ((s.story>=2||cleared) && s.foe===0)) &&
      (s.foe>0 || tactical || s.route==='clear' || s.result==='defeat') &&
      (s.story>=2 || cleared || s.route==='guarded'), 'Inconsistent quest result.');
    check(s.scene!=='choice' || s.story===1,'Unexpected route choice.');
    if(current){
      if(s.approach===null){
        check(s.enemies===null&&(!tactical||patrol)&&s.foe===WolfRules.wolfMax,'Missing opponent record.');
      }else{
        const ids=s.approach==='yard'?['wolf','wolf2']:['wolf'];
        const e=s.enemies;
        check(['gate','yard'].includes(s.approach)&&e&&Object.keys(e).length===ids.length&&
          ids.every(id=>natural(e[id])&&e[id]<=WolfRules.wolfMax)&&
          s.foe===Math.max(...Object.values(e)),'Invalid opponent record.');
      }
    }
    if(s.scene==='fight' || s.scene==='bypass'){
      check((s.story===1||tactical&&patrol) && s.encounter>0 && s.battle, 'Encounter is missing.');
      if(tactical){
        const b=s.battle;
        check(b.tactical===true&&!b.result&&b.map===(patrol?'gate':s.approach)&&b.seed===s.seed&&
          Object.entries(patrol?{wolf:patrol.hp}:s.enemies).every(([id,hp])=>(b.units[id]?.hp??0)===hp),
          'Encounter and quest disagree.');
        Tactics.validate(b,s);
      }else if(s.scene==='fight'){
        WolfDuel.validate(s.battle);
        const d=s.battle.duel;
        check(d.hp===s.hp && d.foe===s.foe && d.seed===s.seed &&
          JSON.stringify(d.book)===JSON.stringify(s.book), 'Board and hero disagree.');
      }else Bell.validateBypass(s.battle);
    }else check(s.battle===null, 'Unexpected encounter.');
    check(Array.isArray(s.receipts) && s.receipts.every(r=>typeof r.id==='string' &&
      typeof r.run==='string' && typeof r.kind==='string' && natural(r.revision) &&
      r.revision<s.revision && uint32(r.sum)), 'Invalid action record.');
    if(s.version>=2)Party.validate(s);
    if(s.version===4)Explore.validate(s);
    return s;
  }
  function load(storage) {
    const slots = [0,1].map(i=>storage.getItem(key+'.'+i));
    const valid = [];
    let future=false;
    for(const [i,token] of slots.entries()){
      if(token===null)continue;
      try {
        const {body,sum}=JSON.parse(token);
        if(typeof body!=='string' || digest(body)!==sum)continue;
        const decoded=JSON.parse(body);
        if(decoded?.version>4){future=true;continue;}
        const state=validate(decoded);
        if(state.revision%2===i)valid.push({state,token});
      }catch { /* Keep the other generation available. */ }
    }
    check(!future,'This save needs a newer app. Both copies are preserved.');
    const present=slots.filter(s=>s!==null).length;
    if(!present)return null;
    check(valid.length,'Neither adventure save is readable. Both copies are preserved.');
    const latest=valid.sort((a,b)=>b.state.revision-a.state.revision)[0];
    return {...latest,recovered:valid.length<present};
  }
  function save(storage,previous,candidate) {
    const current=load(storage);
    const body=JSON.stringify(candidate);
    const state=validate(JSON.parse(body));
    const token=JSON.stringify({body,sum:digest(body)});
    // A write may have landed even if the previous readback was interrupted.
    if(current?.token===token)return current;
    check((current?.token??null)===(previous?.token??null),'Save changed. Reopen the adventure.');
    check(state.revision===(current?.state.revision??-1)+1, 'Unexpected save revision.');
    const target=key+'.'+state.revision%2;
    storage.setItem(target,token);
    check(storage.getItem(target)===token,'Save could not be verified. Reopen the adventure.');
    return {state,token,recovered:false};
  }
  return {key,validate,load,save,digest};
})();
