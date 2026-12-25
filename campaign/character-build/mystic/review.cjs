'use strict';
// Render a saved build without rerunning the source readers or fixtures.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {check}=require('../validate.cjs');
const folder=process.argv[2]??'evidence/production/mystic/v1';
const read=name=>fs.readFileSync(path.join(folder,name),'utf8');
const catalog=read('catalog.ndjson');
const report=JSON.parse(read('report.json'));
check(createHash('sha256').update(catalog).digest('hex')===report.catalogSha256,'Mismatched catalog');
const rows=catalog.trimEnd().split('\n').map(line=>JSON.parse(line));
const base=rows.find(r=>r.kind==='class'&&r.id==='mystic');
const {powers}=JSON.parse(read('checks.json'));
const keyed=new Map(powers.index.map(r=>[r.id+'/'+r.mode,r]));
const write=arr=>process.stdout.write(arr.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')+'\n');
write(['Source','Family','Type','Name','Option','Level 1 psi','Level 2 psi','Level 3 psi','Level 4 psi',
  'Level 5 psi','Activation','Review status','Requires active mode','Spell links','Unresolved details','ID']);
const zero=[0,0,0,0,0];
for(const t of base.data.psiPowers.talents)
  write(['UA','','Talent',t.name,'',...zero,t.timing,'Preview','','','',t.id]);
for(const d of base.data.psiPowers.disciplines){
  const head=[d.id.startsWith('exp-')?'Expansion':'UA',d.family];
  write([...head,'Focus',d.name,'',...zero,'bonus','Preview','','','',d.id+'/focus']);
  for(const option of d.modes){
    const id=d.id+'/'+option.id;
    const r=keyed.get(id);
    check(r,'Missing mode '+id);
    const status=!r.costs.length?'Above cap':r.holds.length?'Held':r.prerequisite?'Follow-up':'Preview';
    write([...head,'Discipline',d.name,option.name,...r.levels.map(a=>a.join(' / ')),option.timing,
      status,r.prerequisite,r.dependencies.join(', '),r.holds.join(' | '),id]);
    keyed.delete(id);
  }
}
check(keyed.size===0,'Unexpected mode');
for(const order of rows.filter(r=>r.kind==='class'&&r.parent==='mystic')){
  const deps=powers.links.filter(x=>x.owner.startsWith(order.data.order+'/'));
  const why=[...order.holds.slice(1),...deps.filter(x=>x.route==='held'||x.route==='missing')
    .map(x=>'Unbound spell dependency '+x.id)];
  write([order.data.book==='ua-mystic-2017'?'UA':'Expansion','','Order',order.data.order,'','','','','','','',
    why.length?'Partial':'Preview','',deps.map(x=>x.id).join(', '),why.join(' | '),order.id]);
}
