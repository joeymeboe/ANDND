"""Construct the earned registration and price ladder from inert source rows."""


def compile_rows(read, check, stamp):
    rows = read('packs/priced.json', 'immediate priced effects')
    source = read('1.2/sources.json', 'priced ability facts',
                  'f3d7debcdeed28362b089358ef8c29ce4ac8bde90f1aa81268a2974f6aed65a4')
    ledger = read('5.2/coverage.json', 'dispositions by price',
                  '74e1ff616fce0aed61374b3df8b53991337aa674bf96828fd9cf18a2b68b4c82')
    definitions, entries, used = [], [], set()
    for row in rows:
        check(set(row)=={'id','label','parent','mode','page','rows','operation','kind','die'},
              'unrecognized instant fields')
        k, parent, mode = row['id'], row['parent'], row['mode']
        check(k=='power.'+mode and k not in used and type(row['die']) is int and
              row['die'] in (4,6,8,10,12) and row['label'].strip(), 'invalid priced effect')
        used.add(k)
        record = ledger['powerModes'][parent+'/'+mode]
        check(record['table']=='prices' and record['rows']==row['rows'] and record['earned']
              and not record['holds'] and not record['held54'], 'unresolved mode')
        target = source['prices'][row['rows'][0]]['target']
        if row['operation']=='health.restore':
            check(row['kind']=='healing' and target==dict(kind='creature',max=1,range='touch'),
                  'unsupported restoration')
        else:
            check(row['operation']=='health.harm' and row['kind'] in ('acid','cold','fire','psychic')
                  and target==dict(kind='creature',max=1,range=target['range'],sight=True)
                  and type(target['range']) is int and target['range']>0, 'unsupported damage')
        tiers = []
        for cost,n in enumerate(row['rows'],1):
            item = source['prices'][n]
            check(ledger['priceIndex'][n]==['prices',n,parent,mode,cost,'witness']
                  and any(n in earned for _,earned in record['earned'])
                  and item==dict(concentration=False,cost=cost,duration='instant',holds=[],
                    min=item['min'],mode=mode,page=row['page'],power=parent,source='UA',
                    target=target,timing='action') and type(item['min']) is int and item['min']>=1,
                  'unsupported, unearned or inconsistent price '+str(n))
            tiers.append(dict(id='price.p'+str(cost), cost=cost, level=item['min']))
        term = dict(id=k,label=row['label'],source='discipline.'+parent,requires=['grant.learned'],
                    priceUnit='rook.resolve',currency='pool.psi',unit='rook.guard',timing='time.action',
                    operation=row['operation'],kind=row['kind'],die=row['die'],tiers=tiers,
                    target=target['kind'],touch=target['range']=='touch',
                    reach=5 if target['range']=='touch' else target['range'])
        definitions.append(term)
        entries.append(dict(id=k,parent=parent,mode=mode,issuer='owner.selection',
                            edition='andnd.instant-v1',source=term['source'],terms=stamp(term),
                            fields=['mystic-bonus','mystic-disciplines']))
    check(entries, 'no priced definitions')
    return definitions, entries
