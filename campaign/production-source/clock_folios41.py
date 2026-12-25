"""Complete the six unresolved clock citations without enrolling any event."""
from copy import deepcopy
import re
import delayed_context37 as D
import condition_folios40 as F
from atlas import L,g,require
from atlas_rulebook import bound

Z=F.Z
NAME='clock-folios41'
REVIEW='3fd32c179f1af0a6a9ef04eddcc10300ed9c7a63e092fe463ec98552d4610de9'
INPUTS=[D.DIGEST,REVIEW,*D.INPUTS,Z.X.ENGINE,Z.X.LEPT,Z.X.MODEL,Z.X.INVENTORY]

def build():
    u,l,path=L.inputs()
    rev=l['revision']
    index=D.P.lexicon(u,l)
    scans=Z.X.readings(u,l)
    old=D.verified()
    selected=bound('clock-review41',REVIEW)
    require(rev==old['revision']==selected['revision'] and selected['parent']==D.DIGEST and not selected['permissions'])
    held={k:r for k,r in old['rows'].items() if r['lane']=='unresolved'}
    require(held.keys()==selected['rows'].keys() and len(held)==6)
    rows={}
    api=Z.X.engine()
    try:
        with L.pdf.PdfDocument(path)as doc:
            for key,r in held.items():
                decision=selected['rows'][key]
                mode=decision['mode']
                k=r['unit']
                start,end=decision['run']
                w=scans[k]['layers'][0]['words']
                z=[t[5]for t in w[start:end]]
                require(g.checksum(r)==decision['basis'] and g.checksum(w[start:end])==decision['source'])
                require(not r['nearby'] and not r['permissions'] and r['period'] is None)
                cue=r['cue']
                ns=[v[6]for v in index[k]['spans'] if cue['start']<=v[0]<cue['end']]
                require(ns==list(range(ns[0],ns[-1]+1)) and start<=ns[0]<=ns[-1]<end)
                require(' '.join(w[i][5] for i in ns)==u[k]['text'][cue['start']:cue['end']])
                offset=ns[0]-start
                period=None
                if mode=='recurrence':
                    require(offset==0 and z[:2]==['Each','time'] and z[-1].endswith(','))
                    require(sum(x.endswith(',') for x in z)==1)
                else:
                    require([x.lower() for x in z[offset:offset+4]]==['at','the','end','of'])
                    if mode=='duration':
                        require(z[0]=='If' and z[offset-3]=='for' and z[offset-1]=='hours.'
                                and z[offset+4:offset+7]==['that','time,','or'] and z[offset+8:offset+10]==['sooner','if'])
                        m=re.fullmatch(r'([1-9])d(4|6|8|10|12|20)',z[offset-2])
                        require(m)
                        period=dict(count=int(m[1]),sides=int(m[2]),unit='hour')
                    elif mode=='document':
                        require(z[0].lower()=='section' and offset==1 and z[-2].endswith('-')
                                and z[-2][:-1]+z[-1]=='chapter).')
                    elif mode=='object':
                        require(offset==5 and z[:2]==['with','a'] and z[9]=='his'
                                and all(re.fullmatch('[a-z]+',v)for v in z[2:-1]) and z[-1].endswith('.'))
                    else:require(mode=='completion' and offset==0 and z[4]=='the' and z[5].endswith(','))
                weak=[i for i in range(start,end) if w[i][4]<75]
                if weak:
                    require(mode=='recurrence' and weak==[start+2,start+3])
                    s=u[k]['text']
                    a=cue['start']
                    require(s[a:a+len(' '.join(z))]==' '.join(z))
                page=doc[u[k]['pdf']-1]
                try:
                    require(page.get_rotation()==0)
                    cl,_,_,ct=page.get_bbox()
                    ml,_,_,mt=page.get_mediabox()
                    scale=6 if weak else 4
                    renders=[(Z.raster(page,5),5,0,0),(Z.poppler(path,u[k]['pdf'],scale),scale,cl-ml,mt-ct)]
                finally:page.close()
                proof=[]
                for x,y in F.lines(w,start,end,minimum=55 if weak else 75):
                    # Use neighboring text on the weak line. Require agreement
                    # on the entire crop and retain only the recurrence span.
                    limit=y+3 if weak else y
                    require(all(abs(w[n][1]-w[x][1])<=17 for n in range(y,limit)))
                    line=w[x:limit]
                    pair=[Z.compare_line(api,line,line,*params)for params in renders]
                    require(min(s['confidence']for s in pair)>=80)
                    proof.append(dict(bounds=[x,y],crop=[x,limit],checks=pair))
                for img,*_ in renders:img.close()
                rows[key]=dict(group=r['group'],basis=g.checksum(r),run=decision['run'],proof=proof,period=period,
                    mode=mode,activation=None,writer=None,permissions=[],audience=[])
    finally:api[0].TessBaseAPIDelete(api[1])
    return dict(revision=rev,format='clock-folios.1',inputs=INPUTS,rows=rows,permissions=[],authority='source-only')

DIGEST='b3eee68a58265558b419ed6d9cffdbd1bf737384ce58b65ec0af282197c466f0'

def verified(revision):
    d=bound(NAME,DIGEST)
    require(d['revision']==revision and d['inputs']==INPUTS and d['authority']=='source-only' and not d['permissions'])
    return d

class Editor:
    def __init__(self,revision):
        self._source=D.R.Editor(revision)
        self._old=D.Editor(revision)
        self._rows=verified(revision)['rows']
        self._revision=revision
    def bind(self,raw,role,group,head):
        require(role=='source' and type(group)is int)
        existing=self._old.bind(raw,role,group,head)
        source=self._source.restore(raw,role,group)
        available={e['token']for e in source['issues']if e['state']=='withheld' and e['owner']=='story'}
        used={e['token']for e in existing.offers()}
        rows={}
        for key,r in self._rows.items():
            if r['group']!=group:continue
            token=g.checksum([D.R.J.E.B.BUNDLE,self._revision,role,group,key])
            require(token in available-used)
            proof=g.checksum([DIGEST,source['edition'],group,head,key,token,r])
            ticket=dict(receipt=proof,token=token,mode=r['mode'],period=r['period'],permissions=[])
            rows[proof]=ticket
        return Cases(head,rows)

class Cases:
    def __init__(self,head,rows):
        self._head=head
        self._rows=rows
    def offers(self):return deepcopy(list(self._rows.values()))
    def compare(self,head,ticket,observation):
        require(head==self._head and type(ticket)is dict and type(ticket.get('receipt'))is str
                and ticket['receipt'] in self._rows)
        t=self._rows[ticket['receipt']]
        require(g.encode(t)==g.encode(ticket))
        mode=t['mode']
        if mode in ('object','document'):
            require(observation is None)
            status='not-temporal'
        elif mode=='duration':
            require(type(observation)is dict and set(observation)=={'elapsedSeconds','faces','early','started'})
            faces=observation['faces']
            start=observation['started']
            early=observation['early']
            elapsed=observation['elapsedSeconds']
            require(all(x is None or type(x)is bool for x in (start,early)))
            if start is not True:
                require(faces is None and elapsed is None and early is None)
                status='absent' if start is False else 'pending'
            else:
                require(elapsed is None or type(elapsed)is int and 0<=elapsed<2**53)
                require(faces is None or type(faces)is list and len(faces)==t['period']['count'] and
                        all(type(x)is int and 1<=x<=t['period']['sides'] for x in faces))
                reached=None if elapsed is None or faces is None else elapsed>=3600*sum(faces)
                status='stop-reference' if early or reached else 'pending' if None in (early,reached) else 'before'
        else:
            require(mode in ('recurrence','completion') and (observation is None or type(observation)is bool))
            status='pending' if observation is None else 'observed' if observation else 'absent'
        return dict(status=status,receipt=g.checksum([t,observation,status]),permissions=[],audience=[],writer=None,
                    activation=None,clock=None,report=None,priority=None)
