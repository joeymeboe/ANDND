"""Apply only the existing reviewed #68 choice, through its owning interpreter."""
from pathlib import Path
import json
import re
from .adapters.review import revalidate
from .intake import digest

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = ROOT/"tests/interpretation68"
APPROVAL = ROOT/"private/priority-pipeline/68/import68/v3/review.json"
REVISION = "9d7b586429b8bcf3f8a1613ebeab740235140f002c78667811477d361c5c2ef1"
PACK = "a134bb5bf372d537cd0a05a79b269f7c5f37623771071e1ccb17b6b053e44524"


class Review68:
    _snapshot = None

    @classmethod
    def approved(cls, source, sheet, review, pack_revision):
        """Trusted authoring API. Supply a prior decision and independent accepted pack pin."""
        if (not isinstance(source, str) or not isinstance(sheet, dict)
                or not isinstance(review, dict) or set(review) != {"revision", "approve"}
                or review["approve"] is not True
                or not all(isinstance(pin, str) and re.fullmatch("[0-9a-f]{64}", pin)
                           for pin in (review["revision"], pack_revision))):
            raise ValueError("historical approval and approved pack identity required")
        prior = cls()
        # Preserve sheet key order for the owning interpreter's revision check.
        prior._snapshot = json.dumps([source, sheet, review, pack_revision], allow_nan=False)
        return prior

    def resolve(self, db, counts):
        if self._snapshot is None:
            source = (FIXTURE/"shore.txt").read_text()
            sheet = json.loads((FIXTURE/"sheet.json").read_bytes())
            approval = json.loads(APPROVAL.read_bytes())
            if approval != {"revision":REVISION,"approve":True} or approval["approve"] is not True:
                raise ValueError("historical approval changed")
            pack_revision = PACK
        else:
            source, sheet, approval, pack_revision = json.loads(self._snapshot)
        revision = approval["revision"]
        pin = digest(["review68",source,sheet,approval,pack_revision])
        saved = db.execute("SELECT choice FROM decisions WHERE pin=?",(pin,)).fetchone()
        choice = json.loads(saved[0]) if saved else approval
        if choice != approval:
            raise ValueError("conflicting historical decision")
        checked = revalidate(source,sheet,choice)
        accepted = checked["accepted"] and checked["revision"]==revision and checked["packRevision"]==pack_revision
        issue = dict(stage="import",role="agent",cause="review68",reason="review-required",
                     source=checked["revision"],locations=["sheet-68"],key=pin,
                     checks=["interpret68","validated-pack"],dependencies=[revision],
                     remedy="revalidate-existing-approval",before="needs-review",after=checked,
                     facts=["prior-approval","source-or-pack-mismatch"],missing="fresh-review",
                     status="verified" if accepted else "held")
        if accepted:
            if not saved:
                db.execute("INSERT INTO decisions VALUES(?,?,?)",(pin,pin,json.dumps(approval)))
            counts["carried" if saved else "decisions"] += 1
            issue["facts"] = ["prior-approval","validated-pack"]
            issue["disposition"] = "approved-at-source"
        return issue
