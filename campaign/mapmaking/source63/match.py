"""Evidence-only location links. Neither document order nor proximity breaks ties."""
import re
import unicodedata
from collections import defaultdict
from statistics import median

_CODE = r"(?:[A-Za-z]{0,3}\d{1,4}(?:\.?[A-Za-z])?|[A-Z])"
_KEYED = re.compile(
    rf"^(?:(?i:room|area|location|site)\s+|#)?({_CODE})"
    r"(?:[.):\]–—-]\s*|\s+[-–—:]?\s*|$)(.*)$")
_SCOPE = re.compile(
    r"\b(?:(floor|level|tier|story|storey|variant|version)\s*[:#-]?\s*([\w]+)|"
    r"(ground|lower|upper|first|second|third|\d+(?:st|nd|rd|th))\s+(floor|level|story|storey))\b", re.I)
_NUMBERS = dict(first="1", second="2", third="3", one="1", two="2", three="3")


def _norm(text):
    text = re.sub(r"^(\d+)\.([a-zA-Z])$", r"\1\2", text)
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split()).strip(" .:()[]")


def _scope(text):
    result = {}
    for a, b, c, d in _SCOPE.findall(text.lower()):
        category = "variant" if a in ("variant", "version") else "floor"
        value = re.sub(r"^(\d+)(st|nd|rd|th)$", r"\1", b or c)
        if value in ("plan", "map", "of", "is"):
            continue
        result[category] = _NUMBERS.get(value, value)
    return result


def _named(text):
    return (0 < len(text.split()) <= 8 and text[:1].isupper()
            and not re.search(r"[.!?;]", text)
            and all(w[:1].isupper() or w.lower() in ("of", "the", "and", "to", "in", "at")
                    for w in text.split()))


def _heading(text, names):
    """Return key, title, inline body. Avoid treating 'A door opens' as key A."""
    text = re.sub(r"^#{1,6}\s+", "", text).strip("* ")
    if re.match(r"(?i)^\d*d\d+\s+#\d+", text):
        return
    keyed = _KEYED.match(text)
    if keyed:
        key, rest = keyed.groups()
        if (len(key) == 1 and key.isalpha() and rest and
                text.startswith(key + " ") and not _named(rest)):
            keyed = None
        elif rest and rest[0].islower() and text.startswith(key + " "):
            keyed = None
    if keyed:
        key = key.replace(".", "")
        parts = re.split(r"\s+-\s+|\s*[–—]\s*|[.:]\s+", rest, maxsplit=1)
        title, body = parts[0], parts[1] if len(parts) == 2 else ""
        if not body and (len(title.split()) > 9 or title.endswith((".", "!", "?"))):
            return key, key, rest
        return key, title.strip(": ") or key, body
    title, _, body = text.partition(":")
    if _norm(title) in names or _named(title):
        return title, title, body.strip()


def _paragraph(line, names):
    """A font change can delimit the heading even without punctuation."""
    text = line["text"].strip()
    prefix = line.get("boldPrefix", "").strip()
    if prefix and text.startswith(prefix) and len(prefix) < len(text):
        title = prefix.rstrip(" .:–—-")
        parsed = _heading(title, names)
        if parsed and (_KEYED.match(title) or _norm(title) in names):
            body = text[len(prefix):].lstrip(" .:–—-")
            if parsed[0] != parsed[1] or not _KEYED.match(title):
                return parsed[0], parsed[1], body
    return _heading(text, names)


def _inline_style(line):
    key = _KEYED.match(line["text"].strip())
    if key:
        parts = re.fullmatch(r"(.{1,70}?)\s*([–—:]|\s-)\s*(.+)", key[2])
        if parts and parts[1][0].isupper() and len(parts[1].split()) <= 8:
            return parts[2].strip(), key[1]


def _inline_family(pages):
    """Learn repeated identifier + title + separator styles across pages."""
    styles = defaultdict(set)
    for page in pages:
        for line in page["lines"]:
            if line.get("role") in ("table", "caption", "marker"):
                continue
            style = _inline_style(line)
            if style:
                styles[page["doc"], style[0]].add(style[1])
    return {style for style, keys in styles.items() if len(keys) >= 2}


def _body_row(line):
    """An ID followed directly by a sentence has no separate title."""
    prefix = line.get("boldPrefix","").strip().rstrip(" .:–—-)")
    if line.get("inlineRun"):
        return
    m = re.match(r"^([A-Za-z]?\d+[a-zA-Z]?|[A-Z])[.):]\s+(.+)", line["text"].strip())
    if not m or (prefix and prefix != m[1]) or _inline_style(line):
        return
    body = m[2]
    first = re.split(r"[.:]\s",body,1)[0]
    if (_named(first) or re.match(r"^\d+\s*[-–]\s*\d+",body)
            or (len(first.split()) < 3 and not body.endswith(('.', '!', '?')))):
        return
    return m[1], m[1], body


def _body_series(lines):
    """Require varied identifiers on a recurring left margin, not a stray number in prose."""
    candidates = [(l, _body_row(l)) for l in lines if l.get("role") not in ("table","marker","caption")]
    candidates = [(line["box"],row) for line,row in candidates if row]
    series = {}
    for box,row in candidates:
        h = box[3]-box[1]
        keys = {v[0] for other,v in candidates if abs(other[0]-box[0]) <= .7*h
                and .6*h <= other[3]-other[1] <= 1.5*h}
        if len(keys) >= 3:
            series[tuple(box)] = row
    return series


def _inside(box, region):
    x, y = (box[0]+box[2])/2, (box[1]+box[3])/2
    return region[0] <= x <= region[2] and region[1] <= y <= region[3]


def _pdf_role(line, previous, parsed, names, body_size):
    """Distinguish native PDF headings, prose and unrelated display text."""
    size = line.get("size") or body_size
    prominent = line.get("bold") or size > 1.08 * body_size
    left, top, _, bottom = line["box"]
    if previous:
        x, y, _, base = previous["box"]
        # PDF drawing order may emit a running header after a body paragraph.
        if top < y - size and abs(x - left) < size and size > 1.4 * body_size:
            return "skip"
        separated = top - base > .75 * size or bottom < y
    else:
        separated = True
    if parsed:
        key, title, body = parsed
        keyed = bool(_KEYED.match(line["text"].strip()))
        labeled = _norm(title) in names
        if not keyed and not labeled:
            if size > 1.4 * body_size:
                return "boundary"
            if not prominent:
                return "body"
        if prominent:
            return "heading"
        # In uniform typography require a title or a separate block. A
        # sentence following a number in continuous prose is weak evidence.
        if keyed and body and key == title and not separated:
            return "body"
        if keyed and not separated and not _named(title) and not labeled:
            return "body"
        return "heading"
    if size > 1.4 * body_size:
        return "boundary"
    return "body"


_TABLE_TITLE = re.compile(
    r"^(?:map legend|legend|symbol key|table(?:\s+\d+)?|random encounters?|"
    r"roll\s+(?:result|effect|encounter)|d%|(?-i:\d*d(?:4|6|8|10|12|20|100)))(?:\s*[:.—–-].*|\s*)$", re.I)
_NUMBERED = re.compile(r"^(?:#|(?i:area|room|site|location)\s+)?[A-Za-z]{0,3}\d{1,4}[a-zA-Z]?(?:\s|[.):\]–—-]|$)")
_RANGE = re.compile(r"^\d+\s*[-–—]\s*\d+\b")


def _screen(page):
    """Exclude table cells before measuring recurring paragraph styles."""
    regions = [a["box"] for a in page.get("layout", [])
               if a["kind"] in ("table", "table_title") and a.get("confidence", 1) >= .45]
    regions.extend(a["box"] for a in page.get("legends", []))
    block = None
    lines = []
    for i,line in enumerate(page["lines"]):
        text = line["text"].strip()
        box = line["box"]
        height = max(1, box[3]-box[1])
        if block and (not -height <= box[1]-block[3] <= 2*height
                      or abs(box[0]-block[0]) > 4*height or _scope(text)):
            block = None
        # A heading for a range of rooms can precede individual descriptions.
        # Dice tables instead advance beyond the end of the preceding range.
        interval = re.match(r"^(\d+)\s*[-–—]\s*(\d+)\b",text)
        if interval and not block:
            first,last=map(int,interval.groups())
            nested={int(m[1]) for following in page['lines'][i+1:i+10]
                    if (m:=re.match(r"^(\d+)[.:)]\s",following['text'].strip()))
                    and first<=int(m[1])<=last}
            if len(nested)>=2:
                lines.append(dict(line,role="caption"))
                continue
        if block or _TABLE_TITLE.fullmatch(text) or interval:
            block = box
        if (block or line.get("role") in ("table", "legend")
                or any(_inside(box, r) for r in regions)):
            line = dict(line, role="table")
        runs = list(re.finditer(r"(?<!\S)\d{1,4}[a-zA-Z]?:\s+(?=[A-Z])", text))
        if (len(runs) >= 2 and runs[0].start() == 0
                and line.get("role") not in ("table", "caption", "marker")):
            # Keep the actual source line box for each run. The paragraph
            # key distinguishes two citations of the same line.
            starts = [m.start() for m in runs] + [len(text)]
            for a, b in zip(starts, starts[1:]):
                lines.append(dict(line, text=text[a:b].strip(), role="heading",
                                  boldPrefix="", inlineRun=True))
        else:
            lines.append(line)
    return dict(page, lines=lines)


def _neighbor_heading(lines, i, names):
    """Recover detached codes and sentence-case headings in plain body type."""
    line = lines[i]
    text = line["text"].strip()
    if not _NUMBERED.match(text) or _RANGE.match(text):
        return
    parsed = _paragraph(line, names)
    if not parsed:
        return
    key, title, body = parsed
    if body and key == title and re.match(r"^\d+[A-Za-z]?:\s+[A-Z]", text):
        return parsed
    if (body and key != title and title[:1].isupper() and len(title.split()) <= 8
            and (_named(title) or len(title.split()) <= 3 or _inline_style(line))):
        return parsed
    if i+1 == len(lines):
        return
    following = lines[i+1]
    left, top, right, bottom = line["box"]
    x, y, _, base = following["box"]
    h = max(bottom-top, base-y, 1)
    other = following["text"].strip()
    if (following.get("role") in ("table", "marker", "caption")
            or not other or _NUMBERED.match(other)
            or not -h <= y-bottom <= 1.8*h or not left-h <= x <= right+3*h):
        return
    if key == title and not body:
        if i and not line.get("bold"):
            previous = lines[i-1]["text"].strip()
            if re.search(r"(?i)\b(?:area|room|page|see|location|to)$", previous):
                return
        return parsed
    if (not body and title[:1].isupper() and len(title.split()) <= 8
            and not re.search(r"[!?;]", title) and other[:1].isupper()):
        return parsed


def _sections(pages, names):
    pages = [_screen(page) for page in pages]
    families = _inline_family(pages)
    scopes = defaultdict(dict)
    for page in pages:
        current = None
        bodies = _body_series(page["lines"])
        doc = page["doc"]
        excluded = [item["box"] for group in ("panels", "captions", "legends", "labels")
                    for item in page.get(group, [])]
        # A leader can start anywhere next to a paragraph, including on the
        # white margin of an embedded figure. Read the cited block only once.
        indexed = {tuple(l["box"]):l for l in page["lines"]}
        anchored = set()
        for label in page.get("labels", []):
            leader = label.get("leader")
            if not leader or len(leader.get("lines", [])) < 2:
                continue
            if any(tuple(b) not in indexed or indexed[tuple(b)].get("role") == "table"
                   for b in leader["lines"]):
                continue
            block = [indexed[tuple(b)] for b in leader["lines"]]
            anchored.update(tuple(b) for b in leader["lines"])
            key, title, inline = label["text"], leader["title"], leader["inline"]
            text = "\n".join([inline]+[l["text"] for l in block[1:]]).strip()
            bounds = [f(v) for f,v in zip((min,min,max,max),zip(*leader["lines"]))]
            yield dict(key=key,title=title,scope={},priority=page.get("priority",0),
                       description=dict(doc=doc,page=page["page"],box=bounds,text=text))
        sizes = [line["size"] for line in page["lines"] if line.get("size")]
        body_size = median(sizes) if sizes else None
        detached = None
        previous = None
        table = None
        for i, line in enumerate(page["lines"]):
            text = line["text"].strip()
            box = line["box"]
            if tuple(box) in anchored or line.get("role") == "table":
                current = None
                continue
            if line.get("role") in ("caption", "marker"):
                continue
            if not text or any(_inside(box, region) for region in excluded):
                continue
            # A numbered roll table can look exactly like a room key. Scope
            # the exclusion to the declared dice range and text column.
            dice = re.search(r"(?i)(?:\(\s*|\broll\s+)\d*d(\d{1,3})\s*\)?\s*:?$", text)
            dice = dice or re.match(r"^\d*d(\d{1,3})\s+[A-Z]", text)
            dice = dice or re.search(r"(?i)^\d+\s+in\s+(\d{1,3})\s+chance\b", text)
            if dice:
                table = (box[0], box[3], int(dice[1]))
                current = None
                continue
            numbered = re.match(r"^(\d+)(?:[.)]|\s*[-–—]\s*\d+|\s|$)", text)
            style = _inline_style(line)
            family = style and (doc, style[0]) in families
            adjacent = _neighbor_heading(page["lines"], i, names)
            strong = (adjacent or line.get("role") == "heading" or family or tuple(box) in bodies
                      or bool(_KEYED.match(line.get("boldPrefix", "").strip())))
            if table:
                left, top, sides = table
                height = max(1, box[3]-box[1])
                if (not -height <= box[1]-top <= 2*height or abs(box[0]-left) > 4*height
                        or (not numbered and _named(text))):
                    table = None
                elif not numbered or 0 < int(numbered[1]) <= sides:
                    table = None if numbered and int(numbered[1]) == sides else (left, box[3], sides)
                    continue
            # A standalone code may have a separate title run on the next
            # line. Preserve its box and suppress the spurious second key.
            if current and detached == i:
                if _named(text) and not _KEYED.match(text) and not _scope(text):
                    current["title"] = text
                    desc = current["description"]
                    desc["box"] = [op(a,b) for op,a,b in zip((min,min,max,max), desc["box"], box)]
                    continue
            parsed = bodies.get(tuple(box)) or adjacent or _paragraph(line, names)
            if line.get("role") == "prose" and not strong and not line.get("bold"):
                if not (_KEYED.match(text) and parsed and parsed[1] != parsed[0] and _named(parsed[1])):
                    parsed = None
            if body_size and line.get("method") != "notes":
                role = _pdf_role(line, previous, parsed, names, body_size)
                if strong and parsed:
                    role = "heading"
                if role == "skip":
                    continue
                previous = line
                if role == "boundary":
                    current = None
                if role != "heading":
                    parsed = None
            scope = _scope(text)
            if scope and len(text.split()) <= 8 and not _KEYED.match(text) and not text.endswith("."):
                scopes[doc].update(scope)
                current = None
                continue
            if parsed:
                key, title, body = parsed
                desc = dict(doc=doc, page=page["page"], box=list(box), text=body)
                current = dict(key=key, title=title, description=desc, scope=dict(scopes[doc]),
                               priority=page.get("priority", 0))
                if adjacent and key == title and not body:
                    detached = i + 1
                yield current
            elif current:
                desc = current["description"]
                desc["text"] = (desc["text"] + "\n" + text).strip()
                desc["box"] = [op(a, b) for op, a, b in zip(
                    (min, min, max, max), desc["box"], box)]


def _markers(pages):
    for page in pages:
        panels = {p["id"]: p for p in page.get("panels", [])}
        captions = defaultdict(list)
        for cap in page.get("captions", []):
            captions[cap["panel"]].append(cap["text"])
        for label in page.get("labels", []):
            panel = panels.get(label["panel"], {})
            context = [panel.get("title") or "", *captions[label["panel"]]]
            explicit = [_scope(hit.group()) for part in context for hit in _SCOPE.finditer(part)]
            mismatch = any(len({s[k] for s in explicit if k in s}) > 1
                           for k in ("floor", "variant"))
            yield dict(doc=page["doc"], page=page["page"], box=label["box"],
                       panel=label["panel"], key=label["text"].strip(),
                       scope={k: v for s in explicit for k, v in s.items()}, confidence=label["confidence"],
                       **({"contextConflict": True} if mismatch else {}),
                       method=label["method"], kind=panel.get("kind", "unknown"))


def match(pages, feedback=None):
    """Resolve exact marker/heading identities, retaining conflicts and unused evidence."""
    markers = list(_markers(pages))
    names = {_norm(m["key"]) for m in markers}
    sections = list(_sections(pages, names))
    index = defaultdict(list)
    for i, section in enumerate(sections):
        for alias in {_norm(section["key"]), _norm(section["title"])}:
            if alias:
                index[alias].append(i)

    def identity(ref):
        return ref["doc"], ref["page"], ref["panel"], _norm(ref["key"])

    exclusions = {identity(f): f["reason"] for f in feedback or []}
    locations, unresolved, conflicts = [], [], []
    proposals = []
    used = set()
    for marker in markers:
        key = _norm(marker["key"])
        if identity(marker) in exclusions:
            unresolved.append(dict(marker, reason="excluded: " + exclusions[identity(marker)]))
            continue
        if marker.get("contextConflict"):
            unresolved.append(dict(marker, reason="contradictory panel context"))
            continue
        ranks = defaultdict(list)
        for i in index[key]:
            section = sections[i]
            scope = section["scope"]
            shared = marker["scope"].keys() & scope.keys()
            if all(marker["scope"][k] == scope[k] for k in shared):
                ranks[len(shared)].append(i)
        if not ranks:
            reason = "incompatible context" if index[key] else "no matching heading"
            unresolved.append(dict(marker, reason=reason, alternatives=[sections[i] for i in index[key]]))
            continue
        # If the same key occurs in several documents, prefer its own
        # document at equal specificity. Preserve explicit revision priority.
        rank = max(ranks)
        candidates = ranks[rank]
        priority = max(sections[i]["priority"] for i in candidates)
        # Editorial priority resolves revisions of the same subject only.
        # It cannot supply a missing floor or variant for an unscoped marker.
        contexts = {tuple(sorted(sections[i]["scope"].items())) for i in candidates}
        best = (candidates if len(contexts) > 1 else
                [i for i in candidates if sections[i]["priority"] == priority])

        local = [i for i in best if sections[i]["description"]["doc"] == marker["doc"]]
        if local and len(contexts) == 1:
            best = local

        def reading(i):
            s = sections[i]
            return (tuple(sorted(s["scope"].items())), _norm(s["key"]),
                    _norm(s["title"]), " ".join(s["description"]["text"].split()))
        local_choice = (local and len(best) < len(candidates)
                        and all(sections[i]["priority"] == priority for i in candidates))
        choice = "same document" if local_choice else "explicit priority"
        ambiguous = len({reading(i) for i in best}) > 1
        if len({reading(i) for i in candidates}) > 1:
            conflicts.append(dict(marker, alternatives=[sections[i] for i in candidates],
                                  reason="tied readings" if ambiguous else choice))
        if ambiguous:
            unresolved.append(dict(marker, reason="ambiguous heading"))
            continue
        chosen = sections[best[0]]
        if not chosen["description"]["text"]:
            unresolved.append(dict(marker, reason="heading without prose"))
            continue
        reasons = ["exact key" if key == _norm(chosen["key"]) else "exact title",
                   marker["kind"] + " label via " + marker["method"]]
        if rank:
            reasons.append("matching " + ", ".join(sorted(marker["scope"].keys() & chosen["scope"].keys())))
        if len(best) < len(candidates):
            reasons.append(choice)
        location = dict(marker, title=chosen["title"], description=chosen["description"],
                        confidence=round(marker["confidence"] * (0.98 if rank else 0.9), 4),
                        reasons=reasons)
        proposals.append((marker, location, best))

    # Multiple spatial anchors on the same panel require review. Group
    # by source, including aliases that addressed the same paragraph.
    groups = defaultdict(list)
    for n, (marker, location, best) in enumerate(proposals):
        desc = location["description"]
        groups[marker["doc"], marker["page"], marker["panel"],
               desc["doc"], desc["page"], tuple(desc["box"]), best[0]].append(n)
    rejected = set()
    for group in groups.values():
        if len(group) == 1:
            continue
        items = [proposals[n][0] for n in group]
        if len({tuple(item["box"]) for item in items}) == 1:
            winner = max(group, key=lambda n: proposals[n][0]["confidence"])
            rejected.update(n for n in group if n != winner)
            proposals[winner][1]["reasons"].append("coincident readings merged")
        else:
            rejected.update(group)
            conflicts.append(dict(items[0], alternatives=items, reason="multiple marker positions"))
            unresolved.extend(dict(item, reason="multiple marker positions") for item in items)
    # Two different maps cannot claim the same unqualified paragraph
    # merely because both contain the same number.
    by_source = defaultdict(list)
    for n, (marker, location, best) in enumerate(proposals):
        if n not in rejected and marker["kind"] != "illustration":
            d = location["description"]
            by_source[d["doc"], d["page"], tuple(d["box"]), best[0]].append(n)
    for group in by_source.values():
        if len(group) < 2:
            continue
        items = [proposals[n][0] for n in group]
        rejected.update(group)
        conflicts.append(dict(items[0], alternatives=items, reason="multiple map panels"))
        unresolved.extend(dict(item, reason="multiple map panels") for item in items)
    for n, (_, location, best) in enumerate(proposals):
        if n not in rejected:
            used.update(best)
            locations.append(location)
    for i, section in enumerate(sections):
        if i not in used:
            unresolved.append(dict(section, **section["description"], reason="unmatched heading"))
    return dict(locations=locations, unresolved=unresolved, conflicts=conflicts)
