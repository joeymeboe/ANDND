"""Validate all five exact 3 x 2 records, their external handoff and local evidence."""
from pathlib import Path
from runpy import run_path
import re

root = Path(__file__).resolve().parents[1]
validate = run_path(str(root/'tests/characters-tree.py'))['validate']
done = False
batches_done = False
for slug in ('rules-expansion', 'campaign-conversion', 'rules-expansion-modifiers', 'campaign-conversion-batches', 'campaign-conversion-variants'):
    file = root/f'design/{slug}-brain-tree.md'
    doc = file.read_text()
    counts, ready = validate(doc, branches=3)
    lines = re.findall(r'^\| (?:root|[0-9.]+) \|.*$', doc, re.M)
    for line in lines:
        key, *_, state, evidence = [s.strip() for s in line.strip('|').split('|')]
        if slug.startswith('campaign-conversion') and key=='3.1' and state not in {'planned','blocked'} and not done:
            raise ValueError('Rules root has not been verified')
        if slug=='campaign-conversion-variants' and state not in {'planned','blocked'} and not (done and batches_done):
            raise ValueError('Supplement requires both preceding roots')
        if slug=='campaign-conversion-batches' and key=='root':
            batches_done = state=='complete'
        if state=='complete':
            refs = re.findall(r'\]\((\.\./evidence/[^)]+)\)',evidence)
            if not refs or not all((file.parent/path).is_file() and (file.parent/path).stat().st_size for path in refs):
                raise ValueError('Missing evidence in '+slug+' '+key)
        if slug.startswith('rules-expansion') and key=='root':
            done = state=='complete'
    print('PASS',slug,'9 SMART leaves, 4 integrations, 13 ordered windows.',dict(counts))
    for task in ready:
        print('Eligible',task)
print('Structure and evidence presence only. Rerun behavior checks independently.')
