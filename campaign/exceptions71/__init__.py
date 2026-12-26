"""Trusted adapter API. Input observations never select code, destinations or remedies."""
import json
from pathlib import Path
import sqlite3
from contextlib import closing
from .intake import digest, group
from .resolution import Review68
from .coverage import Coverage
from .repair import Corridor, controls, describe, attempt


def packet(issue):
    role = issue["role"]
    if role == "automatic":
        role = "agent"
    fields = ("key","stage","source","reason","cause","checks","facts")
    review = {k: issue[k] for k in fields}
    review["example"] = issue["locations"][0]
    review["affected"] = len(issue["locations"])
    review["needed"] = issue.get("missing") or issue["failure"]
    review["role"] = role
    review["options"] = ["defer","request-source"] if role == "agent" else ["retain-protection"]
    if issue["role"] == "automatic":
        review["facts"] = [issue["failure"]]
        if isinstance(issue["after"],dict):
            review["facts"] += [k+"-"+("passed" if v else "failed") for k,v in issue["after"].items()]
    return review


def run(rows, directory, decision=None):
    """Directory is the trusted caller's private state, never an observation field."""
    cases, observations = {}, []
    approvals = []
    for row in rows:
        if type(row) is Corridor:
            issue = describe(row)
            cases[issue["key"]] = (row,issue)
        elif type(row) is Review68:
            approvals.append(row)
        elif type(row) is Coverage:
            issue = row.describe()
            if issue:
                cases[issue["key"]] = (row,issue)
        else:
            observations.append(row)
    issues = list(group(observations))
    queue = []
    counts = dict(attempts=0,retries=0,reused=0,decisions=0,carried=0)
    directory = Path(directory)
    directory.mkdir(mode=0o700,parents=True,exist_ok=True)
    with closing(sqlite3.connect(directory/"history.sqlite")) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TABLE IF NOT EXISTS trials (pin TEXT PRIMARY KEY, cause TEXT, record TEXT)")
        db.execute("CREATE TABLE IF NOT EXISTS decisions (pin TEXT PRIMARY KEY, issue TEXT, choice TEXT)")
        db.execute("CREATE TABLE IF NOT EXISTS reports (pin TEXT PRIMARY KEY, report TEXT)")
        db.execute("CREATE TABLE IF NOT EXISTS artifacts (pin TEXT PRIMARY KEY, report BLOB)")
        for prior in approvals:
            issues.append(prior.resolve(db, counts))
        for key,(case,issue) in sorted(cases.items()):
            if issue["role"] == "protected":
                issues.append(issue)
                continue
            found = db.execute("SELECT record FROM trials WHERE pin=?",(key,)).fetchone()
            if found:
                issue = json.loads(found[0])
                if type(case) is Coverage and issue["status"] == "verified":
                    saved = db.execute("SELECT report FROM artifacts WHERE pin=?",(key,)).fetchone()
                    if not saved or digest(saved[0]) != issue["candidateDigest"]:
                        raise ValueError("missing or damaged coverage candidate")
                counts["reused"] += 1
            else:
                if db.execute("SELECT 1 FROM trials WHERE cause=?",(issue["cause"],)).fetchone():
                    counts["retries"] += 1
                counts["attempts"] += 1
                issue.update(attempt(case,issue) if type(case) is Corridor else case.attempt(issue))
                if "_artifact" in issue:
                    db.execute("INSERT INTO artifacts VALUES(?,?)",(key,issue.pop("_artifact")))
                db.execute("INSERT INTO trials VALUES(?,?,?)",(key,issue["cause"],json.dumps(issue)))
            issues.append(issue)
        for issue in issues:
            if issue["status"] != "held":
                continue
            review = packet(issue)
            pin = digest([issue, review])
            review["pin"] = pin
            previous = db.execute("SELECT choice FROM decisions WHERE pin=?",(pin,)).fetchone()
            if decision and decision[0] == pin:
                choice = decision[1]
                if review["role"] != "agent" or choice not in review["options"] or (previous and previous[0]!=choice):
                    raise ValueError("protected or conflicting disposition")
                if not previous:
                    db.execute("INSERT INTO decisions VALUES(?,?,?)",(pin,issue["key"],choice))
                    counts["decisions"] += 1
                    review["disposition"] = choice
                decision = None
            if previous:
                review["disposition"] = previous[0]
                counts["carried"] += 1
            queue.append(review)
        if decision is not None:
            raise ValueError("unknown or expired decision")
        counts.update(groups=len(issues),held=len(queue),queued=len(queue),
                      verified=len(issues)-len(queue),protected=sum(p["role"]=="protected" for p in queue))
        report = dict(issues=issues,queue=queue,counts=counts)
        db.execute("INSERT OR IGNORE INTO reports VALUES(?,?)",(digest(report),json.dumps(report)))
    return json.loads(json.dumps(report))
