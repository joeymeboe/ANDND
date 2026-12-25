"""Start from the map request. Reopen the selected crops on two original page renders."""
from collections import Counter
from pathlib import Path
from PIL import ImageOps
import sys,json,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_control_titles as X
from atlas import g,require,L,pin

def run():
    pending,owners,panels,source=X.inputs()
    u,l,path=L.inputs();data=X.verified();prior=X.T.verified()
    require(data['requests']=={k:g.checksum(v) for k,v in pending.items()})
    if '--rebuild' in sys.argv:require(data==X.build())
    follow='--followup' in sys.argv
    if follow:
        earlier=data
        data=X.further()
        if '--rebuild' in sys.argv:require(data==X.followup())
        require(prior['held'].keys()==data['rows'].keys()|data['held'].keys()|earlier['rows'].keys())
        require(len(data['rows'])+len(data['held'])+len(earlier['rows'])==len(prior['held']))
        pending={}
        for f,frame in panels['frames'].items():
            targets=[t for t in frame['keys'] if owners['aliases'][t] in data['rows']]
            if targets:pending[f]=dict(review=targets,permissions=frame['permissions'])
        reader=X.FurtherReviewer(source['revision'])
        older=X.Reviewer(source['revision'])
    else:
        reader=X.Reviewer(source['revision'])
        older=X.T.Reviewer(source['revision'])
    stats=Counter();found=set();audited=set()
    def deny(f,*args):
        try:f(*args)
        except ValueError:stats['denials']+=1;return
        raise AssertionError
    deny(X.Reviewer,'wrong')
    for key,r in (source['holds']|source['approved']).items():
        if r['identity'] not in data['rows']:deny(reader.locate,'map-citations',r['scope'],r['identity'])
    api,handle=X.O.engine()
    pages=X.O.readings(u,l)
    try:
        with L.pdf.PdfDocument(path) as doc:
            for frame,item in pending.items():
                require(not item['permissions'])
                if not item['review']:stats['noNamedKey']+=1
                for name in item['review']:
                    ref=panels['references'][name];identity=ref['identity'];k=ref['unit']
                    scope=ref['scope'];audited.add(identity)
                    require(identity in prior['held'])
                    marks={z['frame'] for z in ref['observations']}
                    if len(marks)!=1:
                        require(data['held'][identity]=='multiple-frames' and frame in marks)
                        stats['repeatedRequests']+=1;continue
                    answer=reader.locate('map-citations',scope,identity)
                    require(answer['frame']==frame and marks=={frame} and answer['figure']==panels['frames'][frame]['plate'])
                    require(answer['permissions']==[] and answer['status']=='citation-only'
                            and answer['source']==g.checksum(source['holds'][name]))
                    require(identity not in found and owners['owners'][identity]['frames']==[frame]);found.add(identity)
                    row=data['rows'][identity];sample=data['samples'][identity]
                    require(row['previous']==g.checksum(prior['held'][identity]) and row['sample']==g.checksum(sample))
                    require(not sample['conflict'] and set(sample['renders'])=={'pdfium','poppler'})
                    first,second=X.candidate(pages[k]['layers'][0]['words'],name)
                    require(sample['cue']==g.checksum([first,second]))
                    for tool in ['poppler','pdfium']:
                        page=doc[u[k]['pdf']-1]
                        try:
                            image=X.poppler(path,u[k]['pdf'],5) if tool=='poppler' else X.raster(page,5)
                        finally:page.close()
                        try:
                            for which,priorWord,expected in [('title',second,X.clean(second[5])),('key',first,name.casefold())]:
                                record=sample['renders'][tool][which]
                                crop=ImageOps.expand(image.crop(record['bounds']),border=22,fill=255)
                                if record['variant']==0:crop=ImageOps.autocontrast(crop)
                                opt=X.O.words(api,handle,crop,5,record['mode'])
                                require(g.checksum(opt)==record['cut'])
                                hit=opt['words'][-1 if which=='title' else 0]
                                require(X.clean(hit[5])==expected and pin(expected)==record['token'])
                                require(hit[4]==record['score'] and hit[4]>=60 and X.iou(record['box'],priorWord)>=350)
                                stats['independentCuts']+=1
                        finally:image.close()
                    deny(older.locate,'map-citations',scope,identity)
                    deny(reader.locate,'map-citations',scope+'!',identity)
                    deny(reader.locate,'map-citations',scope,name)
                    for wrong in ('map','scale','movement','placement','actor','story'):
                        deny(reader.locate,wrong,scope,identity)
    finally:api.TessBaseAPIDelete(handle)
    require(found==data['rows'].keys())
    if follow:
        require(audited==found and len(found)==6 and stats['independentCuts']==24)
        print('PASS',json.dumps(dict(stats,additional=len(found),total=536-len(data['held']),
            retained=Counter(data['held'].values()),permissions=0),sort_keys=True))
        print('Further title supplement',X.REMAINING)
        return
    require(audited==found|data['held'].keys() and len(found)==3 and len(audited)==4 and stats['independentCuts']==12)
    print('PASS',json.dumps(dict(stats,requests=len(pending),distinct=len(audited),newCitations=len(found),
        retained=len(prior['held'])-len(found),locations=0,walking=0),sort_keys=True))
    print('Scoped citation supplement',X.TITLES)
    print('Same page images rendered by two local engines. No text correction, physical mark, measurement, placement or travel granted.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
