"""Only trusted, redacting adapters supply observation tokens."""
import hashlib
import json
import re


def digest(data):
    if not isinstance(data, bytes):
        data = json.dumps(data, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    return hashlib.sha256(data).hexdigest()


def token(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,95}", value):
        raise ValueError("unsafe observation token")
    return value


def group(rows):
    groups = {}
    for row in rows:
        if set(row) != set("stage source location reason cause checks missing role facts".split()):
            raise ValueError("unexpected observation fields")
        if row["stage"] not in ("compiler", "map", "import", "replay") or row["role"] not in ("agent", "protected"):
            raise ValueError("unsupported classification")
        if not re.fullmatch("[0-9a-f]{64}", row["source"]):
            raise ValueError("source revision required")
        identity = {field: token(row[field]) for field in ("stage","cause","role","reason","source","missing")}
        key = digest(identity)
        issue = groups.setdefault(key, dict(identity, key=key, locations=set(), checks=set(), facts=set(),
                                            dependencies=[identity["cause"]], remedy="hold", status="held",
                                            before="failed-or-held", after="unverified"))
        issue["locations"].add(token(row["location"]))
        for field in ("checks","facts"):
            if not isinstance(row[field], list) or not row[field]:
                raise ValueError("missing check or fact")
            issue[field].update(map(token, row[field]))
    for _, issue in sorted(groups.items()):
        for field in ("locations","facts","checks"):
            issue[field] = sorted(issue[field])
        yield issue


def bind_dependency(rows, dependency):
    """An owning adapter can identify a shared upstream cause across locations.

    A reason or nearby row number alone never establishes that relationship.
    Other grouping dimensions, including the approval role, stay intact.
    """
    rows = list(rows)
    if not isinstance(dependency,str) or not dependency.strip():
        raise ValueError("explicit dependency required")
    list(group(rows))
    return [dict(row,cause="dep-"+digest(dependency)) for row in rows]
