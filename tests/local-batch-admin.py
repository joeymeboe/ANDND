"""Small failure cases for the two supervised administration commands."""
from pathlib import Path
from tempfile import TemporaryDirectory
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools.local_agents.batch_admin import compile_jobs, decisions, digest, grade, load, repair, rt
from tools.local_agents.batch_meter import delta

def rejects(fn):
    try:
        fn()
    except ValueError:
        return
    raise AssertionError("unexpected acceptance")


case = dict(id="example", brief="Return a boolean for each input.", rows=[[x] for x in range(7)],
            expected=[True] * 7)
spec = compile_jobs([case])[0]["spec"]
assert len(spec["cases"][1][0]) == 3
assert grade("def example(data): return [True]*len(data)", spec, case) is None
assert grade("def example(data): return [True if x<3 else 1 for x, in data]", spec, case)["row"] == 3
assert grade("def example(data): return [True]*min(len(data),3)", spec, case) == "row count"
report = {"rows": [{"id": "a", "issue": None}, {"id": "b", "issue": "row count"}]}
pin = digest(report)
rejects(lambda: decisions(report, "changed", {"b"}))
rejects(lambda: decisions(report, pin, set()))
assert decisions(report, pin, {"b"}) == {"a": "accept", "b": "return"}
mark = dict(turn="same", model="test", at=1, usage=dict(input_tokens=120, cached_input_tokens=100,
            output_tokens=20, total_tokens=140))
end = dict(mark, at=3, usage=dict(input_tokens=160, cached_input_tokens=130, output_tokens=27,
                                total_tokens=187))
assert delta(mark, end) == dict(cached=30, uncached=10, output=7, elapsed=2)
rejects(lambda: delta(mark, dict(end, turn="other")))
rejects(lambda: delta(end, mark))
rejects(lambda: delta(mark, dict(end, usage=dict(end["usage"], total_tokens=188))))

with TemporaryDirectory() as tmp:
    home = Path(tmp)
    folder = home / "admin"
    batch = dict(jobs=compile_jobs([case]), trial=False)
    scope = digest([digest(batch), [case]])
    rt.save(home/"batch.json", batch)
    rt.save(folder/"scope.json", scope)
    rt.save(folder/"pack.json", [dict(case, expected=[True]*6+[False])])
    rejects(lambda: load(home))
    rt.save(folder/"pack.json", [case])
    report = dict(scope=scope, rows=[dict(id="example", issue="no offer")])
    review = digest(report)
    rt.save(folder/"local.json", report)
    rt.save(folder/"local-closed.json", dict(review=review, actions={"example":"return"}))
    rejects(lambda: repair(home,"local",review,{}))
    assert repair(home,"local",review,{"example":"def example(data): return [True]*len(data)"}) == {"example":7}
print("Observation drift, row count, review decisions, replacements and usage boundaries passed.")
