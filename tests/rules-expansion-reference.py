"""Read-only check of the verified local 2014 book and original feature flags."""
from hashlib import sha256
from pathlib import Path
import json


def check(value):
    if not value:
        raise ValueError('Unexpected reference revision')


def main():
    private = Path(__file__).resolve().parents[1]/'private'
    index = private/'campaign-search/DND-files.tsv'
    book = Path(index.read_text().splitlines()[6921].split('\t')[5])
    h = sha256()
    with book.open('rb') as stream:
        for block in iter(lambda:stream.read(1<<20),b''):
            h.update(block)
    check(h.hexdigest()=='1eaec135c30e7adc30f48cbe0ecf6a636e988d0262724058ad9046846f0798ed')
    raw = (private/'campaigns/stage8/queue/review-queue.json').read_bytes()
    check(sha256(raw).hexdigest()=='a8688b9de686e4f4edb3749fc5d64f0af1bf4926201399fdfc16334b708254ba')
    data = json.loads(raw)
    feature = 'check.modifiers'
    check(data['rules'][feature]=='partial')
    check(sum(feature in row['requirements'] for row in data['pages'].values())==21)
    print('PASS pinned 2014 reference and 21 potential modifier pages. Review status unchanged.')


if __name__=='__main__':
    try:
        main()
    except Exception:
        raise SystemExit('FAIL local reference or review scope changed.') from None
