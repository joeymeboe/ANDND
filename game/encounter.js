// Bell Lane practice rules. Inputs, rolls and outcomes are data. The renderer has
// no authority over turn order, resources or dice. Only store full snapshots locally.
const EncounterRules = (() => {
  'use strict';
  const defaults = {
    speed:4, range:3, sprint:2, sight:5, slow:2, heal:4, spark:4, pulse:6,
    counter:2, accord:14, rounds:18, heroDefense:13, foeDefense:12
  };
  const coord = p => p.q + ',' + p.r;
  const here = ({q,r}) => ({q,r});
  const distance = (a,b) => Math.max(Math.abs(a.q-b.q), Math.abs(a.r-b.r),
                                   Math.abs(a.q+a.r-b.q-b.r));
  const member = (s,id) => s.actors.find(a => a.id === id);
  const alive = a => a.hp > 0;
  const isInt = (n,min=0,max=1000000) => Number.isSafeInteger(n) && min<=n && n<=max;
  const copy = value => JSON.parse(JSON.stringify(value));
  const offsets = [[0,1],[1,0],[1,-1],[0,-1],[-1,0],[-1,1]];
  function requireRule(ok, message) { if (!ok) throw new Error(message); }

  function arena() {
    const cells = [];
    for (let r=-3; r<=3; r++) for (let q=-4; q<=4; q++) {
      if (Math.abs(q+r/2)>2.5) continue;
      cells.push({q,r,wall:r===0 && Math.abs(q)===2,cost:q===0 && r===0 ? 2 : 1});
    }
    return cells;
  }

  // A recorded die takes priority over the reproducible local generator. Advance
  // the generator in either case, so a replay can continue after its final draw.
  function die(s) {
    s.rng=(s.rng+0x6d2b79f5)>>>0;
    let n=Math.imul(s.rng ^ s.rng>>>15, s.rng|1);
    n^=n+Math.imul(n ^ n>>>7,n|61);
    return s.draws.length ? s.draws.shift() : 1 + Math.floor(((n ^ n>>>14)>>>0) * 20 / 4294967296);
  }
  function check(dice,modifier,dc,mode='normal') {
    requireRule(['normal','advantage','disadvantage'].includes(mode) &&
      Array.isArray(dice) && dice.length===(mode==='normal'?1:2) && dice.every(d=>isInt(d,1,20))
      && isInt(modifier,-100,100) && isInt(dc,-100,100),'Invalid check');
    const natural = mode==='disadvantage' ? Math.min(...dice) : Math.max(...dice);
    const total=natural+modifier;
    return {dice:[...dice],modifier,dc,mode,natural,total,
            success:natural===20 || (natural!==1 && total>=dc),critical:natural===20};
  }
  function roll(s,a,reason,modifier,dc,mode='normal') {
    const result=check(mode==='normal'?[die(s)]:[die(s),die(s)],modifier,dc,mode);
    s.rolls.push({actor:a.id,reason,...result});
    return result;
  }
  function initiative(a,b) { return b.initiative-a.initiative || b.dex-a.dex; }
  

  // Cube-coordinate interpolation follows the segment between two hex centers.
  // On a shared edge, either adjoining wall obstructs the view.
  function visible(s,a,b) {
    const n=distance(a,b);
    if (n>s.rules.sight) return false;
    for (let i=1;i<n;i++) {
      const q=a.q+(b.q-a.q)*i/n, r=a.r+(b.r-a.r)*i/n;
      let best=Infinity, blocked=false;
      for(const cell of s.cells) {
        const dq=cell.q-q,dr=cell.r-r,d=dq*dq+dq*dr+dr*dr;
        if(d<best-1e-8) { best=d; blocked=cell.wall; }
        else if(Math.abs(d-best)<1e-8 && cell.wall) blocked=true;
      }
      if(best>1/3+1e-8 || blocked) return false;
    }
    return true;
  }
  
  
  
  
  
  
  

  // The intent excludes display text. A retry must describe the identical action.
  function intent(c) {
    requireRule(c && isInt(c.rev) && typeof c.id==='string' && /^[a-zA-Z0-9_.:-]{1,96}$/.test(c.id)
      && typeof c.actor==='string' && typeof c.type==='string','Invalid command');
    const allowed=['id','rev','actor','type','label'];
    const item={id:c.id,rev:c.rev,actor:c.actor,type:c.type};
    if(c.type==='move') {
      allowed.push('path','cost');
      requireRule(Array.isArray(c.path) && c.path.length>0 && c.path.length<=39 &&
        c.path.every(p=>p && isInt(p.q,-4,4) && isInt(p.r,-3,3)), 'Invalid path');
      item.path=c.path.map(here);
    } else if(['mend','spark','pulse'].includes(c.type)) {
      allowed.push('target');
      requireRule(typeof c.target==='string','Missing target');
      item.target=c.target;
    }
    requireRule(Object.keys(c).every(k=>allowed.includes(k)), 'Unknown command field');
    return item;
  }
  

  // Pick from the same legal commands that the interface offers. Only pursue a
  // visible opponent. Otherwise explore the public meeting point in the center.
  

  function validate(s) {
    requireRule(s?.version===1 && isInt(s.rev) && isInt(s.rng,0,0xffffffff) &&
      isInt(s.round,1) && isInt(s.turns,1) && Array.isArray(s.history) && s.history.length===s.rev &&
      Array.isArray(s.log) && s.log.every(x=>typeof x==='string') && Array.isArray(s.rolls) &&
      Array.isArray(s.draws) && s.draws.every(d=>isInt(d,1,20)), 'Invalid saved encounter');
    requireRule(s.rules && Object.keys(s.rules).length===Object.keys(defaults).length &&
      Object.keys(defaults).every(k=>isInt(s.rules[k],1,50)) && s.round<=s.rules.rounds, 'Invalid rules');
    requireRule(Array.isArray(s.cells) && s.cells.length>0 && s.cells.length<=39, 'Invalid board');
    const board=new Map();
    for (const p of s.cells) {
      requireRule(p && isInt(p.q,-4,4) && isInt(p.r,-3,3) && Math.abs(p.q+p.r/2)<=2.5 &&
        !board.has(coord(p)) && typeof p.wall==='boolean' && isInt(p.cost,1,20), 'Invalid cell');
      board.set(coord(p),p);
    }
    requireRule(Array.isArray(s.actors) && s.actors.length>=2 && s.actors.length<=6 &&
      Array.isArray(s.order) && s.order.length===s.actors.length, 'Invalid party');
    const claimed=new Set(), ids=new Set();
    for(const a of s.actors) {
      requireRule(a && typeof a.id==='string' && /^(pc|ally[12]|foe[123])$/.test(a.id)
        && a.side===(a.id.startsWith('foe')?'foe':'hero') && !ids.has(a.id) &&
        typeof a.name==='string' && a.name.trim() && a.name.length<=40 &&
        !/[<>\u0000-\u001f]/.test(a.name) && isInt(a.hp,0,a.maxHp) &&
        isInt(a.maxHp,1,999) && isInt(a.initiative,1,40) && isInt(a.dex,0,20) &&
        isInt(a.defense,1,50) && isInt(a.steps,0,s.rules.speed+s.rules.sprint) &&
        isInt(a.q,-4,4) && isInt(a.r,-3,3) && board.get(coord(a))?.wall===false &&
        [a.action,a.bonus,a.reaction].every(v=>typeof v==='boolean') &&
        isInt(a.mends,0,1) && isInt(a.safeguard,0,1) && Array.isArray(a.effects) &&
        new Set(a.effects).size===a.effects.length && a.effects.every(e=>['guard','slow'].includes(e)),
        'Invalid actor');
      ids.add(a.id);
      if(alive(a)) {
        requireRule(!claimed.has(coord(a)),'Occupied cell');
        claimed.add(coord(a));
      }
    }
    requireRule(ids.has('pc') && ids.has('foe1') &&
      [...s.actors].sort(initiative).every((a,i)=>s.order[i]===a.id), 'Invalid initiative');
    const heroes=s.actors.some(a=>alive(a) && a.side==='hero');
    const foes=s.actors.some(a=>alive(a) && a.side==='foe');
    requireRule((s.outcome===null && heroes && foes && member(s,s.active)?.hp>0) ||
      (s.active===null && (heroes && !foes && s.outcome==='victory' ||
        foes && !heroes && s.outcome==='defeat' ||
        heroes && foes && ['withdrawal','negotiated'].includes(s.outcome))), 'Invalid outcome');
    requireRule(new Set(s.history.map(c=>c.id)).size===s.rev &&
      s.history.every((c,i)=>intent(c).rev===i && ids.has(c.actor)), 'Invalid history');
    requireRule(s.rolls.length>=s.actors.length && s.rolls.every(r=>{
      const result=check(r.dice,r.modifier,r.dc,r.mode);
      return ids.has(r.actor) && ['spark','pulse','initiative','negotiate'].includes(r.reason) &&
             ['total','natural','success','critical'].every(k=>r[k]===result[k]);
    }),'Invalid rolls');
    return s;
  }
  // Persisted JSON can arrive with its object fields reordered. Re-run the commands
  // with the saved dice to catch plausible values that do not follow from play.
  function same(a,b) {
    if(a===b) return true;
    if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b)) return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length &&
      keys.every(k=>Object.prototype.hasOwnProperty.call(b,k) && same(a[k],b[k]));
  }
  function restore(snapshot) {
    const s=validate(copy(snapshot));
    const pc=member(s,'pc'), heroes=s.actors.filter(a=>a.side==='hero').length;
    requireRule(s.origin && isInt(s.origin.seed,0,0xffffffff),'Missing starting state');
    throw Error('Encounter history requires the original replay reader.');
  }
  throw Error('Retired encounter controller');
})();
if(typeof module!=='undefined' && module.exports)module.exports=EncounterRules;
