"""Read scoped checklist evidence from the supplied public Markdown snapshot."""
from graphlib import TopologicalSorter
import re


SIGNED = {"complete", "checked", "accepted", "passed", "verified"}
OPEN = {"planned", "ready", "blocked", "in progress", "awaiting verification"}
HELD = {"paused", "reopened", "superseded", "retired", "historical", "partial"}


def _result(status, source=None, done=None, total=None, percent=None):
    if total is not None:
        percent = round(100 * done / total, 1)
    return dict(status=status, source=source, done=done, total=total, percent=percent)


def _section(text, title):
    """Keep one heading and its descendants, excluding adjacent editions."""
    headings = list(re.finditer(r"^ {0,3}(#{1,6})[ \t]+(.+)$", text, re.M))
    matches = [h for h in headings if h[2].strip() == title]
    if len(matches) != 1:
        return None
    start = matches[0]
    end = next((h.start() for h in headings
                if h.start() > start.start() and len(h[1]) <= len(start[1])), len(text))
    return text[start.start():end]


def _todo(text, number, dedicated):
    # Only the first summary belongs to the numbered item. Later lines include
    # measurements, earlier releases and separately numbered child items.
    path = "TODO.md"
    lines = text.splitlines()
    marker = re.compile(rf"^(\s*)- \[([ xX])\] .+?\(#{number}\)\s*$")
    hits = [(i, m) for i, line in enumerate(lines) if (m := marker.match(line))]
    if not hits:
        return _result("missing TODO item")
    if len(hits) != 1:
        return _result("duplicate TODO item", path)
    i, match = hits[0]
    checked = match[2] != " "
    line = lines[i + 1] if i + 1 < len(lines) else ""
    if not line.startswith(match[1] + " "):
        line = ""
    summary = line.strip().replace("**", "").lower()
    first = summary.split(" · ")[0]
    held = re.search(r"\b(paused|reopened|superseded|retired|historical|partial)\b", summary)
    if held:
        return _result(held[1], path)
    if re.search(r"\b(original|prior)\b", summary):
        return _result("historical checks", path)
    status = "complete" if checked else "open"
    if not dedicated or re.search(r"\b(shared|related|no(?: dedicated)?) brain tree\b", summary):
        return _result(status, path)

    lead = re.fullmatch(r"(\d+(?:\.\d+)?)%(?: signed off| of the scoped checks)?", first)
    fraction = re.fullmatch(r"(\d+)/(\d+) (?:accepted|signed off|checks)", first)
    if not (lead or fraction):
        return _result(status, path)
    percent = float(lead[1]) if lead else None
    counts = re.findall(r"(?:^| · )(\d+)/(\d+)\b", summary)
    if len(counts) > 1 or summary.count("%") > 1:
        return _result("ambiguous TODO counts", path)
    done = total = None
    if counts:
        try:
            done, total = map(int, counts[0])
        except ValueError:
            return _result("invalid TODO counts", path)
        if not 0 <= done <= total or not total:
            return _result("invalid TODO counts", path)
        measured = round(100 * done / total, 1)
        if percent is not None and measured != percent:
            return _result("conflicting TODO counts", path)
        percent = measured
    if not 0 <= percent <= 100 or checked != (percent == 100):
        return _result("conflicting TODO status", path)
    return _result(status if checked or not percent else "in progress", path, done, total, percent)


def _shape(text):
    # N and M can be declared in separate sentences. Older plans instead
    # use a compact shape in the Brain Tree title or revision statement.
    n, m = (set(re.findall(rf"\b{letter}\s*=\s*(\d+)\b", text)) for letter in "NM")
    if n or m:
        (width,), (depth,) = n, m
    else:
        shapes = {pair for line in text.splitlines()
                  if re.search(r"\b(tree|plan|nodes|shape|branches)\b", line, re.I)
                  for pair in re.findall(r"\b(\d+)(?: branches)?\s*×\s*(\d+)\b", line)}
        ((width, depth),) = shapes
    return int(width), int(depth)


def _rows(text):
    """Read status tables, including separate task and integration tables."""
    header = None
    for line in text.splitlines():
        if not line.startswith("|") or not line.rstrip().endswith("|"):
            header = None
            continue
        cells = [s.strip() for s in re.split(r"(?<!\\)\|", line.strip()[1:-1])]
        if "ID" in cells or "Node" in cells:
            header = cells
            continue
        if not header or re.fullmatch(r"[: -]+", cells[0]):
            continue
        fields = dict(zip(header, cells, strict=True))
        if len(fields) != len(header) or not all(cells):
            raise ValueError
        columns = [c for c in ("Status", "State", "Execution and evidence", "Execution and status")
                   if c in fields]
        if not columns:
            # Some older SMART tables contain only instructions in Execution.
            # Count this column only with an explicit leading state.
            columns = ["Execution"]
        column, = columns
        parts = fields.get(column, "").lower().split(" · ")
        value = parts[0].strip("*")
        if column == "Execution and status" and value not in SIGNED | OPEN | HELD:
            value = parts[-1].strip("*")
        state = re.sub(r"^\[([^]]+)\]\([^)]+\)$", r"\1", value).replace("_", " ")
        if column == "Execution" and state not in SIGNED | OPEN | HELD:
            continue
        key = fields.get("ID", fields.get("Node")).split(" · ")[0]
        yield key, state, fields


def _schedule(text, path):
    n, m = _shape(text)
    states = {}
    needs = {}
    for key, state, fields in _rows(text):
        if state in HELD:
            return _result(state, path)
        if key in states or state not in SIGNED | OPEN:
            return _result("ambiguous schedule", path)
        parts = [] if key == "root" else key.split(".")
        if len(parts) > m or any(not re.fullmatch("[1-9][0-9]*", p) or int(p) > n for p in parts):
            raise ValueError
        parent = (".".join(parts[:-1]) or "root") if parts else "—"
        if fields.get("Parent", parent) != parent or fields.get("Depth", str(len(parts))) != str(len(parts)):
            raise ValueError
        states[key] = state
        refs = fields.get("Needs", fields.get("Depends", ""))
        if re.fullmatch(r"[0-9., ]+", refs):
            needs[key] = re.split(r"[, ]+", refs)

    # Unique, in-range IDs of exactly this cardinality imply full expansion.
    # Bound dimensions by observed rows before any exponentiation.
    size = len(states)
    if not (2 <= n <= size and 1 <= m <= size.bit_length()) or size != (n ** (m + 1) - 1) // (n - 1):
        return _result("incomplete status table", path)
    for key in states:
        if key != "root":
            needs.setdefault(key.rpartition(".")[0] or "root", []).append(key)
    for key, refs in needs.items():
        if any(ref not in states or ref == key or
               (states[key] in SIGNED and states[ref] not in SIGNED) for ref in refs):
            return _result("conflicting schedule", path)
    TopologicalSorter(needs).prepare()
    done = sum(s in SIGNED for s in states.values())
    status = states["root"]
    if status in SIGNED:
        status = "complete"
    elif done and status == "planned":
        status = "in progress"
    return _result(status, path, done, size)


def progress(row, texts):
    """Use the primary item's summary or its dedicated schedule, never a secondary plan."""
    if row.get("state"):
        return _result(row["state"], row.get("catalog"))
    plans = row.get("plans", [])
    source = plans[0] if plans and plans[0] in texts else None
    coverage = row.get("coverage", "dedicated" if plans else "none")
    text = texts[source] if source else ""
    if row.get("section"):
        text = _section(text, row["section"])
        if text is None:
            return _result("missing or ambiguous section", source)
    if coverage == "dedicated":
        hold = re.search(r"^(?:#+ |\*\*|Status: )?(paused|reopened|superseded|retired|historical)\b",
                         text, re.I | re.M)
        if hold:
            return _result(hold[1].lower(), source)
    if "todo" in row:
        return _todo(texts.get("TODO.md", ""), row["todo"], coverage == "dedicated")
    if not source:
        return _result("missing plan" if plans else "unknown")
    if coverage != "dedicated":
        return _result(coverage + " plan" if coverage != "none" else "unknown", source)
    try:
        return _schedule(text, source)
    except ValueError:
        return _result("unverified schedule", source)
