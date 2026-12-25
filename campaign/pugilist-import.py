"""Prepare a private, data-only class pack from the owner's verified 3.5 PDF."""
from pathlib import Path
import csv
import hashlib
import io
import json
import re
import zipfile
from pypdf import PdfReader

BASE = Path(__file__).resolve().parents[1] / 'private'
SOURCE_HASH = '6aaff038e37bb5c2c9ac525412d0bfbc62cb88317db53f225b36689238cb4892'


def read_source():
    with (BASE / 'campaign-search/DND-files.tsv').open() as f:
        source = next(r for r in csv.DictReader(f, delimiter='\t') if
                      r['Drive'] == 'Backup Bitch' and 'Pugilist_Class_v3.5' in r['Name']
                      and r['Name'].endswith('_PF.pdf'))
    with zipfile.ZipFile(source['File path']) as archive:
        data = archive.read(source['Archive member'])
    if hashlib.sha256(data).hexdigest() != SOURCE_HASH:
        raise ValueError('Review changed edition before converting')
    return PdfReader(io.BytesIO(data))


def convert(pdf):
    pages = {i: ' '.join(pdf.pages[i-1].extract_text().split()).replace('T wo', 'Two')
             for i in (2, 3, 7, 11)}
    rows = re.findall(r'(\d+)(?:st|nd|rd|th) \+(\d+) 1d(\d+) (—|\d+)', pages[2])
    progression = [[int(level), int(prof), int(die), 0 if points == '—' else int(points)]
                   for level, prof, die, points in rows]
    if [r[0] for r in progression] != list(range(1, 21)):
        raise ValueError('Missing or reordered progression row')
    for page, features in {2: ['Fisticuffs', 'Strength, Constitution', '1d8 per pugilist level'],
                           3: ['Iron Chin', 'Brace Up', 'The Old One-Two', 'Stick and Move',
                               'Bloodied But Unbowed', 'Dig Deep', 'Haymaker', 'Moxie-Fueled Fists'],
                           7: ['The Sweet Science', 'Cross Counter', 'One, Two, Three, Floor'],
                           11: ['Benjamin Huffman']}.items():
        if not all(feature in pages[page] for feature in features):
            raise ValueError(f'Review source references on page {page}')
    skills = re.search(r'Skills: Choose two skills from (.*?)\. Equipment', pages[2])[1]
    skills = skills.replace(', and ', ', ').split(', ')
    return dict(format='andnd-class-2', id='pugilist', revision=35,
                source='Benjamin Huffman', edition='3.5', digest=SOURCE_HASH,
                options=[dict(kind='class', id='pugilist', name='Pugilist', page=2,
                              rulesPage=3, hitDie=int(re.search(r'Hit Dice: 1d(\d+)', pages[2])[1]),
                              defense=int(re.search(r'AC equals (\d+)', pages[3])[1]),
                              saves=['str', 'con'], skills=skills, progression=progression),
                         dict(kind='subclass', id='sweet-science', parent='pugilist', page=7,
                              name='The Sweet Science', counterCost=2, followCost=1)])


if __name__ == '__main__':
    pack = convert(read_source())
    data = json.dumps(pack, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()
    output = BASE / 'player-content' / 'Pugilist-3.5.json'
    output.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if not output.exists():
        with output.open('xb') as f:
            f.write(data)
        output.chmod(0o600)
    if output.read_bytes() != data:
        raise ValueError('Existing pack differs, review before revision')
    print('PASS verified 3.5 edition, 20 progression rows, pages 2, 3, 7, 11. Class pack SHA-256', hashlib.sha256(data).hexdigest())
