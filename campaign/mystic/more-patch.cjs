'use strict';
// N17F authoring only. Never include this file in the app or host.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const b=require('./more-starters.cjs'),M=require('../character-build/mystic/index.cjs');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'evidence/production/spells/overnight/mystic-more');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const json=x=>JSON.stringify(x);
const edits=new Map();
function change(file,key,text){
  const src=edits.get(file)??read(file);
  assert.equal(src.split(key).length,2,'Review '+file+' '+key.slice(0,30));
  edits.set(file,src.replace(key,()=>text));
}
function create(file,content){
  assert(!fs.existsSync(path.join(root,file)));edits.set(file,content);
}
const game='game/mystic10.js',host='campaign/mystic10/powers-rules.cjs';
const data=JSON.parse(read(game).match(/const data=(.+);/)[1]);
function diff(x,y,at=[],changes=[]){
  if(json(x)===json(y))return changes;
  if(!x||!y||typeof x!=='object'||typeof y!=='object'||Array.isArray(x)!==Array.isArray(y)||
    Array.isArray(x)&&x.length!==y.length){changes.push([at,y]);return changes}
  for(const k of Object.keys(x))if(!Object.hasOwn(y,k))changes.push([[...at,k]]);
  for(const [k,v] of Object.entries(y))diff(x[k],v,[...at,k],changes);
  return changes;
}
function tables(){
  const orders={},modes=[{},{},{}],levels={};
  for(const [id,spec] of Object.entries(b.opts)){
    const H=b.author(),{draft,row}=b.starter(H,id);
    const {steps}=b.levels(H,row.actor);
    levels[id]={access:spec.hold?'fixture only':'starter',steps};
    if(spec.hold)continue;
    const rows={};
    for(const seat of ['hero','ally']){
      const r=seat==='hero'?row:b.starter(H,id,seat).row;
      for(const k of ['training','origin','gear'])r[k].fields=[];
      delete r.profile.mystic.orderHolds;
      rows[seat]=diff(data.rows.avatar[seat],r);
    }
    const def=M.powers.orderById.get(id);
    orders[id]={name:def.name,help:spec.note,fixed:def.fixed??[],draft,rows,
      levels:steps.slice(0,3).map(({hp,psi,limit,features})=>({hp,psi,limit,features}))};
    for(const key of row.profile.mystic.learning.disciplines)if(!data.modes[0][key]){
      const d=M.powers.disciplines.find(x=>x.id===key);
      assert(b.titles[key],key);
      for(const [i,limit] of [2,2,3].entries())modes[i][key]={id:key,supported:[],held:['focus',
        ...d.modes.filter(m=>(m.minLevel??1)<=i+1&&m.costs.some(c=>c<=limit)).map(m=>m.id)]};
    }
  }
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'levels.json'),JSON.stringify(levels,null,2)+'\n');
  return {orders,modes,titles:b.titles};
}
function generate(){
  assert.equal(process.env.ANDND_MYSTIC10,'1');
  const extra=tables(),ids=Object.keys(extra.orders);
  create('game/mystic-orders10.js',`// Static differences from reader 10's original Human Hermit equipment.
// Apply only to cloned rows. No caller can supply a table or a field path.
const MysticOrders10=(()=>{
  'use strict';
  const {orders,modes,titles}=${json(extra)};
  function install(data){
    for(const [id,title] of Object.entries(titles))data.labels[id]=title+' (inactive)';
    data.labels['mastery-of-ice']='Mastery of Ice · Frozen Sanctuary at level 3';
    for(const [i,row] of modes.entries())Object.assign(data.modes[i],row);
    for(const [id,order] of Object.entries(orders)){
      data.orders.push(id);
      data.labels[id]=order.name;
      data.starts[id]=order.draft;
      data.levels[id]=order.levels;
      data.rows[id]={};
      for(const seat of ['hero','ally']){
        const copy=JSON.parse(JSON.stringify(data.rows.avatar[seat]));
        for(const [keys,value] of order.rows[seat]){
          let p=copy;
          for(let i=0;i<keys.length-1;i++)p=p[keys[i]];
          const k=keys[keys.length-1];
          if(value===undefined)delete p[k];else p[k]=value;
        }
        data.rows[id][seat]=copy;
      }
    }
    data.titles['psionic-resilience']='Psionic Resilience';
  }
  return Object.freeze({install,help:id=>orders[id]?.help,fixed:id=>orders[id]?.fixed?.slice()??[]});
})();
`);
  for(const [f,list] of [['game/build.cjs','modules'],['campaign/game-runtime.cjs','files']])
    change(f,list+".indexOf('creator-rules'),0,'mystic10'",list+".indexOf('creator-rules'),0,'mystic-orders10','mystic10'");
  change(game,'  const copy=x=>','  MysticOrders10.install(data);\n  const copy=x=>');
  change(game,`    draft.picks[core]=[selected(p,core,data.core)];
    if(order==='faceless')draft.picks[bonus]=[selected(p,bonus,data.wards)];
    const fields=[one(orderKey,'Mystic Order',data.orders),one(core,'Starting discipline',data.core)];
    if(order==='faceless')fields.push`,`    const pickWard=order==='faceless'||order==='exorcist';
    if(pickWard)draft.picks[bonus]=[selected(p,bonus,data.wards)];
    const taken=[...MysticOrders10.fixed(order),...draft.picks[bonus]||[]];
    const available=data.core.filter(id=>!taken.includes(id));
    draft.picks[core]=[selected(p,core,available)];
    const fields=[one(orderKey,'Mystic Order',data.orders),one(core,'Starting discipline',available)];
    if(pickWard)fields.push`);
  change(game,'    const origins=[];',`    const origins=MysticOrders10.fixed(a.subclass).map(id=>({id,level:1,via:'fixed',replaces:null}));`);
  change(game,'      const taken=[...a.picks[bonus]',"      const taken=[...MysticOrders10.fixed(a.subclass),...a.picks[bonus]");
  change(game,'  const names=p=>[...p[bonus]',"  const names=p=>[...MysticOrders10.fixed(p[orderKey][0]),...p[bonus]");
  change(game,'    if(!Object.hasOwn(data.wardsByMode,row.spell)',`    if(row.spell==='psionic-resilience'){
      const owner=actors?.[u.id];
      return owner?.cls==='mystic'&&owner.id===u.id&&owner.subclass==='immortal'&&owner.level===3&&
        row.caster===u.id&&row.target===u.id&&Object.keys(row).length===4&&
        Number.isInteger(row.hp)&&row.hp>0&&row.hp<=C.profile(owner).mods.int;
    }
    if(!Object.hasOwn(data.wardsByMode,row.spell)`);
  change('game/creator-ui.js',"   const help={avatar:'Includes Exaltation", "   const help=MysticOrders10.help(order)??{avatar:'Includes Exaltation");
  change(host,"const orders=['avatar','faceless','blade'];","const orders="+json([...data.orders,...ids])+";");
  change(host,"const titles=Object.freeze(Object.fromEntries(Object.entries(protection).map(([k,v])=>[k,v.name])));",
    "const titles=Object.freeze({'psionic-resilience':'Psionic Resilience',...Object.fromEntries(Object.entries(protection).map(([k,v])=>[k,v.name]))});");
  change(host,"order==='faceless'?[bonus]:[]","['faceless','exorcist'].includes(order)?[bonus]:[]");
  change(host,"    const bonus=d.picks['mystic-bonus']?.[0];","    const bonus=['faceless','exorcist'].includes(order)?d.picks['mystic-bonus']?.[0]:undefined;");
  require('./more-combat.cjs')(change,create);
}
function save(){
  let patch='';
  const hashes={},hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
  for(const [file,src] of edits){
    const base=path.join(root,file),exists=fs.existsSync(base),dest=path.join(dir,'stage',file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,src);
    const out=spawnSync('diff',['-u','--label',exists?'a/'+file:'/dev/null','--label','b/'+file,exists?base:'/dev/null',dest],{encoding:'utf8'});
    assert.equal(out.status,1,file);patch+=out.stdout;
    hashes[file]={before:exists?hash(read(file)):null,after:hash(src)};
  }
  fs.writeFileSync(path.join(dir,'integration.patch'),patch);
  fs.writeFileSync(path.join(dir,'paths.json'),JSON.stringify(hashes,null,2)+'\n');
}
if(require.main===module){generate();save()}
