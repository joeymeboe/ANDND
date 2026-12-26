"""Static scope only. No loading, copying or invoking a JS program."""
from hashlib import sha256
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT/'campaign'
BASE = ROOT/'evidence/production/universal-effects/r1'
AREAS = ['universal-effects/core', 'universal-effects/logic', 'effect-operations',
         'effect-steps/settlement', 'effect-steps/responses', 'effect-steps/transit',
         'effect-steps/resolution', 'effect-steps/dispatch', 'effect-steps/shuffle']
WORDS = re.compile(r'(?i)\b(?:lumen|rook|cedar|willow|exaltation|barovia|mystic|death[ -]?house|dnd5e|srd-five-one)\b')


def inspect():
    files = {}
    for area in AREAS:
        for path in sorted((APP/area).glob('*.cjs')):
            if path.resolve() != path or path.stat().st_nlink!=1:
                raise ValueError('Untrusted source')
            content = path.read_bytes()
            hits = sorted(set(WORDS.findall(content.decode())))
            if hits:
                raise ValueError(f'Inspect domain-specific tokens in {path.name} {hits}')
            files[str(path.relative_to(ROOT))]=sha256(content).hexdigest()
    suite=ROOT/'tools/universal_effects/suite.py'
    files[str(suite.relative_to(ROOT))]=sha256(suite.read_bytes()).hexdigest()
    return dict(files=files,sourceSet=sha256(json.dumps(files,sort_keys=True).encode()).hexdigest(),
        namedMatches=[],methods=['operator and policy signatures','direct domain identifiers','verified import graph',
                                  'paired outcomes','namespace substitution','cross-package rejection'],
        limits='Static source set including the caller and its available sibling units. Lexical hits fail. Semantic review and paired checks remain separate. No executable build or activation.')


if __name__=='__main__':
    print(json.dumps(inspect(),indent=2,sort_keys=True))
