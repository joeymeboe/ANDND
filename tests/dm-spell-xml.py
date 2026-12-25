"""Compare a supplied local XML tree to the independent public facts. No file writes."""
import argparse
import json,xml.etree.ElementTree as ET
from pathlib import Path
def facts(d):
 root=Path(d)
 spells=[]
 docs=set()
 xmls=sorted(f for t in ['core','supplements'] for f in (root/t).rglob('*.xml'))
 for f in xmls:
  for e in ET.parse(f).getroot().findall('element'):
   if e.get('type')=='Source':docs.add(e.get('name'))
   if e.get('type')!='Spell':continue
   info={x.get('name'):x.text for x in e.findall('./setters/set')}
   spells.append([e.get('source'),e.get('name'),int(info['level']),info['school'],sorted(s.strip().lower() for s in (e.findtext('supports') or '').split(',') if s.strip()),e.get('id')])
 return dict(sources=sorted(docs),spells=spells,files=len(xmls))

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Parent of core/ and supplements/")
    base = Path(__file__).resolve().parents[1] / "evidence/production/spells"
    register = json.loads((base / "1.1/publications.json").read_text())
    reference = json.loads((base / "1.4/contents.json").read_text())
    try:
        scan = facts(parser.parse_args().root)
        local = register["localLabels"]
        actual = [[local[row[0]], *row[1:5]] for row in scan["spells"]]
    except (OSError, ET.ParseError, LookupError, ValueError, TypeError):
        raise SystemExit("Unable to inventory local source facts. Check XML tree and edition.") from None
    if (sorted(local) != scan["sources"] or scan["files"] != register["localFileCount"]
            or actual != reference["independent"][:reference["localRows"]]):
        raise SystemExit("Different source revision. Review publication, spell and list changes.")
    print(f"XML cross-check passed for {scan['files']} files, {len(local)} labels and {len(actual)} rows.")
