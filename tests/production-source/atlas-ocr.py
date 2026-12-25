"""Generate or resume local pixel readings. No remote service or unverified activity."""
import sys
from pathlib import Path
from multiprocessing import get_context
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas_ocr import tasks,scan,require,g,FOLDER,seal,INVENTORY

def build():
    records=tasks()
    require(len(records)==237)
    manifest={}
    tokens=0
    with get_context('spawn').Pool(8) as pool:
        for n,((_,u,_),(pin,count)) in enumerate(zip(records,pool.imap(scan,records),strict=True),1):
            manifest[u['id']]=pin
            tokens+=count
            if n in (9,100,200): print('Read',n,'authorized scans',flush=True)
    require(len(manifest)==237)
    pin=seal(FOLDER,'inventory.json',dict(purpose='verification-only',permissions=[],units=manifest))
    require(pin==INVENTORY)
    print('PASS authorized rasters',len(manifest),'default optical tokens',tokens,'additional image-only readings',18)
    print('Manifest SHA-256',pin)
if __name__=='__main__':
    try:build()
    except Exception as e:
        import traceback
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
