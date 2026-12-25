"""Cell citations bounded by adjacent, independently confirmed row labels.

A missing separator at a *different* row must not invalidate a complete,
delimited cell. Never apply this reader to the last row, a disagreement or
an unmarked row. This supplements the editor without an effect or a roll.
"""
from atlas import L,g,require,pin
from atlas_rulebook import bound
from atlas_titles import FILES,cropboxes
from atlas_lexicon import iou
import atlas_results as R
import atlas_edition as E

INPUTS=[E.EDITION,R.CELLS,R.TABLES,R.INVENTORY,*FILES.values()]
def build():
    units,layout,path=L.inputs()
    prior=R.read();source=R.trusted('atlas-tables',R.TABLES);editor=E.verified()
    require(editor['revision']==prior['revision']==source['revision']==layout['revision'])
    issues={i:(int(n),q) for n,b in editor['groups'].items() for i,q in b['issues'].items()}
    frames=R.readings(units,layout);read=cropboxes(path)
    accepted={};held={}
    with L.pdf.PdfDocument(path) as doc:
        for s in source['sections']:
            k=s['unit'];unit=units[k]
            for t in s['dice']:
                if t['state']!='intervals':continue
                table=g.checksum([k,t]);old=prior['tables'][table]
                if not any(c['problems'] for c in old['rows']):continue
                require(old['source']==unit['pin'] and old['dice']==g.checksum(t))
                page=doc[unit['pdf']-1];tp=page.get_textpage()
                try:
                    chars,ys,x,top,body=R.primary(page,tp,t)
                    cells=R.assemble(chars,[top,*ys],7)
                    left,_,_,ceiling=page.get_bbox()
                    words=read(unit['pdf'])
                    layer=frames[k]['layers'][0]['words']
                    def row_words(y):
                        return sorted((p[0],n,R.flat(w)) for n,(p,w) in enumerate(words)
                            if x-8<=left+p[0]/3<x+228 and abs(ceiling-(p[1]+p[3])/6-y+4)<=4)
                    def boundary(j):
                        rec=t['rows'][j];items=row_words(ys[j])
                        printed=R.flat(body[rec['locator']:rec['end']])
                        if not items or items[0][2]!=printed+':':return None
                        rect,raw=words[items[0][1]]
                        matched=[w for w in layer if w[4]>=60 and iou(rect,w)>=300 and R.flat(w[5])==printed+':']
                        if len(matched)!=1:return None
                        return g.checksum([rec,rect,raw,matched[0]])
                    for i,(rec,oldrow) in enumerate(zip(t['rows'],old['rows'],strict=True)):
                        if not oldrow['problems']:continue
                        entry=g.checksum(['cell',k,[table,i]])
                        group,q=issues[entry]
                        require(q['owner']=='rule' and not q['comparisons'] and q['state']=='withheld'
                                and oldrow['interval']==g.checksum(rec))
                        def hold(reason):
                            held[entry]=dict(parent=q['old'],reason=reason)
                        if i+1>=len(t['rows']):
                            hold('terminal-boundary');continue
                        if oldrow['problems']!=['inconsistent-labels']:
                            hold('text-disagreement');continue
                        start=boundary(i)
                        # If punctuation changes on the next interval, require
                        # *both* readers to attest that numeric label alone.
                        after=boundary(i+1)
                        if not after:
                            nxt=t['rows'][i+1];items=row_words(ys[i+1])
                            label=R.flat(body[nxt['locator']:nxt['end']])
                            if items and items[0][2]==label:
                                rect,raw=words[items[0][1]]
                                following=[w for w in layer if w[4]>=60 and iou(rect,w)>=300 and R.flat(w[5])==label]
                                if len(following)==1:after=g.checksum([nxt,rect,raw,following[0]])
                        if not start or not after:
                            hold('boundary');continue
                        rows=cells[i+1];result=R.original(rows)
                        require(oldrow['basis']==g.checksum([result,result]))
                        label=R.flat(body[rec['locator']:rec['end']])+':'
                        require(result.startswith(label) and len(result)>len(label))
                        require(R.original(cells[0]).lower().startswith('d'+str(t['faces'])))
                        evidence=[]
                        for h,line in rows:
                            parts=row_words(h);expected=R.original([(h,line)])
                            require(parts and ''.join(p[2] for p in parts)==expected and ys[i+1]+5<h<=ys[i]+5)
                            evidence.append([pin(expected),g.checksum([words[j] for _,j,_ in parts])])
                        accepted[entry]=dict(table=table,row=i,group=group,parent=q['old'],bounds=[start,after],
                            interval=g.checksum(rec),lines=evidence,result=pin(result[len(label):]))
                finally:tp.close();page.close()
    require(len(accepted)+len(held)==9 and accepted.keys().isdisjoint(held))
    return dict(format='interior-cells.1',revision=layout['revision'],inputs=INPUTS,permissions=[],
                authority='comparison-only',rows=accepted,held=held)

CELLS='d23a9408b2003f328a8c2ba72433ab13c0ad2b59038f712a10a8b2f6c02aba76'
def verified():
    return bound('interior-cells',CELLS)

class Reader:
    def __init__(self,revision):
        self._editor=E.Editor(revision);self._data=verified()
        require(self._data['inputs']==INPUTS and not self._data['permissions'] and self._data['revision']==revision)
        self._tables={g.checksum([s['unit'],d]):d for s in R.trusted('atlas-tables',R.TABLES)['sections']
                      for d in s['dice'] if d['state']=='intervals'}
    def bind(self,raw,role,group):
        require(role in ('source','rule'))
        view=self._editor.restore(raw,role,group)
        tickets={};seen=set()
        scope=[E.B.BUNDLE,view['revision'],role,group]
        for key,row in self._data['rows'].items():
            if row['group']!=group:continue
            token=g.checksum([*scope,key])
            entry,=[r for r in view['issues'] if r['token']==token]
            require(entry['state']=='withheld' and entry['owner']=='rule' and not entry['permissions'])
            table=self._tables[row['table']]
            rec=table['rows'][row['row']]
            require(g.checksum(rec)==row['interval'] and token not in seen)
            seen.add(token)
            for face in range(rec['first'],rec['last']+1):
                require(R.values(table,face)==rec['locator'])
                tickets[token,face]=g.checksum([CELLS,scope,row,entry,face])
        def cite(token,face):
            require(type(token) is str and type(face) is int and (token,face) in tickets)
            return dict(proof=tickets[token,face],quantity=None,authority='comparison-only',permissions=[])
        return cite
