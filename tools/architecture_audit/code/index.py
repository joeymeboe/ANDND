"""Offline code inventory. Run at checkout root with -B. No project code is imported except audit readers."""
import ast, collections, hashlib, io, json, os, re, subprocess, sys, tokenize, gzip, zipfile
from pathlib import Path
sys.path.insert(0,'tools/architecture_audit/inventory')
import protect as p
out=p.base/'2.3'
here=Path(__file__).parent
types=set('js cjs mjs html svg py sh java service xml json'.split())
def compact(string):return p.sha(string.encode())[:24]
def skeleton(n):
    if not isinstance(n,ast.AST):return ''
    return str(type(n).__name__)+'('+','.join(skeleton(v) for v in ast.iter_child_nodes(n))+')'
def python_index(text):
    b=text.encode()
    lines=[0]+[m.end() for m in re.finditer(b'\n',b)]
    symbols=[];edges=[];regions=[];gaps=[]
    def walk(n,parent):
        kind=type(n).__name__
        if hasattr(n,'lineno'):
            span=dict(start=lines[n.lineno-1]+n.col_offset,end=lines[n.end_lineno-1]+n.end_col_offset,line=n.lineno,endLine=n.end_lineno)
        elif isinstance(n,ast.Module):span=dict(start=0,end=len(b),line=1,endLine=len(lines))
        else:span=None
        if span and (isinstance(n,(ast.Module,ast.FunctionDef,ast.AsyncFunctionDef,ast.ClassDef,ast.Lambda,ast.Dict,ast.List,ast.Set,ast.Assign,ast.AnnAssign)) or parent==0 and isinstance(n,ast.stmt)):
            name=getattr(n,'name',kind)
            if isinstance(n,(ast.Assign,ast.AnnAssign)):name=ast.unparse(n.target if hasattr(n,'target') else n.targets[0])[:100]
            idx=len(symbols)
            symbols.append(dict(span,id=idx,parent=parent,name=name,kind=kind,shape=compact(skeleton(n)),
                  literals=compact(str([x.value for x in ast.walk(n) if isinstance(x,ast.Constant)])),exact=p.sha(b[span['start']:span['end']])[:24]))
            parent=idx
        if span and isinstance(n,ast.stmt):regions.append(dict(span,kind=kind,source=parent))
        def edge(k,t,review=False):
            edges.append(dict(span,source=parent,kind=k,target=t,review=review))
        def ref(x):
            if isinstance(x,ast.Name):return x.id
            if isinstance(x,ast.Attribute):return ref(x.value)+'.'+x.attr
            if isinstance(x,ast.Subscript):return ref(x.value)+'[?]'
            return '?'
        if isinstance(n,ast.Call):
            t=ref(n.func);f=t.split('.')[-1]
            edge('call',t,'?' in t)
            if f in {'exec','compile','eval','getattr','setattr','__import__','import_module','run','Popen','system'}:edge('inject',t,True)
            if f in {'write','write_text','write_bytes','save','replace','commit','send','dump','execute','executemany','unlink','open'}:edge('sink',t)
            if f in {'append','extend','remove','pop','clear','add','update'}:edge('mutation',t)
        if isinstance(n,(ast.Import,ast.ImportFrom)):
            for x in n.names:edge('import',('.'*n.level+(n.module or '')+'.' if isinstance(n,ast.ImportFrom) else '')+x.name)
        if isinstance(n,(ast.Name,ast.Attribute,ast.Subscript)):
            edge('reference' if isinstance(n.ctx,ast.Load) else 'write',ref(n),'?' in ref(n))
        for v in ast.iter_child_nodes(n):walk(v,parent)
    walk(ast.parse(text),None)
    for token in tokenize.tokenize(io.BytesIO(b).readline):
        if token.type==tokenize.COMMENT:regions.append(dict(kind='comment',line=token.start[0],endLine=token.end[0]))
    return dict(symbols=symbols,edges=edges,regions=regions,gaps=gaps,parser='ast-'+sys.version.split()[0],units='UTF-8')
def other(text,lang):
    symbols=[];edges=[];regions=[];gaps=[]
    def add(span,kind,name,parent):
        snippet=text[span['start']:span['end']]
        i=len(symbols)
        symbols.append(dict(span,id=i,kind=kind,name=name,parent=parent,shape=compact(re.sub(r'\w+','#',snippet)),exact=compact(snippet),literals=compact(str(re.findall(r'"[^"]*"',snippet)))))
        return i
    span=dict(start=0,end=len(text),line=1,endLine=text.count('\n')+1)
    add(span,'data' if lang=='json' else 'module','<module>',None)
    if lang=='json':
        obj=json.loads(text)
        if isinstance(obj,dict):
            for k in obj:
                if re.fullmatch(r'[\w./:-]{1,90}',k):edges.append(dict(span,source=0,kind='data-field',target=k))
        gaps.append(dict(span,kind='data semantics'))
    else:
        gaps.append(dict(span,kind='lexical only '+lang))
        method=0
        for num,m in enumerate(re.finditer(r'[^\n]*\n|[^\n]+$',text),1):
            s=m.group().strip()
            if not s:continue
            span=dict(start=m.start(),end=m.end(),line=num,endLine=num)
            regions.append(dict(span,kind='lexical'))
            if s.startswith(('#','//','*','/*')): continue
            name=re.search(r'(?:\b(?:public|private|protected|static|final|synchronized|abstract|void)\s+|^function\s+)[\w<>,\[\] ]*?\b(\w+)\s*\([^;]*\)\s*(?:throws [\w., ]+)?\{',s)
            if name:method=add(span,'method-header',name[1],0)
            if lang=='sh' and s=='}':method=0
            if lang=='sh':targets=[s.split()[0]]
            elif lang=='service':targets=re.findall(r'^Exec\w+=(\S+)',s)
            else:targets=re.findall(r'([\w.]+)\s*\(',s)
            for t in targets:
                edges.append(dict(span,source=method,kind='lexical-call',target=t,review=True))
    return dict(symbols=symbols,edges=edges,regions=regions,gaps=gaps,parser='json' if lang=='json' else 'lexical',units='unicode')
class Index:
    def __init__(self):
        self.node=subprocess.Popen(['node','--expose-internals',str(here/'js.cjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        self.files={k:(out/(k+'.jsonl')).open('w') for k in ['symbols','edges','regions','gaps','aliases','units']}
        self.stats=collections.Counter();self.seen={};self.counts=collections.Counter()
        self.rev=compact(str([p.sha((here/f).read_bytes()) for f in ['js.cjs','index.py']])+sys.version+subprocess.check_output(['node','-v']).decode())
        self.cache=out/'cache'/self.rev
        self.cache.mkdir(exist_ok=True,parents=True)
    def parse(self,data,lang):
        text=data.decode()
        if lang=='py':return python_index(text)
        if lang in {'js','cjs','mjs','html','svg'}:
            self.node.stdin.write(p.row(dict(text=text,lang=lang)));self.node.stdin.flush()
            return json.loads(self.node.stdout.readline())
        return other(text,lang)
    def emit(self,k,d):
        self.files[k].write(p.row(d));self.stats[k]+=1
    def add(self,data,m):
        lang=m['path'].split('.')[-1].lower()
        if lang not in types:return
        sha=p.sha(data)
        if m.get('sha256') and m['sha256']!=sha:raise ValueError('content drift')
        unit=sha[:24]+'.'+('js' if lang in {'js','mjs','cjs'} else lang)
        self.emit('aliases',dict(path=m['path'],id=m['id'],parent=m.get('parent'),sha256=sha,unit=unit))
        if unit in self.seen:
            assert self.seen[unit]==sha
            return
        self.seen[unit]=sha
        file=self.cache/(sha+'.'+lang+'.gz')
        if file.exists():
            with gzip.open(file,'rt') as f:r=json.load(f)
            self.stats['cacheHits']+=1
        else:
            try:r=self.parse(data,lang)
            except (SyntaxError,UnicodeError,ValueError,RecursionError) as e:r={'failure':type(e).__name__}
            if 'failure' not in r:
                with gzip.open(file,'wt',compresslevel=1) as f:json.dump(r,f,separators=(',',':'))
        if 'failure' in r:r=dict(parser='failure',units='bytes',gaps=[dict(kind=r['failure'],start=0,end=len(data))],symbols=[],regions=[],edges=[])
        self.counts[lang]+=1
        self.emit('units',dict(unit=unit,path=m['path'],sha256=sha,parser=r['parser'],offsets=r['units'],language=lang,bytes=len(data),
                         counts={k:len(r[k]) for k in ['gaps','symbols','edges','regions']}))
        for k in ['gaps','symbols','edges','regions']:
            for x in r[k]:
                if k=='symbols':x.update(path=m['path'],sha256=sha)
                for key in ['parent','source','id']:
                    if x.get(key)!=None:x[key]=unit+':'+str(x[key])
                if k=='gaps' or k=='regions' and not x.get('source'):x['unit']=unit
                self.emit(k,x)
                if x.get('review'):self.stats['review']+=1
    def finish(self):
        self.node.stdin.close();assert self.node.wait()==0
        for f in self.files.values():f.close()
        summary=dict(version=self.rev,counts=self.stats,languages=self.counts,
            inputs={str(f):p.sha(f.read_bytes()) for f in [p.entries,p.approved]})
        p.save(out/'summary.json',summary);print(summary,flush=True)
if __name__=='__main__':
    idx=Index()
    clearance={r['id'] for r in p.read(p.approved) if r['status']=='approved'}
    def order(m):return (not m['path'].startswith(('game/','campaign/','android/')),m['path'].startswith('private/'),m['path'])
    for m in sorted((m for m in p.read(p.entries) if m['id'] in clearance),key=order):
        if m['path'].split('.')[-1].lower() in types:
            idx.add(p.content(m),m)
    idx.finish()
