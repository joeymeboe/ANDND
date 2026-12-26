"""Compile current choices against the frozen price and capability indexes.
No application code, saved records or generator from an earlier project is read.
"""


def compile_rows(read, check):
    declarations = read('packs/instants.json', 'reviewed talent clauses')
    catalog = read('1.2/sources.json', 'ability source facts',
                   'f3d7debcdeed28362b089358ef8c29ce4ac8bde90f1aa81268a2974f6aed65a4')
    obligations = read('5.2/coverage.json', 'disposition per price',
                       '74e1ff616fce0aed61374b3df8b53991337aa674bf96828fd9cf18a2b68b4c82')
    seen = set()
    records = []
    for row in declarations:
        check(set(row) == {'id','label','row','page','save','die','types','dice'}, 'unknown clause')
        key, n = row['id'], row['row']
        check(type(n) is int and n >= 0 and key not in seen, 'duplicate or invalid record')
        seen.add(key)
        source = catalog['prices'][n]
        mode = obligations['powerModes'][key+'/'+key]
        check(mode['table']=='prices' and mode['rows']==[n] and mode['earned'] and not mode['holds']
              and obligations['priceIndex'][n]==['prices',n,key,key,0,'witness'], 'unresolved mode')
        target = source['target']
        check(source == dict(concentration=False,cost=0,duration='instant',holds=[],min=1,mode=key,
                             page=row['page'],power=key,source='UA',target=target,timing='action')
              and target == dict(kind='creature',max=1,range=target['range'],sight=True)
              and type(target['range']) is int and target['range']>0, 'unsupported price or shape')
        check(row['types'] and len(set(row['types']))==len(row['types']) and
              set(row['types']) <= {'acid','cold','fire','lightning','thunder','psychic'}
              and row['save'] in ('str','dex','con','int','wis','cha')
              and row['die'] in (4,6,8,10,12)
              and row['dice']==[[1,1],[5,2],[11,3],[17,4]], 'unsupported resolution')
        records.append(dict(**row, target=target, timing=source['timing'], cost=source['cost'],
                            field='mystic-talents', via='talents', policy='roll.save'))
    check(records, 'empty set')
    return records
