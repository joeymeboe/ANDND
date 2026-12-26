"""Reproduce #74 solo source inspection. The isolated check needs external review."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / "tools/universal_effects"
BASE = ROOT / "evidence/production/universal-effects/r1"
GROUP = BASE / "solo"
PIN = TOOLS / "operations.pin"
REVIEW = GROUP / "review.json"
PROPOSAL = GROUP / "proposal.json"
SCOPE = "isolated synthetic operations check only"
PRECHECK = "b0c975adb412d92810efb71bb5866c8373fac276610bf1502c077fe6198df6d2"
PRIOR = "8c229479151c19962edc17fd1e7ad981a1e83a20102c749c6aab68dfbf950d6b"
RESULT = "ad0e54af5854433b08c13636c9912d43d8192f2cfe6b4b9df63e60bde234747b"
UNITS = {"offers": "2.4", "lifecycle": "2.6", "checks": "3.3", "measure": "4.1", "compiler": "5.1"}


def need(test, message):
    if not test:
        raise ValueError(message)


def digest(data):
    return sha256(data).hexdigest()


def read(path, expected=None):
    need(path.resolve(strict=True) == path and path.is_file() and path.stat().st_nlink == 1,
         "Input is not a unique file " + path.name)
    data = path.read_bytes()
    need(expected is None or digest(data) == expected, "Changed " + path.name)
    return data


def check_prior():
    # Only use the approved #74 input checker. Its test main is never invoked.
    tool = TOOLS / "logic_check.py"
    env = {"__file__": str(tool), "__name__": "sealed_input_check"}
    exec(compile(read(tool, PRECHECK), str(tool), "exec"), env)
    need(read(TOOLS / "logic.pin").strip() == PRIOR.encode(), "Earlier decision changed")
    read(BASE / "logic/review.json", PRIOR)
    report = json.loads(read(BASE / "logic/checked.json", RESULT))
    identity, programs, data = env["inputs"]()
    need(identity == report["review"] == PRIOR and report["failed"] == 0 and
         report["programs"] == {k: digest(v) for k, v in programs.items()}, "Earlier scope changed")
    return sys.modules["gate"], programs, data


def check_documents(data):
    """Cross-reference the authored outcomes without invoking an effect or deriving its answer."""
    known = {v["name"]: v["scope"] for v in data["vocabularies"]}
    contract = data["contract"]
    tally = {}

    def fields(record, body):
        shape = contract["records"][record]
        required = {k for k, v in shape.items() if not v.startswith("?")}
        need(isinstance(body, dict) and required <= body.keys() <= shape.keys(), record + " fixture fields")
        for key, value in body.items():
            kind = shape[key].removeprefix("?")
            if kind in contract["records"]:
                fields(kind, value)
            elif kind.startswith("[") and kind[1:-1] in contract["records"]:
                for item in value:
                    fields(kind[1:-1], item)
            elif kind in contract["enums"]:
                need(value in contract["enums"][kind], "Undeclared " + kind)
        tally[record] = tally.get(record, 0) + 1

    examples = data["tests"]
    for name, cases in examples.items():
        for case in cases:
            if "expect" not in case:
                continue
            given, answer = case["input"], case["expect"]
            scope = known[case["scope"]]
            if name == "offers":
                if "discovery" in given:
                    for card in answer["cards"]:
                        need(set(card) == {"grant","mode","options","status","targets","min","max"},
                             "Discovery exposes a confirmation token or private fields")
                        visible = {e["id"] for e in scope["entities"] if e["active"] and e["visible"]}
                        need(set(card["targets"]) <= visible, "Hidden discovery target")
                    continue
                fields("Grant", given["frame"]["grant"])
                fields("Intent", given["intent"])
                if "command" in given:
                    fields("Command", given["command"])
                if answer["status"] == "offered":
                    fields("Offer", answer["offer"])
                    need(answer["offer"]["intent"] == given["intent"], "Different quoted intent")
            if name == "measure":
                visible = answer["shown"]
                if visible["status"] == "unavailable":
                    need(set(visible) == {"status"}, "Private geometry in refusal")
                else:
                    need(visible["target"] == given["target"] and answer["internal"]["at"] == scope["at"],
                         "Mismatched observer target")
            if name == "lifecycle":
                need(len(answer["frames"]) == len(given["steps"]), "Missing intermediate observations")
                for ledger in (given["ledger"], answer["ledger"]):
                    fields("Measure", ledger["time"])
                    for item in ledger["entries"]:
                        fields("Effect", item["effect"])
                        need(ledger["subject"] == item["effect"]["subject"], "Different effect subject")
            if name == "checks":
                fields("Event", given["event"])
                fields("Event", answer["event"])
                if given.get("prevention"):
                    for record in ("Query", "Fact", "Witness"):
                        fields(record, given["prevention"][record.lower()])
                    need(given["prevention"]["witness"]["id"] == answer["preventionWitness"],
                         "Missing prevention witness")
                if given.get("incoming"):
                    fields("Effect", given["incoming"])
                if answer.get("pool"):
                    fields("Effect", answer["pool"]["effect"])
                    fields("Measure", answer["pool"]["remaining"])
                need(answer["event"]["id"] == given["event"]["id"], "Different event")
                samples = []
                for part in (given, given.get("side", {}), given.get("against", {})):
                    for request in part.get("rolls", []):
                        fields("Sample", request["sample"])
                        samples.append(request["sample"]["id"])
                need(samples == answer["selected"], "Wrong draw order in evidence")
            if name == "compiler":
                artifact = answer["artifact"]
                for definition in artifact["definitions"]:
                    fields("Definition", definition)
                need(digest(json.dumps(artifact, sort_keys=True, separators=(",", ":")).encode()) ==
                     answer["manifest"]["output"], "Unreproducible expected output identity")
    return tally


def collect():
    gate, earlier, data = check_prior()
    hashes, paths, shapes = gate.restrictions()
    prior = gate.inspect({k + ".cjs": v.decode() for k, v in earlier.items()})
    shapes.update({mark: k for k, st in prior.items() for mark in st["fingerprints"]})
    deny = hashes | {digest(v) for v in earlier.values()}, paths, shapes
    folder = ROOT / "campaign/effect-operations"
    files = {}
    for name in ["inputs", *UNITS]:
        filename = name + ".cjs"
        imports = [] if name == "inputs" else ["inputs.cjs"]
        if name == "offers":
            imports.append("measure.cjs")
        files[filename] = dict(role="effect." + name, imports=imports, sha256=digest(read(folder / filename)))
    manifest = dict(version=1, boundary=gate.REVIEW, entries=[k + ".cjs" for k in UNITS], files=files)
    code = gate.verify(folder, manifest, deny)
    pins = {}

    def capture(file):
        content = read(file)
        pins[str(file.relative_to(ROOT))] = digest(content)
        return content

    def table(path):
        return gate.decode(capture(BASE / path))

    for filename in ("operations_check.py", "coverage.py", "gate.py", "imports.cjs"):
        capture(TOOLS / filename)
    data.pop("tests")
    data.update(policies=table("3.3/policies.json"), registry=table("5.1/registry.json"), tests={})
    known = {group["name"] for group in data["vocabularies"]}
    for name, task in UNITS.items():
        rows = table(task + "/vectors.json")
        need(isinstance(rows, list) and len(rows) == len(set(r["name"] for r in rows))
             and all(set(r) in ({"name", "scope", "input", "expect"}, {"name", "scope", "input", "error"})
                     and r["scope"] in known and isinstance(r["input"], dict) for r in rows)
             and any("expect" in r for r in rows) and any("error" in r for r in rows), "Invalid cases " + task)
        data["tests"][name] = rows
    for task in [*UNITS.values(), "5.2"]:
        capture(BASE / task / "receipt.md")
    obligations = table("5.2/coverage.json")
    need(obligations["counts"]["activeProven"] == 0, "Static coverage cannot claim gameplay")
    plan = dict(v=1, author="chat1", scope=SCOPE, prior=PRIOR, priorResult=RESULT, priorTool=PRECHECK,
                documentChecks=check_documents(data),
                gate=pins["tools/universal_effects/gate.py"], parser=gate.PARSER,
                units=UNITS, pins=pins, manifest=manifest,
                counts={name: len(rows) for name, rows in data["tests"].items()})
    return gate, plan, earlier, code, data


# No filesystem imports from the candidate, no case data interpolated as source.
# Synthetic checks deliberately receive a fixed typed API and registry only.
HARNESS = r"""
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const freeze = value => {
  if (value && typeof value === 'object') {
    for (const part of Object.values(value)) freeze(part);
    Object.freeze(value);
  }
  return value;
};
const data = freeze(JSON.parse(require('node:fs').readFileSync(0,'utf8')));
const scopes = new Map(data.vocabularies.map(v => [v.name, records(data.contract, v.scope)]));
const host = Object.freeze({values, rules, policies:data.policies, registry:data.registry,
  digestText:text => createHash('sha256').update(text,'utf8').digest('hex')});
const observed = [];
for (const [name, vectors] of Object.entries(data.tests)) {
  const op = lookup.get('./'+name+'.cjs');
  for (const vector of vectors) {
    const api = scopes.get(vector.scope);
    const row = {unit:name, name:vector.name, refusal:Object.hasOwn(vector,'error')};
    try {
      assert.equal(typeof op,'function');
      assert.ok(api);
      const invoke = () => op(api,vector.input,host);
      if (row.refusal) {
        assert.throws(invoke, err => err instanceof TypeError && err.message === vector.error);
      } else {
        const got = invoke();
        assert.deepStrictEqual(got,vector.expect);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(got)),got);
        if (name === 'compiler') assert.deepStrictEqual(invoke(),got);
        if (name === 'lifecycle') {
          // Preserve the actual serialized ledger at every step. Resume the
          // next step from that copy and compare with the uninterrupted trace.
          const reopen = part => {
            const ledger = JSON.parse(JSON.stringify(part.ledger));
            const restored = op(api,freeze({...vector.input,ledger,steps:[]}),host);
            assert.deepStrictEqual(restored,{ledger:part.ledger,frames:[],current:part.current});
            return restored.ledger;
          };
          let cursor = vector.input.ledger;
          for (const [n,step] of vector.input.steps.entries()) {
            const part = op(api,freeze({...vector.input,ledger:cursor,steps:[step]}),host);
            assert.deepStrictEqual(part.frames,[vector.expect.frames.at(n)]);
            cursor = reopen(part);
          }
          assert.deepStrictEqual(cursor,reopen(got));
        }
      }
      row.ok = true;
    } catch (err) {
      row.ok = false;
      row.failure = String(err.message).slice(0,300);
    }
    observed.push(row);
  }
}
process.stdout.write(JSON.stringify(observed));
"""


def selected(plan, tasks):
    # Only the external reviewer may name units. An entry always includes its
    # complete local dependency set, even if its own vectors exercise one path.
    need(isinstance(tasks, list) and tasks and all(t in UNITS.values() for t in tasks)
         and len(set(tasks)) == len(tasks), "Unknown or repeated task")
    allowed = {name for name, task in UNITS.items() if task in tasks}
    for name in allowed:
        for dependency in plan["manifest"]["files"][name + ".cjs"]["imports"]:
            need(dependency == "inputs.cjs" or dependency[:-4] in allowed,
                 "Also review the dependency " + dependency)
    return allowed


def execute(earlier, code, data, allowed):
    # Names are constants. Every module runs from the exact in-memory bytes inspected above.
    js = ["'use strict';"]
    for name in ("records", "values", "rules"):
        if (name == "values" and "checks" not in allowed) or (name == "rules" and "compiler" not in allowed):
            js.append("const " + name + " = undefined;")
            continue
        js.append("const " + name + " = ((module)=>{\n" + earlier[name].decode() +
                  "\nreturn module.exports;\n})({});")
    js.append("const lookup = new Map();")
    for filename, raw in code.items():
        need(filename in {k + ".cjs" for k in ["inputs", *UNITS]}, "Unexpected name")
        if filename != "inputs.cjs" and filename[:-4] not in allowed:
            continue
        js.append("lookup.set(" + json.dumps("./" + filename) + ",((module,require)=>{\n" +
                  raw.decode() + "\nreturn module.exports;\n})({},id=>lookup.get(id)));")
    data["tests"] = {k: cases for k, cases in data["tests"].items() if k in allowed}
    if "checks" not in allowed:
        del data["policies"]
    if "compiler" not in allowed:
        del data["registry"]
    run = subprocess.run(["/usr/bin/node", "--disallow-code-generation-from-strings", "-e",
                          "\n".join(js) + HARNESS], input=json.dumps(data, allow_nan=False).encode(),
                         capture_output=True, timeout=30, cwd="/", env={})
    need(run.returncode == 0, "Isolated harness failed " + run.stderr.decode()[:320])
    results = json.loads(run.stdout)
    need([(r["unit"], r["name"]) for r in results] ==
         [(k, v["name"]) for k, cases in data["tests"].items() for v in cases], "Incomplete case list")
    return results


def main():
    need(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode and
         sys.argv[1:] in (["--inspect"], ["--propose"], ["--check"]),
         "Use python3 -I -S -B tools/universal_effects/operations_check.py --inspect, --propose or --check")
    mode = sys.argv[1]
    if mode == "--check":
        need(PIN.exists() and REVIEW.exists(), "Awaiting external independent review")
        approval = read(PIN).decode("ascii").strip()
        raw = read(REVIEW, approval)
    gate, plan, earlier, programs, data = collect()
    proposal = (json.dumps(plan, indent=2, sort_keys=True) + "\n").encode()
    if mode == "--propose":
        need(not PIN.exists() and not REVIEW.exists(), "Preserve reviewed inputs")
        need(PROPOSAL.resolve() == PROPOSAL, "Proposal path alias")
        if PROPOSAL.exists():
            read(PROPOSAL)
        PROPOSAL.write_bytes(proposal)
    need(read(PROPOSAL) == proposal, "Proposal no longer matches")
    if mode != "--check":
        print(json.dumps(dict(proposal=digest(proposal), cases=plan["counts"], executed=False)))
        return 0
    decision = gate.decode(raw)
    need(decision["accepted"] is True and decision["author"] == "chat1" and
         decision["reviewer"] in {"chat2", "chat3", "chat4"} and decision["scope"] == SCOPE and
         decision["proposal"] == digest(proposal) and decision["gate"] == plan["gate"] and
         decision["parser"] == plan["parser"] and decision["manifest"] == plan["manifest"] and
         decision["gaps"] == [], "Incomplete or stale source decision")
    allowed = selected(plan, decision["tasks"])
    outcomes = execute(earlier, programs, data, allowed)
    failed = sum(r["ok"] is not True for r in outcomes)
    print(json.dumps(dict(review=approval, proposal=digest(proposal), tasks=decision["tasks"],
                          gameplay=False, count=len(outcomes),
                          failed=failed, cases=outcomes), indent=2))
    return int(failed != 0)


if __name__ == "__main__":
    sys.exit(main())
