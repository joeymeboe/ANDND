"""Negative controls. These strings are parsed as data and never executed."""
from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import gate


def probes():
    passed = []

    def refuse(name, test, message):
        try:
            test()
        except (ValueError, FileNotFoundError) as error:
            if message not in str(error):
                raise
            passed.append(name)
            return
        raise AssertionError("Unexpected admission: " + name)

    with TemporaryDirectory() as temporary:
        folder = Path(temporary).resolve() / "inputs"
        folder.mkdir()
        main = folder / "one.cjs"
        leaf = folder / "two.cjs"
        leaf.write_text("'use strict'; function read(entry) { const price = entry.price; "
                        "return {amount:Math.abs(price)}; } module.exports = read;")
        main.write_text("'use strict'; const part = require('./two.cjs'); module.exports = part;")
        manifest = dict(version=1, boundary=gate.REVIEW, entries=[main.name], files={
            main.name: dict(role="entry", sha256=gate.digest(main.read_bytes()), imports=[leaf.name]),
            leaf.name: dict(role="value", sha256=gate.digest(leaf.read_bytes()), imports=[])})
        blocked = (set(), set(), {})

        def check():
            return gate.verify(folder, manifest, blocked)

        original = deepcopy(manifest)
        copy = check()
        if list(copy) != [leaf.name, main.name]:
            raise AssertionError("Dependency order")
        passed.append("clean, exact closure")
        clean = leaf.read_bytes()
        leaf.write_bytes(b"stale")
        refuse("changed dependency", check, "Unverified metadata")
        if copy[leaf.name] != clean:
            raise AssertionError("Mutable admitted input")
        leaf.write_bytes(clean)
        cached = folder / "cache.cjs"
        cached.write_bytes(b"unused")
        refuse("unlisted cache", check, "Unlisted")
        cached.unlink()
        cached.symlink_to(leaf)
        refuse("linked alias", check, "Aliased edge")
        cached.unlink()
        blocked[0].add(gate.digest(clean))
        refuse("renamed exclusion", check, "Excluded or duplicate")
        blocked[0].clear()
        blocked[1].add(main.name)
        refuse("obsolete path", check, "Excluded path")
        blocked[1].clear()
        manifest["files"][leaf.name]["role"] = "entry"
        refuse("duplicate authority", check, "Duplicate responsibility")
        manifest = deepcopy(original)
        manifest["files"][main.name]["imports"] = []
        refuse("omitted edge", check, "Unapproved dependencies")
        manifest = deepcopy(original)
        manifest["boundary"] = "old"
        refuse("stale proof", check, "Unknown contract")
        manifest = deepcopy(original)
        proof = folder.parent / "review.json"
        refuse("missing proof", lambda: gate.reviewed(folder, proof, ""), "review.json")
        proof.write_text(json.dumps(dict(author="one", reviewer="one", accepted=True)))
        refuse("self approval", lambda: gate.reviewed(folder, proof, gate.digest(proof.read_bytes())),
               "independent review")
        refuse("duplicate JSON field", lambda: gate.decode(b'{"x":0,"x":1}'), "Repeated field")

        def substitute(body, deps=None):
            leaf.write_text("'use strict'; " + body)
            manifest["files"][leaf.name].update(sha256=gate.digest(leaf.read_bytes()), imports=deps or [])

        for title, source, failure in [
            ("hidden import", "if(false) require('./bad.cjs'); module.exports=1;", "host reference"),
            ("dynamic loader", "const a=require(foo); module.exports=a;", "computed import"),
            ("native import", "const a=require('node:fs'); module.exports=a;", "Nonlocal edge"),
            ("outside root", "const a=require('../x.cjs'); module.exports=a;", "Nonlocal edge"),
            ("missing input", "const a=require('./bad.cjs'); module.exports=a;", "Missing dependency"),
            ("lazy reference", "module.exports=()=>import('./bad.cjs');", "ImportExpression"),
            ("computed invocation", "module.exports=a=>a['con'+'structor']();", "computed member"),
            ("generated text", "module.exports=eval('unused');", "host reference"),
            ("ambient roll", "module.exports=Math.random();", "host reference"),
            ("wrapper dependency", "module.exports=arguments[1]('./x.cjs');", "host reference"),
            ("host helper", "module.exports=forgottenHook();", "two.cjs:1 unbound name forgottenHook"),
            ("sibling scope", "function f(load) {return load;} module.exports=load();", "unbound name load"),
            ("key as binding", "const r={read:2}; module.exports=read();", "unbound name read"),
            ("quoted member", "const {'constructor':a}=Object; module.exports=a;", "unavailable property"),
        ]:
            substitute(source)
            refuse(title, check, failure)
        substitute("const a=require('./one.cjs'); module.exports=a;", [main.name])
        refuse("cycle", check, "Dependency cycle")
        markers = gate.inspect({"sample.cjs": "'use strict'; module.exports=x=>x+110;"})
        blocked[2].update(dict.fromkeys(markers["sample.cjs"]["fingerprints"], "marker"))
        substitute("/* renamed */ module.exports = value => value + 110;")
        refuse("structural clone", check, "Structural duplicate")
    return dict(task="1.5", clean=1, refused=len(passed)-1, controls=passed, executedInputs=0)


if __name__ == "__main__":
    print(json.dumps(probes(), indent=2))
