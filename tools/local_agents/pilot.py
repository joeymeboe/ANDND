"""Sanitized comparisons. --regrade reads recorded attempts only, never dispatches."""
import argparse
from hashlib import sha256
import inspect
import json

from . import bench, bench2, runtime as rt, versions
from .proposals import digest, request, extract
from .isolate import evaluate
from .tasks import recipe


# This one completed request straddled a change to an unrelated T04 control.
# Never use a receipt's own revision as the expected revision.
_T03_OLD = "80b54e954708d050d306254e90d69f7fd26756d971f748101904df0610fbba13"
_T03_FINAL = "a179398ef5046a94ef76d6e603d484829f5c4c09bd6e886ea9cb258f150e96a8"
_T03_PROMPT = "b3d3f5b2f3c4229f7229c75d1006da6479b47c746ea5e336c14fda441db88fd0"


def _active():
    return json.loads((rt.STATE/"active.json").read_bytes())["current"]


def _use(bundle, key, data):
    return evaluate(versions.pinned(bundle, key), recipe(key)[0], [data])[0]


def _prompt(item, assisted, bundle):
    if not assisted:
        return item["prompt"], {}, None
    summary = _use(bundle, "2.4", item["events"])
    span = _use(bundle, "2.1", dict(summary=summary, index=item["index"], budget=24))
    if not span:
        raise ValueError("no source selected")
    excerpt = "\n".join(item["source"].splitlines()[span[0]-1:span[1]])
    prompt = item["prompt"].split("Current job.py:")[0]+"Current job.py:\n"+excerpt
    prompt += "\nVisible failing input: "+json.dumps(item["data"], separators=(",", ":"))
    prompt += "\n"+summary["reason"]+" (line "+str(summary["line"])+")"
    helpers = {k: digest(versions.pinned(bundle, k)) for k in ("2.4", "2.1")}
    return prompt, helpers, summary


def _binding(tag, model, prompt, revision, n):
    return dict(run=tag, model=model, prompt=digest(prompt), revision=revision, attempt=n, limit=300)


def _recorded(binding, previous):
    """Read exactly one completed attempt without calling the request path."""
    n = binding["attempt"]
    path = rt.STATE/"attempts"/binding["run"]/f"{n}.json"
    record = json.loads(path.read_bytes())
    if record["binding"] != binding or record["state"] != "answered":
        raise ValueError("attempt binding mismatch or interrupted")
    metrics = record["metrics"]
    if (record["content_hash"] != digest(record["response"])
            or previous["hash"] != record["content_hash"]
            or metrics["model"] != binding["model"]
            or metrics["sha"] != rt.MODELS[binding["model"]][1]
            or any(previous[k] != value for k, value in metrics.items())):
        raise ValueError("reply, usage or model changed")
    return record


def _inference_revision(tag, prompt, revision, original):
    if original["revision"] != revision:
        raise ValueError("comparison revision mismatch")
    actual = original.get("inference_revision", original["revision"])
    if actual == revision:
        return revision
    if (tag != "T03-30b-plain" or bench2.SEAL != _T03_FINAL
            or sha256(prompt.encode()).hexdigest() != _T03_PROMPT
            or actual != digest(["T03", "30b", prompt, {}, _T03_OLD])
            or revision != digest(["T03", "30b", prompt, {}, _T03_FINAL])
            or len(original["attempts"]) != 1):
        raise ValueError("unrecognized inference revision")
    return actual


def _grade(suite, key, response):
    # The original T01/T02 experiment retains its original plain-code contract.
    # T03/T04 apply the same extractor independently of the choice of arm.
    proposed = extract(response) if suite is bench2 else response
    passed = proposed is not None and suite.grade(key, proposed, evaluate)
    return proposed, passed


def run(key, model, assisted=False, *, bundle=None, replay=False):
    suite = bench2 if key in ("T03", "T04") else bench
    item = suite.packet(key)
    if item["kind"] == "worker":
        bundle = bundle or _active()
    prompt, helpers, summary = _prompt(item, assisted, bundle)
    tag = f'{key}-{model}-'+("tools" if assisted else "plain")
    dest = rt.STATE/"results"/(tag+".json")
    revision = digest([key, model, prompt, helpers, suite.SEAL])
    row = dict(key=key, model=model, helpers=helpers, revision=revision, attempts=[], case_pin=suite.SEAL)
    if bundle:
        row["bundle"] = bundle
    if suite is bench2:
        row["extractor"] = sha256(inspect.getsource(extract).encode()).hexdigest()
        if assisted:
            row["repair_helper"] = digest(versions.pinned(bundle, "2.3"))
    if replay:
        original = json.loads(dest.read_bytes())
        if (model == "scripts" or item["kind"] != "worker"
                or original["key"] != key or original["model"] != model
                or original["helpers"] != helpers or original["revision"] != revision
                or original.get("case_pin", suite.SEAL) != suite.SEAL
                or original.get("bundle", bundle) != bundle
                or not 1 <= len(original["attempts"]) <= 2):
            raise ValueError("inconsistent original comparison")
        revision = _inference_revision(tag, prompt, revision, original)
        row.update(inference_revision=revision, original=digest(original),
                   original_status=original["status"], prior_retry_eligible=not original["attempts"][0]["passed"])
    elif dest.exists():
        # Historical scores are immutable. Re-evaluation has its own output directory.
        recorded = json.loads(dest.read_bytes())
        if (recorded["revision"] != revision or recorded.get("bundle", bundle) != bundle
                or recorded["key"] != key or recorded["model"] != model
                or recorded["helpers"] != helpers or recorded.get("case_pin", suite.SEAL) != suite.SEAL):
            raise ValueError("old result has another revision")
        if "inference_revision" in recorded:
            actual = _inference_revision(tag, prompt, revision, recorded)
            _recorded(_binding(tag, model, prompt, actual, 1), recorded["attempts"][0])
        return recorded
    if model == "scripts":
        candidate = bench.baseline(key)
        row.update(status="unavailable" if candidate is None else
                   "passed" if bench.grade(key, candidate, evaluate) else "failed")
    else:
        for n in (1, 2):
            if replay:
                if n > len(original["attempts"]):
                    break
                old = original["attempts"][n-1]
                result = _recorded(_binding(tag, model, prompt, revision, n), old)
            else:
                result = request(tag, model, prompt, revision, n, limit=300)
            proposed, passed = _grade(suite, key, result["response"])
            attempt = dict(passed=passed, hash=result["content_hash"],
                           extracted=proposed != result["response"], **result["metrics"])
            if replay:
                attempt.update(prior_passed=old["passed"], prompt_hash=digest(prompt),
                               prompt_bytes=len(prompt.encode()), source_hash=digest(proposed))
            row["attempts"].append(attempt)
            row["status"] = "passed" if passed else "failed"
            if passed or n == 2:
                break
            if assisted and suite is bench2:
                reason = "The replacement failed a reserved case. Correct the function, checking the described failure: "+summary["reason"]
                brief = _use(bundle, "2.3", dict(reason=reason, attempt=n, source=proposed or result["response"], consistent=True))
                if brief is None:
                    break
                prompt += "\n"+brief
            else:
                prompt += "\nThat failed a reserved case. Re-read the required format, handle edge cases and return only the corrected answer. Previous answer:\n"+result["response"][:1400]
    if replay:
        row["retry_eligible"] = not row["attempts"][0]["passed"]
        row["retry_changed"] = row["prior_retry_eligible"] != row["retry_eligible"]
        row["recorded_attempts"] = len(original["attempts"])
        return row
    rt.save(dest, row)
    print(tag, row["status"], len(row["attempts"]), flush=True)
    return row


def regrade(model):
    """Replay both worker comparisons against a single immutable helper snapshot."""
    bundle = _active()
    rows = []
    for suite in (bench, bench2):
        suite.verify()
        for i, key in enumerate(suite.ids("worker")):
            for flag in (bool(i), not i):
                rows.append(run(key, model, flag, bundle=bundle, replay=True))
    report = dict(bundle=bundle, model=model, rows=rows)
    dest = rt.STATE/"regrade"/(model+".json")
    if dest.exists():
        if json.loads(dest.read_bytes()) != report:
            raise ValueError("existing regrade differs, retain for independent review")
    else:
        rt.save(dest, report)
    return report


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("model", choices=[*rt.MODELS, "scripts"])
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--worker", action="store_true")
    mode.add_argument("--supplement", action="store_true")
    mode.add_argument("--regrade", action="store_true", help="offline worker replay only")
    args = ap.parse_args()
    if args.regrade:
        report = regrade(args.model)
        print("Regraded arms", len(report["rows"]), "retry changes", sum(r["retry_changed"] for r in report["rows"]))
    elif args.worker or args.supplement:
        suite = bench2 if args.supplement else bench
        suite.verify([recipe(k)[1] for k in ("1.4", "2.1", "2.2", "2.3", "2.4")])
        bundle = _active()
        for i, key in enumerate(suite.ids("worker")):
            for flag in (bool(i), not i):
                run(key, args.model, flag, bundle=bundle)
    else:
        bench.verify()
        for key in bench.ids("application"):
            run(key, args.model)
