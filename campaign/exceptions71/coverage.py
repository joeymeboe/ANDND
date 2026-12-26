"""Regenerate measured #70 reports. Every recorded regression must survive."""
import json
import re
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from .intake import digest
from .repair import snapshot

ROOT = Path(__file__).resolve().parents[2]


def reader_inputs(root):
    """Only the current registered reader's immutable source files. Never scan private/."""
    root = Path(root).resolve()
    source = json.loads((root / "campaign/playtesting70/inputs.json").read_bytes())
    if not isinstance(source, dict):
        raise ValueError("unexpected reader source")
    names, maps = source.get("houseSources"), source.get("houseMaps")
    if (not isinstance(names, list) or not isinstance(maps, list) or not names or not maps
            or not all(isinstance(name, str) and re.fullmatch("[a-z]+", name) for name in (*names, *maps))):
        raise ValueError("unexpected reader source")
    files = [*(f"production-source/house/{name}43.json" for name in names),
             *(f"production-maps/house43/{name}.json" for name in maps),
             "production-maps/intro.andnd"]
    pins = {}
    for name in files:
        path = root / "private/campaigns" / name
        if path.resolve(strict=True) != path or not path.is_file() or path.stat().st_nlink != 1:
            raise ValueError("unexpected reader source")
        pins[name] = digest(path.read_bytes())
    return digest(pins)


SOURCE = ROOT/"private/priority-pipeline/70/play70"
RUNNER = ROOT/"campaign/playtesting70/index.cjs"
FAULT = "2889d5fac8497d7e456bd987b4c25b63b63dbd1ab720a48894741859558ca6a9.json"
PACK = "92aa69cc6eb8aa4b7c4697de5c7935361b87dfed19046d9fffbf05a74f8e5fb8"
TRACE = "815b7eb6895b09b358cca66c4e61a59db6513609dc56043d3a483921b5bd383d"
GOLD = "a188eba2adf57d9a6d818312f87b96e952b56301eb419dba32ccdd892bcc78e0"


def consumer_pin():
    # The registered session imports its full rule set and some VM scripts.
    # Reader identity alone deliberately stays stable through some code edits.
    files = {}
    for tree in ("game", "campaign"):
        for path in (ROOT / tree).rglob("*"):
            if path.suffix in (".cjs", ".js", ".json") and path.is_file():
                if path.resolve() != path:
                    raise ValueError("unexpected reader link")
                files[path.relative_to(ROOT).as_posix()] = digest(path.read_bytes())
    return digest([files, reader_inputs(ROOT), subprocess.check_output(["node", "--version"]).decode().strip()])


class Coverage:
    def __init__(self, control=False):
        self.control = control
        self.measurement = None
        self.registration = None

    @classmethod
    def registered(cls, campaign, *, revision, budget, seeds, expected, parties=None, traces=(), current=None):
        """A trusted caller supplies the approved report pin and ordered run identities."""
        if (type(campaign) is not str or campaign not in ("house", "mine")
                or type(revision) is not str or not re.fullmatch("[0-9a-f]{64}", revision)):
            raise ValueError("expected registered campaign and revision")
        seeds = tuple(seeds)
        if parties is None:
            parties = ["reverse" if i % 2 else "standard" for i in range(len(seeds))]
        parties = tuple(parties)
        if len(parties) != len(seeds) or any(p not in ("standard", "reverse") for p in parties):
            raise ValueError("expected a registered party for each seed")
        obj = cls.measured(campaign.encode(), budget=budget, seeds=seeds, expected=expected,
                           traces=traces, current=current)
        obj.registration = (campaign, revision, parties)
        return obj

    @classmethod
    def measured(cls, pack, *, budget, seeds, expected, traces=(), current=None):
        """Legacy pack bytes remain historical evidence only. Use registered for replay."""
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
        if self.registration and current is not None and digest(current)==gold:
            report = json.loads(current)
            if not self.matches(report):
                raise ValueError("report identity mismatch")
            return None
        source = digest(self.registration or pack)
        originals = [source,*map(digest,traces),digest(current) if current is not None else None]
        identity = dict(stage="replay",cause="coverage-"+source,reason="missing-or-stale-coverage",
                        source=digest(originals),remedy="rebuild-coverage70",control=self.control,
                        generator=digest(Path(__file__).read_bytes()),expected=gold,budget=budget,seeds=list(seeds),
                        registration=self.registration, consumers=consumer_pin() if self.registration else None)
        if not self.registration:
            identity.update(reason="unregistered-draft", remedy="hold")
            return dict(identity,key=digest(identity),locations=["coverage-report"],role="protected",
                        checks=["registered-reader"],facts=["historical-evidence-only"],
                        status="held",missing="registered-campaign",after="unverified")
        return dict(identity,key=digest(identity),locations=["coverage-report"],role="automatic",
                    checks=["exact-report","registered-runs","same-regression","replay"],dependencies=originals[:-1],
                    facts=["reference-pin-required"],original=originals,
                    reproduction="registered-coverage")

    def matches(self, report):
        campaign, revision, parties = self.registration
        _, budget, seeds, *_ = self.measurement
        return (type(report) is dict and report.get("pack") == campaign and report.get("revision") == revision
                and report.get("budget") == budget and type(report.get("runs")) is list
                and all(type(r) is dict and r.get("budget") == budget for r in report["runs"])
                and [(r.get("seed"),r.get("party")) for r in report["runs"]] == list(zip(seeds,parties)))

    def attempt(self, issue):
        initial = self.inputs()
        _,budget,seeds,gold,traces,current = initial
        campaign,revision,parties = self.registration
        held = dict(status="held",outcome="rollback",failure="validator-error",
                    before={"exact-report":False},after="unverified",preserved=False)
        try:
            with TemporaryDirectory() as tmp:
                stage = Path(tmp)
                previous = None
                if current is not None:
                    try:
                        previous = json.loads(current)
                    except (ValueError, RecursionError):
                        return dict(held,failure="malformed-report")
                    if type(previous) is not dict:
                        return dict(held,failure="malformed-report")
                # The driver executes only newly generated commands. A stale report
                # must differ in exactly one observed checkpoint on that same path.
                request = dict(revision=revision,budget=budget,seeds=seeds,parties=parties,current=previous)
                result = subprocess.run(["node",RUNNER,campaign,"--recover"],cwd=tmp,
                                        input=json.dumps(request,allow_nan=False).encode(),
                                        capture_output=True,check=True,timeout=90)
                verdict = json.loads(result.stdout)
                if "held" in verdict:
                    return dict(held,failure=verdict["held"],preserved=self.inputs()==initial)
                report = (stage/"coverage.json").read_bytes()
                data = json.loads(report)
                regressions = data["regressions"]
                expected = {"coverage.json":gold}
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
                    reproduced.append(dict(code=regression["code"],checkpoint=regression["checkpoint"]))
                held["after"] = {
                    "exact-report":digest(report)==gold,
                    "registered-runs":self.matches(data),
                    "same-regression":tuple(sorted(generated))==traces,
                    "replay":verdict["reproduced"]==reproduced and verdict["witnesses"]==len(seeds)}
                held["replayed"] = len(reproduced)
                held["witnesses"] = verdict["witnesses"]
                if "fault" in verdict:
                    held["fault"] = verdict["fault"]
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
