"""One allowlisted remedy. Regenerate a one-row collision cache from surveyed solids."""
from dataclasses import dataclass
from difflib import unified_diff
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from .intake import digest

HERE = Path(__file__).resolve().parent
CONSUMERS = [HERE/"travel.cjs", HERE.parent/"reconciliation69/index.cjs",
             HERE.parent/"reconciliation69/measure.cjs", HERE.parent/"continuous-space.cjs",
             HERE.parents[1]/"game/room-travel.js"]


@dataclass(frozen=True)
class Corridor:
    number: int
    width: int
    door: int
    solids: tuple
    cached: tuple

    def __post_init__(self):
        if any(type(n) is not int for n in (self.number,self.width,self.door)) or not (
                1 <= self.number <= 10**9 and 2 <= self.width <= 256 and 0 <= self.door < self.width-1):
            raise ValueError("invalid strip")
        for cells in (self.solids,self.cached):
            if (type(cells) is not tuple or any(type(x) is not int or not 0 <= x < self.width for x in cells)
                    or tuple(sorted(set(cells))) != cells):
                raise ValueError("expected sorted unique cell indices")
        if self.solids == self.cached:
            raise ValueError("no stale placement")


def controls():
    return [Corridor(1,5,2,(1,),(2,)), Corridor(2,5,2,(3,),(1,))]


def describe(case):
    cause = f"corridor-{case.number}"
    identity = dict(stage="map",cause=cause,reason="stale-placement",source=digest(vars(case)),
                    remedy="regenerate-collision-v1",generator=digest(Path(__file__).read_bytes()),
                    consumers=[digest(path.read_bytes()) for path in CONSUMERS])
    return dict(identity,key=digest(identity),locations=[cause],role="automatic",
                checks=["placement","forward","reverse"],dependencies=["survey","collision-cache"],
                facts=["stale-cache","survey-solids"],reproduction="corridor",input=vars(case))


def check(folder):
    source = json.loads((folder/"source").read_text())
    cells = json.loads((folder/"cache").read_text())
    result = subprocess.run(["node",str(CONSUMERS[0])],capture_output=True,text=True,timeout=10,
                            input=json.dumps(dict(source,blocked=cells)),check=True)
    routes = json.loads(result.stdout)
    if set(routes) != {"forward","reverse"} or not all(type(x) is bool for x in routes.values()):
        raise ValueError("invalid consumer evidence")
    return dict(routes,placement=source["solids"] == cells)


def generate(folder):
    solids = json.loads((folder/"source").read_text())["solids"]
    (folder/"cache").write_text(json.dumps(solids)+"\n")


def snapshot(folder):
    return {f.name: digest(f.read_bytes()) if f.is_file() and not f.is_symlink() else None
            for f in folder.iterdir()}


def attempt(case, issue):
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        data = dict(vars(case))
        cache = json.dumps(data.pop("cached"))+"\n"
        (folder/"source").write_text(json.dumps(data))
        (folder/"cache").write_text(cache)
        original = snapshot(folder)
        result = dict(status="held",original=original,after="unverified",before="unverified",
                      outcome="rollback",failure="validator-error")
        try:
            result["before"] = check(folder)
            generate(folder)
            changed = snapshot(folder)
            expected = json.dumps(case.solids)+"\n"
            if changed != dict(original,cache=digest(expected.encode())):
                result["failure"] = "scope-conflict"
                return result
            result["diff"] = "".join(unified_diff([cache],[expected],"cache","candidate"))
            result["after"] = check(folder)
            if snapshot(folder) != changed or describe(case)["key"] != issue["key"]:
                result["failure"] = "revision-conflict"
            elif result["before"]["placement"] or not all(result["after"].values()):
                result["failure"] = "check-failed"
            else:
                result.update(status="verified",outcome="candidate",failure=None,
                              candidate=list(case.solids),candidateDigest=changed["cache"])
        except (OSError,subprocess.SubprocessError,ValueError,KeyError):
            pass
        finally:
            result["preserved"] = digest(vars(case)) == issue["source"]
            if not result["preserved"]:
                result.update(status="held",outcome="rollback",failure="source-conflict")
                result.pop("candidate",None)
                result.pop("candidateDigest",None)
        return result
