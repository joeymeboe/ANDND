"""Reconcile text code identities independently from parser successes and summarize evidence."""
from index import p,out,types
from collections import Counter
import json
base=p.base
def get(path):return json.loads((base/path).read_text())
files=['members','supplement','builds','provenance']
inputs=[base/('1.3/'+n+'.jsonl') for n in files]
rows={r['id']:r for f in inputs for r in p.read(f) if r['status']=='approved' and r.get('format') in types}
folders=['','payloads/','supplement/','late/']
aliases={r['id']:r for n in folders for r in p.read(out/(n+'aliases.jsonl'))}
assert not rows.keys()-aliases.keys()
assert all(aliases[key]['sha256']==item['sha256'] for key,item in rows.items())
projections=[k for k in aliases.keys()-rows.keys() if not k.startswith(('part:','template:'))]
summaries=[get('2.3/'+n+'summary.json') for n in folders+['commonjs/']]
counts=sum((Counter(x['counts']) for x in summaries),Counter())
proof=dict(classified=len(rows),formats=Counter(r['format'] for r in rows.values()),aliases=len(aliases),unmatched=projections,totals=counts,
    pins={str(f):p.sha(f.read_bytes()) for f in inputs},syntheticParts=get('2.3/payloads/proof.json')['parts'],
    rulesVersion=get('2.1/rules.json')['sha256'],syntax='CommonJS overlay for initial returns. Original unresolved /*TABLE*/ generator placeholder matched stage.cjs:37. Separate static-body projection in supplement bypasses only the slot. tests/seamless-log.cjs:10–27 concatenated source is not standalone JS. Recovered body and two imports separately.',
    limitations=['Symbols and effect candidates can repeat across execution contexts, parser overlays and generated subjects. Never sum as unique code or operational coverage.','Root snapshots and member text classes only. See 1.3 decoders, 1.4 provenance, aliases, opaque cases and external scripts. Static calls require review.'])
p.save(out/'coverage.json',proof)
print(counts,proof['classified'],len(projections))
def receipt(node,body,inputs,task,repeat,solution):
    d=p.public/node
    marker=' · '.join(p.sha((base/file).read_bytes())[:16] for file in inputs)
    (d/'receipt.md').write_text(f'''# {node} · Provisional evidence

{body}

The input and result digest prefixes are {marker} in the order shown below.

'''+''.join('- `'+x+'`\n' for x in inputs)+'''
Code76 prepared the checks, investigated mismatches and reviewed representative controls. Cached input, uncached input and output token readings are unavailable. No service connection, player record, deployment or implementation modification. Independent integration and unresolved reviews remain open.
''')
    p.save(d/'automation.json',[dict(task=task,agent='code76',repeat=repeat,solution=solution,status='implemented')])
receipt('2.3',f'''Run the Python scripts index, recover, reverse, native, java, payloads, additions, late and report under tools/architecture_audit/code with bytecode writes disabled. The original index and supplemental parses are distinct layers.

All {len(rows):,} approved source identities across the selected script, markup, service and data formats join by ID and SHA-256. The first layer has 639,777 symbol rows and 4,291,047 effect, reference and literal candidates. A second parse handled CommonJS top-level returns. Two templates have separately reviewed static fragments. The nested payload scan mapped 43,372 statement and factory occurrences across 306 script digests into 2,169 distinct parts. The JDK syntax parser recorded 490 methods and 76 lambdas in 41 distinct Java units. All 29 distinct shell units passed syntax-only parsing.

Review 29,142 computed call candidates, 23,997 definitions with no name reference, 42,992 unmatched relative-import contexts and shell expansion. These are investigation counts, not proof of unused or unsafe code. The generated-asset records and supplemental aliases keep context. External bindings, data semantics and unclassified inputs remain open.''',['1.3/members.jsonl','2.3/coverage.json','2.3/reverse.json','2.3/java.json'],'2.3','Parsing repeated historical packages, stages and templates','Index approved bytes by digest, split parsed bundles into reusable statements and retain every context ID.')
receipt('2.4','''Run python3 -B tools/architecture_audit/code/authority.py. Reviewed 6 route families and 43 source proposals against syntax spans. The two built-in and standard readers have competing command, combat, rest, state and persistence paths. The shared rendering layer does not resolve that conflict. The one-way handoff creates fresh state, gates movement on the ending and does not write the returning party back. Installed-content play requires desktop decisions. A desktop injection and older players add alternative menus and reducers.

Challenge 7,573 exact and 1,017 normalized clone groups with at least 80 source units. Review smaller definitions in the full index. Preserve authoritative source facts, lawful restrictions, recovery and storage interfaces. No proposal approves deletion or certifies semantic equivalence.''',['2.3/coverage.json','2.4/authority.json'],'2.4','Repeated tracing of dispatch, storage and mutation candidates','Join candidate functions and source identities to owner paths and variant aliases.')
receipt('3.1','''Run node tools/architecture_audit/code/census.cjs followed by catalog.cjs in the same directory. The public builder and advancement checks recorded 436 profiles across 15 classes and both seats. Independent source tables add 119 class records, 92 race records, 29 feat records, 42 alternate feat keys, 13 Mystic records, 592 power-price records, 479 spell definitions and 649 grant groups. The counts overlap. The Clairvoyant stop after level three matches the documented scope for both seats.

The prior price and class catalog checks rejected changed input pins. Retain historical decisions separately. Of 2,049 distinct owner lookup keys, 1,533 lacked exact literal candidates in the selected modules. This does not prove absence. Resolve dynamic mappings, higher histories, legal conditions, rare combinations and selected grants independently.''',['2.1/rules.json','3.1/expected.json'],'3.1','Comparing original choices, projected sheets and available actions by hand','Join source tables and independent earned profiles across both seats. Track pin failures and explicit exclusions.')
receipt('3.2','''Run node tools/architecture_audit/code/actions.cjs. Six synthetic House cases exercised Exaltation separately in exploration and combat. The same earned discipline remained stored but the action disappeared in both contexts for the mine and Village. Both seats still used an alternative protective action and saved the resulting state. Twelve paired Psionic Blast and Brace controls resolved and restored with matching action menus and logs. All 90 turn menus were reached. Two linked arrival cases retained spent resources and rejected missing outcomes and conflicting retries.

These are source-level calls into production reducers and mock state. A measured House room and a standard fixture supplement the actual mine and Village readers. One loss is explicitly confirmed. The remaining 2,048 lookup identities require applicability and independent disposition, including triggers, online recovery, older saves and all lawful restrictions. No on-device or visual acceptance is claimed.''',['3.1/expected.json','3.2/actions.json'],'3.2','Repeating equivalent hero and ally menu, resource and replay checks','Use deterministic synthetic parties, matched exploration and combat probes, and positive and negative controls.')
