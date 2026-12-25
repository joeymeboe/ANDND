"""Supplement native and build inventory. Parse only, no build, expansion or command execution."""
from index import p,out
import collections,re,subprocess,xml.etree.ElementTree as et
meta={m['id']:m for m in p.read(p.entries) if m['kind']=='file'}
seen=set();items=[];counts=collections.Counter()
# Strip comments and literals without moving any source offsets.
strip=re.compile(r'''//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*' ''',re.X|re.S)
def java(text):
    code=strip.sub(lambda m:re.sub(r'[^\n]',' ',m[0]),text)
    stack=[];ends={}
    for b in re.finditer(r'[{}]',code):
        if b[0]=='{':stack.append(b.start())
        else:ends[stack.pop()]=b.end()
    assert not stack
    heads=[]
    for m in re.finditer(r'\b(\w+)\s*\([^;{}()]*\)\s*(?:throws [\w.,\s]+)?\{',code):
        if m[1] in {'if','while','for','switch','catch','synchronized','try','return','new'}:continue
        opening=m.end()-1;start=max(code.rfind(x,0,m.start()) for x in ';{}')+1
        lead=code[start:m.start()]
        if re.search(r'\bnew\s*$',lead):continue
        start+=len(lead)-len(lead.lstrip())
        end=ends[opening];body=code[opening:end]
        effects=[]
        pattern=r'\b([\w.]+)\s*(\(|\+\+|--|[+-]?=(?!=))'
        for tok in re.finditer(pattern,body):
            if tok[1] in {'if','for','while','switch','catch'}:continue
            k='call' if tok[2]=='(' else 'write'
            if re.search(r'\b(?:write|commit|apply|putString|putInt|delete|renameTo|send|save|loadUrl|evaluateJavascript|postMessage|addJavascriptInterface|startActivity|requestInstall|openConnection|post|execute|createNewFile|startService)\b',tok[1]):k='sink'
            effects.append([k,tok[1],code.count('\n',0,opening+tok.start())+1])
        heads.append(dict(name=m[1],start=start,end=end,line=text.count('\n',0,start)+1,endLine=text.count('\n',0,end)+1,
            bridge='JavascriptInterface' in lead,effects=effects))
    counts['nativeRanges']+=len(heads);counts['bridgeMethods']+=sum(h['bridge'] for h in heads)
    return dict(methods=heads,callbacks=[text.count('\n',0,m.start())+1 for m in re.finditer('->|::',code)],
                interfaces=re.findall(r'addJavascriptInterface\([^;]*?,\s*"(\w+)"\)',text),balanced=True,
                next='Match method ranges against compiled members. Lambdas, overloads and syntax requiring binding remain candidates.')
for a in p.read(out/'aliases.jsonl'):
    path=a['path'];ext=path.split('.')[-1]
    if ext not in ('java','sh','xml','service') or a['unit'] in seen:continue
    seen.add(a['unit']);m=meta[a['id']];data=p.content(m);assert p.sha(data)==a['sha256']
    text=data.decode();detail={}
    if ext=='java':detail=java(text)
    if ext=='sh':
        ok=subprocess.run(['/usr/bin/bash','--noprofile','--norc','-n'],input=data,env={'PATH':'/usr/bin'},capture_output=True).returncode==0
        detail=dict(syntax=ok,lines=[dict(line=n,roles=sorted(set(re.findall(r'\b(?:node|python3|javac|aapt2|d8|apksigner|zipalign|unzip|cp|mv|bash|exec|curl|git|rsync|java|systemctl|install|mkdir|publish|adb|push|read|rm|source)\b',l))),computed='$' in l) for n,l in enumerate(text.splitlines(),1) if l.strip() and not l.strip().startswith('#')],next='Review branches, expansion and subprocess effects without running shell.')
        counts['bashSyntaxOK']+=ok
    if ext=='xml':
        doc=et.fromstring(text)
        detail=dict(root=doc.tag,components=[v for e in doc.iter() if e.tag in ('activity','service','provider','receiver','action') for k,v in e.attrib.items() if k.endswith('}name')])
    if ext=='service':detail=dict(entries=[n for n,x in enumerate(text.splitlines(),1) if x.startswith(('Exec','WorkingDirectory'))])
    counts[ext]+=1
    items.append(dict(a,**detail))
p.save(out/'native.json',dict(counts=counts,items=items,offsets='unicode',launcher='AndroidManifest → MainActivity.onCreate → WebView.loadUrl → shouldInterceptRequest routes bundled document and worker. EvaluateJavascript handles Android back and native callbacks. Build and ZeroTier service are separate entry roots. Executable shell expansion, JNI and installed identity not observed.'))
print(counts)
