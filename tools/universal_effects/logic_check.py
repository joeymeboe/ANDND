"""Run one exact independently reviewed logic group on scoped synthetic data."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "evidence/production/universal-effects/r1"
GROUP = BASE / "logic"
TOOLS = ROOT / "tools/universal_effects"
OPENING = "10e68961a1226254438a928e805ee0fbab21bb8e67801393844ef9082a930442"
RECORDS = "a8b96e7b4c33baf6b6e4ea272cef7c18a498813de1ad245f4dc715e1da704904"
UNITS = {"values": ("2.2", "chat1"), "events": ("2.3", "chat3"), "rules": ("3.1", "chat2")}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(raw):
    return sha256(raw).hexdigest()


def pinned(path, expected):
    require(path.resolve(strict=True) == path and path.is_file() and path.stat().st_nlink == 1,
            "Unexpected input " + path.name)
    raw = path.read_bytes()
    require(digest(raw) == expected, "Stale evidence " + path.name)
    return raw


def inputs():
    opening = json.loads(pinned(BASE / "1/review.json", OPENING))
    trusted = {name: pinned(ROOT / name, pin) for name, pin in opening["pins"].items()}
    joined = json.loads(trusted[str((BASE / "1/joined.json").relative_to(ROOT))])
    for name, pin in joined["pins"].items():
        pinned(BASE / name, pin)
    previous = json.loads(pinned(BASE / "2.1/acceptance.json", RECORDS))
    outcome = json.loads(pinned(BASE / "2.1/checked.json", previous["checked"]))
    old = json.loads(pinned(BASE / "2.1/review.json", outcome["review"]))
    require(opening["accepted"] and previous["accepted"] and old["accepted"]
            and old["opening"] == outcome["opening"] == OPENING, "No entry decision")
    fixture = "evidence/production/universal-effects/r1/2.1/vocabularies.json"
    vocabularies = pinned(ROOT / fixture, old["pins"][fixture])
    anchor = TOOLS / "logic.pin"
    require(anchor.resolve(strict=True) == anchor and anchor.stat().st_nlink == 1, "Approval alias")
    identity = anchor.read_text(encoding="ascii").strip()
    receipt = GROUP / "review.json"
    review = json.loads(pinned(receipt, identity))
    require(review["accepted"] is True and review["reviewer"] == "chat4"
            and review["authors"] == {key: role for key, (_, role) in UNITS.items()}
            and review["opening"] == OPENING and review["records"] == RECORDS,
            "Missing independent group review")
    tool = json.loads(pinned(GROUP / "harness.json", review["harness"]))
    require(tool["accepted"] is True and tool["author"] == "chat4"
            and tool["reviewer"] in {"chat1", "chat2", "chat3"},
            "Unreviewed test harness")
    pinned(TOOLS / "logic_check.py", tool["sha256"])
    manifest = review["manifest"]
    names = {"records":"core/records.cjs", **{key:"logic/" + key + ".cjs" for key in UNITS}}
    require(set(manifest["entries"]) == set(manifest["files"]) == set(names.values())
            and all(manifest["files"][path]["role"] == role and not manifest["files"][path]["imports"]
                    for role, path in names.items())
            and manifest["files"][names["records"]]["sha256"] == outcome["source"],
            "Changed source closure")
    # Reuse the reviewed opening inspector. Verify the complete four-module
    # graph together, including structural aliases across new peer modules.
    caller = "tools/universal_effects/stage.py"
    context = {"__file__": str(ROOT / caller), "__name__": "opening"}
    exec(compile(trusted[caller], context["__file__"], "exec"), context)
    data = context["admit"]()
    gate = sys.modules["gate"]
    sources = gate.reviewed(ROOT / "campaign/universal-effects", receipt, identity)
    tests = {}
    for name, (task, _) in UNITS.items():
        cases = gate.decode(pinned(BASE / task / "vectors.json", review["vectors"][task]))
        require(isinstance(cases, list) and cases and len(cases) == len({c["name"] for c in cases})
                and all(set(c) in ({"name", "scope", "input", "expect"}, {"name", "scope", "input", "error"})
                        for c in cases) and any("expect" in c for c in cases) and any("error" in c for c in cases),
                "Incomplete case coverage " + task)
        tests[name] = cases
    return identity, {key: sources[path] for key, path in names.items()}, {
        "contract": gate.decode(data["contract.json"]), "vocabularies": gate.decode(vocabularies), "tests": tests}


HARNESS = r"""
const assert = require('node:assert/strict');
const data = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
const modulesByName = {values, events, rules};
const scopes = new Map(data.vocabularies.map(v => [v.name, records(data.contract, v.scope)]));
const outcomes = [];
for (const [name, cases] of Object.entries(data.tests)) {
  for (const vector of cases) {
    const api = scopes.get(vector.scope);
    assert(api, 'unknown synthetic observer');
    const before = JSON.stringify(vector.input);
    const wantError = Object.hasOwn(vector, 'error');
    let output, caught;
    try { output = modulesByName[name](api, vector.input); }
    catch (e) { caught = e; }
    const row = {unit:name, name:vector.name, refusal:wantError};
    try {
      assert.equal(JSON.stringify(vector.input), before, 'mutated input');
      if (wantError) {
        assert(caught instanceof TypeError, 'expected typed refusal');
        assert.equal(caught.message, vector.error);
      } else {
        if (caught) throw caught;
        assert.deepStrictEqual(output, vector.expect);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(output)), vector.expect);
      }
      row.ok = true;
    } catch (e) {
      row.ok = false;
      row.failure = String(e.message).slice(0,350);
      if (caught) row.thrown = String(caught.message).slice(0,160);
    }
    outcomes.push(row);
  }
}
process.stdout.write(JSON.stringify(outcomes));
"""


def main():
    require(len(sys.argv) == 1 and sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode,
            "Use python3 -I -S -B tools/universal_effects/logic_check.py")
    review, programs, data = inputs()
    # Names and wrapper are fixed above. Only reviewed JS bytes enter the
    # program string. The contents of fixtures travel over stdin exclusively.
    source = "'use strict';\n" + "".join(
        "const " + name + " = ((module)=>{\n" + body.decode() + "\nreturn module.exports;\n})({});\n"
        for name, body in programs.items())
    run = subprocess.run(["/usr/bin/node", "--input-type=commonjs", "--disallow-code-generation-from-strings",
                          "-e", source + HARNESS], env={}, cwd="/", input=json.dumps(data).encode(),
                         capture_output=True, timeout=20)
    require(run.returncode == 0, "Logic check failed " + run.stderr.decode()[:720])
    rows = json.loads(run.stdout)
    require(len(rows) == sum(map(len, data["tests"].values())), "Missing results")
    failed = sum(not r["ok"] for r in rows)
    print(json.dumps({"review":review, "gameplay":False, "count":len(rows), "failed":failed,
                      "programs":{name:digest(raw) for name, raw in programs.items()}, "cases":rows}, indent=2))
    return int(failed != 0)


if __name__ == "__main__":
    sys.exit(main())
