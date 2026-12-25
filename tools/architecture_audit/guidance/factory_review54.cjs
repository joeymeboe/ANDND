'use strict';
const fs=require('fs'),P=require('path'),a=require('assert/strict'),{hash}=require('./policy.cjs');
const base='private/architecture-audit/',d=base+'5.4/',read=p=>JSON.parse(fs.readFileSync(p)),s=read(d+'ui/factory-inspection.json'),m=read(d+'inventory/consumer-evidence.json'),desktop=read(d+'inventory/candidate.json').inventory;
const live=new Set([...m.client,...m.worker,...Object.keys(desktop)]);
const lines=f=>fs.readFileSync(base+f,'utf8').trim().split('\n').map(JSON.parse);
const plans=['pack54-v2','factory-game54-v2','factory-campaign54-v3'].flatMap(n=>lines('4.1/projected-'+n+'.jsonl'));
const proposed=new Set(),rows={},callers=new Set([...live,'campaign/playtesting70/registered.cjs']);
for(const r of plans){
 let b=fs.readFileSync(r.path);a(!live.has(r.path));proposed.add(r.path);if(hash(b)===r.after){a.equal(r.before,s.sources[r.path]);new (require('vm').Script)(b.toString());continue}a.equal(hash(b),r.before);
 for(let z of r.ranges){a.equal(hash(b.subarray(z.start,z.end)),z.sha256);b=Buffer.concat([b.subarray(0,z.start),Buffer.from(z.replacement),b.subarray(z.end)])}
 a.equal(hash(b),r.after);new (require('vm').Script)(b.toString());
}
for(const [file,pin]of Object.entries(s.sources)){
 const isLive=live.has(file),names=Object.keys(s.findings[file]||{}).filter(k=>/^[a-z]/.test(k));
 a([pin,plans.find(x=>x.path===file)?.after].includes(hash(fs.readFileSync(file))));callers.add(file);
 let status=proposed.has(file)?(plans.slice(0,4).some(x=>x.path===file)?'verified-pack-v2':'pending-factory-game-v2-campaign-v3'):isLive?'shared':!names.length?'no-unresolved-lowercase-global':'classic-script-context';
 if(!isLive&&!proposed.has(file)){
 if(/(area-play|square)\.js$/.test(file))status='explicit-retired';
 if(/(party|explore|wolf-duel|bell-ui)\.js$|dm-session40\.cjs/.test(file))status='legacy-migration-or-replay-unavailable';
 if(/bridge|host|continuity63|production-market|production-world-post|runtime64\//.test(file)&&names.length)status='refer-campaign-supplement';
 if(file.endsWith('player37-play.cjs'))status='no-module-export';
 }
 if(isLive)a(names.every(x=>['postMessage','loadingBuild','requestIdleCallback'].includes(x)));
 rows[file]={pin,projected:plans.find(x=>x.path===file)?.after,isLive,status,names,imports:[]};
}
for(let x of lines('2.3/aliases.jsonl'))if(!x.parent)callers.add(x.path);
let checked=0;
for(const file of callers){
 if(!/^(campaign|tools|tests|game)\/.*\.[cm]?js$/.test(file)||!fs.existsSync(file)||P.resolve(file)!==fs.realpathSync(file)||file.includes('node_modules/'))continue;
 const b=fs.readFileSync(file,'utf8');checked++;
 for(const x of b.matchAll(/\brequire(?:\.resolve)?\s*\(\s*['"]([.][^'"\r\n]+)['"]\s*\)/g)){
  const p=P.normalize(P.join(P.dirname(file),x[1]));
  for(const t of [p,p+'.js',p+'/index.js'])if(rows[t])rows[t].imports.push({file,line:b.slice(0,x.index).split('\n').length,live:live.has(file)});
 }
}
const counts={};for(const [p,r]of Object.entries(rows)){counts[r.status]=(counts[r.status]||0)+1;if(!r.isLive&&r.imports.some(x=>x.live))console.log('check',p,r.imports.filter(x=>x.live));}
console.log(checked,counts);
fs.writeFileSync(d+'ui/factory-review-v3.json',JSON.stringify({checked,limits:'Public current literal relative require and require.resolve only. Names from whole-file AST are candidates. No module execution or dynamic resolution.',counts,rows},null,1));
