"""Summarize actual post-freeze evidence only. No candidate edits or execution."""
from cumulative import *
from scan import public
from recover_one import originals,source
import hashlib
r=jsonfile(base/'4.3/cumulative.json');proof=jsonfile(base/'4.3/recovery-test.json')
history=list(read(base/'4.3/action-history.jsonl'));demand(len(history)==r['operations'] and proof['verified']==r['paths'],'ledger')
seals={}
for name in proof['seals']:
 p=base/name;demand(p.resolve()==p.absolute() and p.lstat().st_nlink==1 and stat.S_IMODE(p.stat().st_mode)==0o400,'seal mode')
 with p.open('rb') as f:seals[name]=hashlib.file_digest(f,'sha256').hexdigest()
save(base/'4.3/recovery-pins.json',seals)
for task,title,phases in [('4.2','retired',{'guidance'}),('4.3','removed',{'gameplay','copies'})]:
 changes=[o for o in history if o['phase'] in phases]
 save(base/task/(title+'-cumulative.json'),dict(operations=len(changes),distinct=len(set(o['id'] for o in changes)),verified=True,acceptance=False,changes=changes))
batches=[]
for b in r['batches']:
 rows=list(read(D/b['manifest']));batches.append(dict(**b,ranges=sum(len(o.get('ranges',[])) for o in rows),whole=sum(o['after'] is None for o in rows)))
save(D/'approved-batches.json',batches)
private_delta={o['id'] for o in read(base/'4.3/post-freeze.jsonl') if o['category']=='other'}
other=collections.Counter()
for m in walk():
 if m['id'] not in private_delta:continue
 p=m['path']
 other[p if p in ['PROJECT_LOG.md','private/progress-usage.md','design/production/architecture-audit.md'] else 'automation reports' if p.startswith('private/automation-reports/') else 'unclassified']+=1
save(base/'4.3/outside.json',other)
print(other)
def receipt(task,body):
 p=public/task/'receipt.md';head=p.read_text().split('\n## Final reconciliation')[0].rstrip()
 p.write_text(head+'\n\n## Final reconciliation\n\n'+body.strip()+'\n')
receipt('4.1','''The ten approved batches below supersede the early three-batch summary. Each was rehearsed in isolation, approved separately and verified against its own journal. The private approved-batches.json stores the manifest, approval, rehearsal and journal pins. The path-level action history records all before and after digests and the operation index within each manifest.

| Batch | Operations | Spans | Whole files |
| --- | ---: | ---: | ---: |
'''+''.join('| '+b['manifest']+' | '+str(b['count'])+' | '+str(b['ranges'])+' | '+str(b['whole'])+' |\n' for b in batches)+'''
The cumulative action count is 5,498. No other candidate is approved by this receipt. The server ingress proposal was rejected. The canonical session handler is shared by offline execution and older edition readers. Independent absence review remains separate.''')
receipt('4.2','''The cumulative retirement ledger verifies 63 actions, including repeated visits to previously changed paths. The final launch review also removed linked-only eligibility from session and character selection. It blocked new-game host fallback, retained explicit compatible recovery and kept the capability request. Offline initialization, synchronization, DM, updates and backup protocols remain in place. A missing local engine can leave a caller blocked. This pass did not supply replacement gameplay.

Old packaging and interactive test regeneration selectors were reviewed separately from test guards. Existing emulator isolation, signature verification, storage and grant checks remain. Use retired-cumulative.json for the ordered path and digest reconciliation. The original retired.json is the initial batch only.''')
receipt('4.3','''Ten approved batches produced 5,498 verified actions on 5,461 distinct paths. They included 63 guidance actions, 107 gameplay edits or removals and 5,328 inactive copies and generated artifacts. Final checkout verification found 5,334 absent files and 127 edited files. Every path was checked against its latest approved result. Each repeated edit used the preceding result as its input.

The final batch covers six source edits, 100 inactive travel copies, 156 old network callers, 100 creator screens whose link state selected the Start campaign action, and 97 isolated QA outputs. All 97 contained the exact retired client implementation. The test-only Android producer, emulator guards and installed state were excluded. Earlier batches preserved source archives and signed products byte for byte in private inert recovery. Three unrelated smoke-stage packages, mislabeled placeholders and interface studies were outside these removals.

The offline recovery verifier matched each original across 1,123 distinct records and exercised individual inert exports from all nine seals. Original mode and digest remain recorded. The procedure can export only one read-only compressed record per request to isolated custody. It does not launch or reimport any client. The post-freeze metadata delta includes the review tools, private evidence, changed directories, plan and progress records, and automation reports. No live deployment, rollback, enrolled feed, signing material or actual player save was modified.

Run tools/architecture_audit/removal/cumulative.py with --local to reconcile the ten journals, and recover_one.py with --self-test to repeat the recovery checks. The private cumulative.json, removed-cumulative.json, action-history.jsonl, post-freeze.jsonl, outside.json and recovery-pins.json supply the detailed evidence. Earlier results are preserved for reproducibility. No rebuild was performed. Broken consumers and the independent absence challenge remain separate reviews.''')
print(checksum(base/'4.3/cumulative.json'),checksum(base/'4.3/recovery-pins.json'))
