'use strict';
// Scoped to the overnight public world checks. Capture imported modules
// without substituting their exports or changing how the fixture starts.
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const output=process.env.ANDND_HASH_OUT;
if(output)process.once('exit',status=>{
  if(status!==0)return;
  const files=Object.keys(require.cache).map(p=>path.relative(process.cwd(),p)).sort();
  if(!files.length||files.some(f=>!/^(campaign|tests|game|evidence)\//.test(f)||f.includes('private/')))
    throw Error('Review world fixture inputs');
  const rows=files.map(f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')+'  '+f);
  fs.writeFileSync(output,rows.join('\n')+'\n',{flag:'wx'});
});
