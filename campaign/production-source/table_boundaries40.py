"""Reconcile terminal labels with adjacent result text. No rolls or disclosures."""
from atlas import L,g,require,pin
from atlas_rulebook import bound
import atlas_current as K
import atlas_results as R
import re

C=K.C
NAME='table-boundaries40'
INPUTS=[K.CURRENT,C.CELLS,R.CELLS,R.TABLES,R.INVENTORY]
def tables():
    return {g.checksum([s['unit'],t]):(s['unit'],t) for s in R.trusted('atlas-tables',R.TABLES)['sections']
            for t in s['dice']if t['state']=='intervals'}

def build():
    units,l,path=L.inputs();prior=C.verified();cells=R.read();all_tables=tables()
    labels={g.checksum(['cell',uid,[token,i]]):(token,i)for token,(uid,t) in all_tables.items() for i in range(len(t['rows']))}
    affected={labels[key][0]for key in prior['held']}
    require(len(affected)==2)
    groups={key:int(group)for group,section in C.E.verified()['groups'].items()for key in section['issues']}
    pages=sorted({units[all_tables[table][0]]['pdf']for table in affected})
    frames=R.readings(units,l);out={}
    with L.pdf.PdfDocument(path)as doc,R.pdfplumber.open(path,pages=pages)as second:
        for table in sorted(affected):
            uid,t=all_tables[table];page=units[uid];number=page['pdf']
            other,=[s for s in second.pages if s.page_number==number]
            p=doc[number-1];tx=p.get_textpage()
            try:
                cl,_,_,ct=p.get_bbox()
                _,ys,x,top,s=R.primary(p,tx,t)
                words=frames[uid]['layers'][0]['words']
                # Start from the original label's raw offset. A second parser
                # supplies column ownership independently of stream order.
                def projected(h):
                    return [w for w in sorted(words,key=lambda t:t[0])
                            if x-8<=(w[0]+w[2])/6+cl<x+228 and abs(ct-(w[1]+w[3])/6-h+4)<5]
                def other_line(h):
                    return sorted((v for v in other.chars if x-8<=v['x0']<x+228 and abs(v['y1']-h)<=4.5
                                   and v['text'].strip()),key=lambda v:v['x0'])
                def prove(h,a,b,skip):
                    glyphs=[(j,s[j],tx.get_charbox(j))for j in range(a,b) if s[j].strip()]
                    alternate=other_line(h)
                    require(glyphs and alternate)
                    noise=[j for j,ch,_ in glyphs if ch=='_']
                    for j,ch,rect in glyphs:
                        if ch=='_':
                            # An isolated sub-point mark located well below
                            # the line must not enter the next result.
                            require(0<rect[2]-rect[0]<1 and 0<rect[3]-rect[1]<1 and 8<h-rect[3]<10)
                        else:require(abs(rect[3]-h)<=7 and x-8<=rect[0]<x+228)
                    require(len(noise)==sum(v['text']=='_' for v in alternate))
                    for j in noise:
                        mark,=[v for v in alternate if v['text']=='_']
                        require(abs(tx.get_charbox(j)[0]-mark['x0'])<1)
                    primary=R.flat(''.join(c for _,c,_ in glyphs if c!='_'))
                    other=R.flat(''.join(v['text']for v in alternate if v['text']!='_'))
                    if '\x02'in primary:
                        require(primary.endswith('\x02') and other.endswith('\xad') and primary[:-1]==other[:-1])
                        primary=primary[:-1]+'-';other=other[:-1]+'-'
                    require(primary==other)
                    matches=projected(h)
                    require(matches and min(w[4]for w in matches)>=70)
                    optical=R.flat(''.join(w[5]for w in matches))
                    require(optical.replace('’',"'")==primary[skip:].replace('’',"'"))
                    return primary,dict(offsets=[a,b],original=pin(s[a:b]),optical=g.checksum(matches),
                            second=g.checksum([[round(v['x0']*1000),round(v['y1']*1000),v['text']]for v in alternate]),
                            marks=noise,verified=pin(primary))
                def row(i,lines,label,following,replaced=False,skip=0):
                    key=g.checksum(['cell',uid,[table,i]])
                    old=prior['rows'] if replaced else prior['held']
                    require(key in old)
                    rec=t['rows'][i];earlier=cells['tables'][table]['rows'][i]
                    require(earlier['interval']==g.checksum(rec))
                    values=[];proof=[]
                    for a,b in lines:
                        h=tx.get_charbox(a)[3]
                        text,evidence=prove(h,a,b,skip if not proof else 0)
                        values.append(text);proof.append(evidence)
                    require(values[0].startswith(label))
                    require([int(v)for v in re.findall(r'\d+',label)]==([rec['first']]if rec['first']==rec['last']else[rec['first'],rec['last']]))
                    require(all(not s[l:r].strip() for (_,l),(r,_)in zip(lines,lines[1:])))
                    require(not s[lines[-1][1]:following].strip() and lines[-1][1]<following)
                    out[key]=dict(group=groups[key],unit=uid,source=page['pin'],table=table,index=i,
                        supersedes=replaced,old=g.checksum([earlier,old[key]]),locator=lines[0][0],
                        bounds=[rec['first'],rec['last']],label=pin(label),lines=proof,
                        after=following,result=pin(''.join(values)[len(label):]),permissions=[],effect=None)
                if number==235:
                    def label(i):
                        r=t['rows'][i]
                        return R.flat(s[r['locator']:r['end']])+':'
                    def line(a,b):
                        while s[b-1].isspace():b-=1
                        return a,b
                    require(len(ys)==7 and t['rows'][-1]['locator']==4075)
                    # A hanging number in a continuation was previously
                    # mistaken for the terminal label. The real terminal
                    # repeats it at the label margin with its separator.
                    true=4154
                    require(s[true:].startswith(label(6))and s[4075:].startswith(label(6)[:-1]+' '))
                    require(all(abs(tx.get_charbox(v['locator'])[0]-x)<2 for v in t['rows'][:-1]))
                    require(abs(tx.get_charbox(true)[0]-x)<2 and tx.get_charbox(4075)[0]-x>5)
                    require(all(projected(y)[0][5].endswith(':')for y in ys[:-1]))
                    require(not projected(ys[-1])[0][5].endswith(':'))
                    require(projected(tx.get_charbox(true)[3])[0][5]==label(6))
                    require(s[4342]=='.' and tx.get_charbox(4346)[0]<x+3)
                    endfonts=other_line(tx.get_charbox(4331)[3]);nextfonts=other_line(tx.get_charbox(4346)[3])
                    require(round(endfonts[0]['size'],1)!=round(nextfonts[0]['size'],1))
                    def run(i,ends):
                        a=t['rows'][i]['locator'] if i<6 else true
                        breaks=[a]
                        for j in range(a+1,ends):
                            if not s[j].isspace() and tx.get_charbox(breaks[-1])[3]-tx.get_charbox(j)[3]>7:
                                breaks.append(j)
                        breaks.append(ends)
                        return [line(x,y)for x,y in zip(breaks,breaks[1:])]
                    row(4,run(4,t['rows'][5]['locator']),label(4),t['rows'][5]['locator'])
                    row(5,run(5,true),label(5),true,True)
                    row(6,run(6,4346),label(6),4346)
                else:
                    require(number==52 and len(ys)==6)
                    for i in (4,5):
                        rec=t['rows'][i];a=rec['locator'];after=t['rows'][5]['locator'] if i==4 else 2104
                        b=after
                        while s[b-1].isspace():b-=1
                        require(abs(tx.get_charbox(a)[0]-x)<4 and rec['end']==a+1)
                        require(ys[i]-tx.get_charbox(after)[3]>10)
                        row(i,[(a,b)],s[a],after,skip=1)
                    require(round(other_line(ys[5])[0]['size'],1)!=round(other_line(tx.get_charbox(2104)[3])[0]['size'],1))
            finally:tx.close();p.close()
    require(prior['held'].keys()<=out.keys()and len(out)==5)
    return dict(format='table-boundaries.1',revision=l['revision'],authority='comparison-only',
                rows=out,inputs=INPUTS,permissions=[],writer=None)

DIGEST='2b761815fbef969e6ae84fc4535711fc31145d61260f55578aea99145f7910bf'
def verified():
    d=bound(NAME,DIGEST)
    require(d['inputs']==INPUTS and d['authority']=='comparison-only' and not d['permissions'])
    return d

class Reader:
    """Always select the corrected receipt first, including previously truncated text."""
    def __init__(self,revision):
        d=verified()
        require(d['revision']==revision)
        self._editor=K.Editor(revision)
        self._first=R.Reader('editor',revision)
        self._tables=tables()
        self._groups={k:int(i) for i,r in C.E.B.verified()['groups'].items() for k in r['units']}
        self._repair=d['rows']
        self._middle=C.verified()['rows']
        self._rev=revision

    def bind(self,role,group,raw):
        require(role in ('source','rule')and type(group)is int)
        view=self._editor.restore(raw,role,group)
        issues={e['token']:e for e in view['issues']}
        scope=[C.E.B.BUNDLE,self._rev,role,group]
        def reference(table,face):
            require(type(table)is str and table in self._tables and type(face)is int)
            uid,t=self._tables[table]
            require(self._groups[uid]==group)
            selected=R.values(t,face)
            index,=[i for i,r in enumerate(t['rows'])if r['locator']==selected]
            key=g.checksum(['cell',uid,[table,index]])
            token=g.checksum([*scope,key])
            if key in self._repair:
                item=self._repair[key]
                prior=issues[token]
                require(prior['state']=='withheld' and not prior['permissions'] and prior['owner']=='rule')
                require(item['group']==group and item['bounds'][0]<=face<=item['bounds'][1])
                require(bool(prior['evidence'])==item['supersedes'])
                basis=g.checksum([prior,item])
            elif key in self._middle:
                basis=self._editor.cell(raw,role,group,token,face)['proof']
            else:
                basis=self._first.reference(table,face)['receipt']
            return dict(proof=g.checksum([DIGEST,scope,table,face,index,basis]),authority='comparison-only',
                        quantity=None,permissions=[],writer=None,effect=None)
        def accept(table,face,ticket):
            require(type(ticket)is dict and g.encode(ticket)==g.encode(reference(table,face)))
        return reference,accept
