"""Private cross-check of printed figure attribution. No room geometry or routes."""
import re
from atlas import ATLAS,IMAGES,L,g,get,require,trusted,pin
from atlas_identities import graph,key,IDENTITIES,FOLDER
from atlas_lexicon import lexicon,locate,LEXICON
from atlas_review3 import stored

SURVEY='c07bcad6949682da81aaebf1f9f95e98afcff5c05be66c406a71a00cb7332747'
PANELS='f2ee94d0b1cf5bb32752b7875e8ef7cca75a908f0551900985b8f1d1faa9dcb5'

def registers(rev):
    folder=g.P/'production-maps'
    g.src.ensure_private(folder,True)
    def read(name,expected):
        path=folder/(name+'-'+rev+'.json')
        g.src.ensure_private(path)
        require(g.digest(path)==expected)
        return g.read(path)
    return read('survey-groups',SURVEY),read('panel-review',PANELS)

def folded(s):
    return re.sub('[^a-z0-9]','',s.lower())

def citation(e,unit,meta,words,doc):
    """Reopen both complete and range-specific survey references at their original offsets."""
    start,end=e['span']
    require(0<=start<end<=len(unit['text']) and unit['pin']==e['source']==meta['source'])
    require(all(a>=end or b<=start for a,b in (d['source'] for d in meta['disagreements'])))
    raw=unit['text'][start:end]
    require(pin(raw)==e.get('pin',e.get('digest')))
    # The optical index deliberately omits punctuation-only words. Preserve
    # the full source pin, then bind the lexical part independently.
    core=re.search(r'[A-Za-z0-9].*[A-Za-z0-9]',raw)
    require(core and len(folded(raw))>=6)
    a,b=start+core.start(),start+core.end()
    proof=locate(words,a,b)
    require(proof and folded(raw)==folded(unit['text'][a:b]))
    page=doc[unit['pdf']-1]
    try:
        text=page.get_textpage()
        try:comparison=text.get_text_bounded()
        finally:text.close()
    finally:page.close()
    require(pin(comparison)==meta['comparison'] and folded(comparison).count(folded(raw))==1)
    require(e['comparison']==(pin(folded(raw)) if 'digest' in e else pin(comparison)))
    return dict(unit=unit['id'],span=[start,end],signature=pin(raw),secondary=pin(comparison),proof=proof)

def assemble():
    units,layout,path=L.inputs()
    rev=layout['revision']
    survey,panel=registers(rev)
    pages={p['unit']:p for p in layout['units']}
    words=lexicon(units,layout)
    roots=graph()
    review=stored()
    figures={f['id']:f for f in get('anchors')['figures']}
    anchors={a['id']:a for a in get('anchors')['keys']}
    regions={r['id']:r for r in get('regions')['regions']}
    require(survey['format']=='andnd.survey-scope.1' and survey['authority']==panel['authority']=='review-only')
    require(survey['source']==ATLAS and survey['panels']==PANELS and not survey['approvals'])
    require(roots['revision']==panel['reviewed']['revision']==survey['revision']==rev)
    imgs={i['unit']:i for i in trusted('atlas-images',IMAGES)['records']}
    pending={s['id']:s for s in survey['leads']}
    plates={}
    for item in panel['evidence']:
        f,k=item['id'],item['unit']
        fig=figures.pop(f)
        u=units[k]
        frame=imgs[k]
        require(k==fig['unit'] and fig['kind']==item['kind'] and f in u['figures'] and f in frame['labels'])
        require(u['section']==item['region'] and f in regions[u['section']]['figures'])
        require(item['source']==u['pin'] and not frame['allow'])
        x=frame['render']
        require(item['raster']==x['raster']==pages[k]['raster']['pin'])
        if item['state']=='pending':
            require(pending.pop(f)==dict(id=f,unit=k,source=u['pin'],raster=x['raster'],secondRaster=x['independent']))
            role='survey'
        else:
            require(item['state']=='reference')
            role='reference'
        plates[f]=dict(region=u['section'],unit=k,source=u['pin'],raster=x['raster'],
                      second=x['independent'],role=role,record=g.checksum(item))
    require(not figures and not pending)
    sections={r['id']:r for r in survey['regions']}
    scopes={};approved={};holds={}
    with L.pdf.PdfDocument(path) as doc:
        for s in survey['scopes']:
            sid=str(s['id'])
            r=s['region']
            require(sid not in scopes and s['model'] is None and s['authority']=='review-only')
            require(not sections[r]['approved'] and s['id'] in sections[r]['scopes'])
            require(s['figures'] and all(plates[f]['role']=='survey' and plates[f]['region']==r for f in s['figures']))
            require(s['evidence'] and all(units[e['unit']]['section']==r for e in s['evidence']))
            citations=[citation(e,units[e['unit']],pages[e['unit']],words[e['unit']],doc) for e in s['evidence']]
            for c in citations:
                start,end=c['proof']['indices']
                require(not any(start<=n<end for n,_ in review['pages'][c['unit']]['exceptions']))
            if s['panels']:
                row,=[e for e in panel['ranges'] if sorted(e['keys'])==sorted(s['keys'])]
                require(row['anchor'] in s['evidence'])
                require(row['status'] in (('single','single-after-image-review') if len(s['panels'])==1 else ('panel-set',)))
                require(row['plans']==s['panels'] and sorted(row['figureCandidates'])==sorted(s['figures']))
            scopes[sid]=dict(region=r,source=g.checksum(s),figures=s['figures'],citations=citations,
                             panels=s['panels'],parent=s['parent'])
            for tag in s['keys']:
                x=anchors.pop(tag)
                unit=x['unit']
                require(tag in regions[r]['keys'] and tag in units[unit]['keys'] and units[unit]['section']==r)
                ident=key('anchor',x['kind']+'/'+tag)
                node=roots['anchors'][ident]
                require(node['kind']==x['kind'] and node['unit']==unit)
                binding=dict(scope=sid,unit=unit,kind=x['kind'],identity=ident,source=units[unit]['pin'])
                if len(s['figures'])!=1 or len(s['panels'])>1:
                    holds[tag]=dict(binding,reason='multiple')
                elif x['status']=='bounded.partial':
                    holds[tag]=dict(binding,reason='partial')
                else:
                    require(x['status'] in ('heading.anchors','pilot.reviewed'))
                    approved[tag]=dict(binding,figure=s['figures'][0])
    require(not anchors and len(plates)==43 and len(approved)+len(holds)==536)
    return dict(format='andnd.source-attribution.1',revision=rev,authority='citation-only',
                inputs=[SURVEY,PANELS,ATLAS,IMAGES,IDENTITIES,LEXICON],permissions=[],plates=plates,
                scopes=scopes,approved=approved,holds=holds)

SCOPE='f6a9c5a8ec8ccbde0d2ea034ad9c223bc70d103b13776a1280238da1a0fb2e7b'

def source_index():
    g.src.ensure_private(FOLDER,True)
    path=FOLDER/'scope.json'
    g.src.ensure_private(path)
    require(g.digest(path)==SCOPE)
    return g.read(path)

def select(data,role,revision,region):
    """A one-region lookup. Omit all uncertain keys, unreleased figures and source prose."""
    require(role=='map-citations' and g.checksum(data)==SCOPE and data['revision']==revision)
    accepted={}
    for tag,x in data['approved'].items():
        entry=data['scopes'][x['scope']]
        if region!=entry['region']:continue
        f=x['figure']
        plate=data['plates'][f]
        require(plate['role']=='survey' and plate['region']==region and entry['figures']==[f])
        accepted[tag]=dict(x,attribution=entry['source'],figureUnit=plate['unit'],
                           raster=plate['raster'],independent=plate['second'])
    require(accepted)
    return dict(format=data['format'],revision=revision,region=region,authority='citation-only',
                permissions=[],source=SCOPE,keys=accepted)

def project(role,revision,region):
    return select(source_index(),role,revision,region)

def accept(packet,revision,region):
    require(g.encode(packet)==g.encode(project('map-citations',revision,region)))
    return True
