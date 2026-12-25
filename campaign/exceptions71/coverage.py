"""Regenerate measured #70 reports. Every recorded regression must survive."""
import json
import re
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from .intake import digest
from .repair import snapshot

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT/"private/priority-pipeline/70/play70"
RUNNER = ROOT/"campaign/playtesting70/index.cjs"
FAULT = "2889d5fac8497d7e456bd987b4c25b63b63dbd1ab720a48894741859558ca6a9.json"
PACK = "92aa69cc6eb8aa4b7c4697de5c7935361b87dfed19046d9fffbf05a74f8e5fb8"
TRACE = "815b7eb6895b09b358cca66c4e61a59db6513609dc56043d3a483921b5bd383d"
GOLD = "a188eba2adf57d9a6d818312f87b96e952b56301eb419dba32ccdd892bcc78e0"
CHECKS = """campaign/playtesting70/index.cjs campaign/playtesting70/model.cjs
campaign/playtesting70/run.cjs campaign/playtesting70/reduce.cjs
campaign/compiler64/verify.cjs campaign/compiler64/validate.cjs campaign/compiler64/gameplay67.cjs
campaign/consequences/core.cjs campaign/playtesting70/registered.cjs campaign/dm-house43.cjs
campaign/shared-world/index.cjs campaign/shared-world/mine-data.json game/area.js""".split()


class Coverage:
    def __init__(self, control=False):
        self.control = control
        self.measurement = None

    @classmethod
    def measured(cls, pack, *, budget, seeds, expected, traces=(), current=None):
        """Caller supplies trusted benchmark inputs and the original report SHA-256."""
        seeds, traces = tuple(seeds), tuple(traces)
        if (type(pack) is not bytes or (current is not None and type(current) is not bytes)
                or type(budget) is not int or not 0 <= budget < 2**53
                or not seeds or any(type(n) is not int or not 0 <= n < 2**32 for n in seeds)
                or any(type(t) is not bytes for t in traces)
                or type(expected) is not str or not re.fullmatch("[0-9a-f]{64}",expected)):
            raise ValueError("invalid measurement")
        obj = cls()
        obj.measurement = (pack,budget,seeds,expected,tuple(sorted(traces)),current)
        return obj

    def inputs(self):
        if self.measurement is not None:
            return self.measurement
        paths = [SOURCE/"lock.json",SOURCE/"lock"/FAULT,SOURCE/"lock/coverage.json"]
        if any(p.is_symlink() for p in paths):
            raise ValueError("unexpected evidence link")
        pack, trace, previous = [p.read_bytes() if p.exists() else None for p in paths]
        if (digest(pack),digest(trace)) != (PACK,TRACE):
            raise ValueError("pack or regression changed")
        return pack,40,(13,37),GOLD,(trace,),previous

    def describe(self):
        pack,budget,seeds,gold,traces,current = self.inputs()
        if not self.control and current is not None and digest(current)==gold:
            return None
        source = digest(pack)
        originals = [source,*map(digest,traces),digest(current) if current is not None else None]
        identity = dict(stage="replay",cause="coverage-"+source,reason="missing-or-stale-coverage",
                        source=digest(originals),remedy="rebuild-coverage70",control=self.control,
                        generator=digest(Path(__file__).read_bytes()),expected=gold,budget=budget,seeds=list(seeds),
                        consumers=[digest((ROOT/path).read_bytes()) for path in CHECKS])
        mode = "coverage-control" if self.control else "coverage"
        return dict(identity,key=digest(identity),locations=["coverage-report"],role="automatic",
                    checks=["exact-report","same-regression","replay"],dependencies=originals[:-1],
                    facts=["reference-pin-required"],original=originals,
                    reproduction="measured-coverage" if self.measurement else mode)

    def attempt(self, issue):
        initial = self.inputs()
        pack,budget,seeds,gold,traces,current = initial
        held = dict(status="held",outcome="rollback",failure="validator-error",
                    before={"exact-report":False},after="unverified",preserved=False)
        try:
            with TemporaryDirectory() as tmp:
                stage = Path(tmp)
                (stage/"pack.json").write_bytes(pack)
                def check(*args):
                    result = subprocess.run(["node",RUNNER,"pack.json",*args],cwd=tmp,
                                            capture_output=True,check=True,timeout=30)
                    return json.loads(result.stdout)
                # #70 verifies pack revision, generates its own SHA-256 trace names,
                # and writes into this empty stage. No filename is supplied by the caller.
                check(".",str(budget),",".join(map(str,seeds)))
                report = (stage/"coverage.json").read_bytes()
                regressions = json.loads(report)["regressions"]
                expected = {"pack.json":digest(pack),"coverage.json":gold}
                generated = []
                reproduced = []
                for regression in regressions:
                    fault = regression["faultId"]
                    if not re.fullmatch("[0-9a-f]{64}",fault) or fault+".json" in expected:
                        return dict(held,failure="invalid-trace")
                    name = fault+".json"
                    trace = (stage/name).read_bytes()
                    generated.append(trace)
                    expected[name] = digest(trace)
                    reproduced.append(check("--replay",name)==dict(code=regression["code"],
                                                                    checkpoint=regression["checkpoint"]))
                held["after"] = {"exact-report":digest(report)==gold,
                                 "same-regression":tuple(sorted(generated))==traces,
                                 "replay":all(reproduced)}
                held["replayed"] = len(reproduced)
                held["preserved"] = self.inputs()==initial
                if snapshot(stage)!=expected or not all(held["after"].values()):
                    return dict(held,failure="check-failed")
                if not held["preserved"] or (self.describe() or {}).get("key")!=issue["key"]:
                    return dict(held,failure="revision-conflict")
                prior = "absent" if self.control or current is None else digest(current)
                return dict(held,status="verified",outcome="candidate",failure=None,
                            diff=f"- coverage.json {prior}\n+ coverage.json {gold} ({len(traces)} regressions retained)",
                            candidateDigest=gold,_artifact=report)
        except (OSError,subprocess.SubprocessError,ValueError,KeyError,TypeError):
            return held
