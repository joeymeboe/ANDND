"""Read-only adapters for public ANDND plans. No claim authorizations here.

An ID belongs to its source namespace. Order, titles and calendar revisions
can change without changing identity. In particular a roadmap number never
implies the same-numbered production schedule.
"""
from collections import defaultdict
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import posixpath
import re

from .files import _DIR, _directory, _entry, _path, _read

PLANS = "design/production"
HOUSE = {"C": "creator", "H": "house", "M": "minimap", "P": "progression"}
ROADMAP = {"local-agents": 39, "local-agents-v2": 39,
           "spells": 1, "mystic": 4, "animation-engine": 35, "death-house/creator": 5,
           "death-house/house": 6, "death-house/progression": 7, "death-house/minimap": 8}
CHATS = {"1": "lead", "2": "world", "3": "dm", "4": "engine"}
NOTES = {"world": "map-handoff", "game": "integration-handoff",
         "lead": "integration-handoff", "dm": "dm-handoff"}
SPELL_NOTES = {"lead": "spells-integration", "world": "spells-world",
               "dm": "spells-dm", "engine": "spells-handoff"}
STATES = {"planned", "ready", "in_progress", "blocked", "awaiting_verification", "complete"}
NODE = r"(?:root|[1-9]\d*(?:\.[1-9]\d*)*)"
LINK = re.compile(r"\[([^\]]*)\]\(([^)]+)\)")
BARE = re.compile(r"(?<![\w./-])[\w/-]+\.(?:json|js|cjs|md|log|txt|png|html)\b")


def _hash(*values):
    return hashlib.sha256(json.dumps(values, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def _unique(values):
    return list(dict.fromkeys(values))


def _columns(line):
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def _header(cells):
    # The room-builder tree puts Window before ID.
    return {"ID", "Parent", "Depth"} <= set(cells)


def _classes44(data):
    """Normalize the 5×2 class handoff's compact SMART and assembly rows."""
    if "ID and output" in data:
        node, title = data["ID and output"].split(" ", 1)
        owner, _, after = data["Achievable · owner and prerequisites"].partition(" after ")
        if not re.fullmatch(r"[1-5]\.[1-5]", node) or not re.match(r"Chat [23] · ", owner):
            raise ValueError
        data.update(ID=node, Parent=node[0], Depth="2", Chat=owner[5], Outcome=title,
                    Needs=after or "—", Status=data["Execution"])
    else:
        node = data["ID"]
        if not re.fullmatch("root|[1-5]", node):
            raise ValueError
        children = [str(i) if node == "root" else f"{node}.{i}" for i in range(1, 6)]
        data.update(Parent="—" if node == "root" else "root", Depth="0" if node == "root" else "1",
                    Chat="2", Outcome=data["Output and acceptance"], Needs=" ".join(children))


def _unit(key, title, source, status, version, **options):
    return dict({"key": key, "title": LINK.sub(r"\1", title), "source": source,
                 "version": version, "status": status, "order": 0, "priority": 99,
                 "parent": None, "needs": [], "refs": [], "reviewer": "lead"}, **options)


class _Catalog:
    def __init__(self, rootfd):
        self.fd = rootfd
        self.units = {}
        self.issues = []
        self.owners = {}
        self.needs = defaultdict(list)
        self.handoffs = {}
        self.ledger_keys = set()

    def files(self, folder):
        with _directory(self.fd, folder, optional=True) as fd:
            return sorted(os.listdir(fd)) if fd is not None else []

    def read(self, file):
        with _directory(self.fd, Path(_path(file)).parent, optional=True) as fd:
            data = _read(fd, Path(file).name) if fd is not None else None
            return None if data is None else data[1].decode("utf-8-sig")

    def references(self, row, text):
        """Resolve actual citations locally. Never open their targets."""
        folder = posixpath.dirname(row["source"])
        citations = [(folder, link) for _, link in LINK.findall(text)]
        # Some older evidence cells use filenames relative to a known receipt
        # directory, or project-root source paths, instead of Markdown links.
        if not citations and row["source"] != "ROADMAP.md":
            slug = posixpath.basename(row["source"]).removesuffix("-brain-tree.md")
            for name in BARE.findall(text):
                if name.startswith(("evidence/", "tests/", "game/", "campaign/")):
                    citations.append(("", name))
                elif "/" not in name and slug in ("bell-lane", "autoplay", "autoplay-next"):
                    base = {".js": "game", ".cjs": "tests"}.get(Path(name).suffix, "evidence/" + slug)
                    citations.append((base, name))
        for base, link in citations:
            target = link.split("#")[0].strip()
            if not target or target.startswith(("https://", "http://", "mailto:")):
                continue
            file = posixpath.normpath(posixpath.join(base, target))
            try:
                if (":" in target or any(p.startswith(".") and p not in (".", "..")
                                         or p.lower() in {"draft", "private"} for p in target.split("/"))):
                    raise ValueError
                path = Path(_path(file))
                with _directory(self.fd, path.parent, optional=True) as fd:
                    found = fd is not None and _entry(fd, path.name) is not None
            except (ValueError, OSError):
                self.hold(row, "restricted or unsafe reference requires review")
                continue
            row["refs"].append(file)
            if not found:
                self.hold(row, f"missing reference {file}")

    def hold(self, row, issue):
        self.issues.append(f"{row['key']}: {issue}")
        row.setdefault("blocked", issue)

    def add(self, row):
        key = row["key"]
        if key in self.units:
            raise ValueError(f"Duplicate work identity {key}")
        self.units[key] = row

    def roadmap(self):
        source = "ROADMAP.md"
        lines = (self.read(source) or "").splitlines()
        section = None
        priority = 99
        order = 0
        parent = None
        entry = re.compile(r"- \[([ xX])\] \*\*([1-9]\d*) · (.+?)\*\*")
        for i, line in enumerate(lines):
            if line.startswith("## "):
                section = line[3:].strip().lower()
                priority = 99
            if section not in ("backlog", "awaiting verification", "completed backlog items"):
                continue
            if line and not line[0].isspace():
                parent = None
            if m := re.match(r"### Priority (\d+)\b", line):
                priority = int(m[1])
            # Only numbered subitems get an identity. Plain acceptance checks
            # remain part of the surrounding requirement.
            nested = line.startswith("  - [")
            if not nested and not line.startswith("- ["):
                continue
            indent = 2 if nested else 0
            m = entry.match(line[indent:])
            if nested and not m:
                continue
            if not m or (nested and not parent):
                self.issues.append(f"{source}:{i+1}: unsupported backlog row")
                continue
            marker, number, title = m.groups()
            end = i + 1
            continuation = ("   ", "  \t") if nested else (" ", "\t")
            while end < len(lines) and (not lines[end] or lines[end].startswith(continuation)):
                if lines[end].startswith("  ") and entry.match(lines[end][2:]):
                    break
                end += 1
            scope = "\n".join(s[indent:] for s in lines[i:end]).rstrip()
            order += 1
            status = "complete" if marker != " " else "planned"
            if section == "awaiting verification" and status != "complete":
                status = "awaiting_verification"
            row = _unit("roadmap/" + number, title.rstrip("."), source, status,
                        _hash(scope), priority=priority, order=order,
                        parent=parent if nested else None)
            if not nested:
                parent = row["key"]
            row["requirement"] = _hash(re.sub(r"^- \[.\]", "- []", scope))
            if status != "complete":
                row["note"] = "Confirm scope, acceptance and edit paths before implementation."
                if number == "30":
                    row["blocked"] = "Requires a deliberate live player request."
                if number == "11":
                    row["blocked"] = "Regional work awaits scope review."
            self.references(row, scope)
            self.add(row)

    def index(self):
        """Acceptance gates apply to the numbered root only."""
        ledger = self.read(PLANS + "/dm-work-ledger.md")
        if ledger:
            pattern = r"^\| \[(\d\d) W\d+\]\(\1\.md\) \| (" + NODE + r") · "
            for number, task in re.findall(pattern, ledger, re.M):
                self.ledger_keys.add(f"production/{number}/{task}")
            self.handoffs[PLANS + "/dm-work-ledger.md"] = _hash(ledger)
        source = PLANS + "/README.md"
        for i, line in enumerate((self.read(source) or "").splitlines()):
            if not re.match(r"\| \[\d\d ", line):
                continue
            cells = _columns(line)
            m = re.fullmatch(r"\[(\d\d) .+\]\(\1\.md\)", cells[0])
            if (not m or len(cells) != 4 or cells[1] not in ("Game chat", "DM chat", "World chat")
                    or not re.fullmatch(r"—|\d\d(?: \d\d)*", cells[2])):
                raise ValueError(f"{source}:{i+1}: invalid acceptance gate")
            plan = "production/" + m[1]
            if plan in self.owners:
                raise ValueError(f"Duplicate acceptance gate {plan}")
            self.owners[plan] = cells[1].split()[0].lower()
            self.needs[plan + "/root"] = ["production/" + n + "/root" for n in re.findall(r"\d\d", cells[2])]

        def house_key(name):
            return "death-house/" + HOUSE[name[0]] + "/" + name[2:]

        for line in (self.read(PLANS + "/death-house/README.md") or "").splitlines():
            cells = _columns(line)
            if not line.startswith("|") or len(cells) != 3:
                continue
            a, b, _ = cells
            if re.fullmatch(r"[CHMP]\." + NODE, a):
                if not re.fullmatch(r"[CHMP]\." + NODE, b):
                    raise ValueError("Invalid Death House prerequisite")
                self.needs[house_key(b)].append(house_key(a))
            if a in CHATS and re.match(r"[CHMP]\.", b):
                for task in b.split():
                    if not re.fullmatch(r"[CHMP]\." + NODE, task):
                        raise ValueError("Invalid Death House owner assignment")
                    self.owners[house_key(task)] = CHATS[a]

    def handoff(self, row, name):
        if not name:
            return
        file = PLANS + "/" + name + ".md"
        if file not in self.handoffs:
            text = self.read(file)
            self.handoffs[file] = None if text is None else _hash(text)
        if self.handoffs[file] is not None:
            row["refs"].append(file)

    def tables(self, source, plan, text):
        """Support the standard tree and the integration/leaf tables in character-engines."""
        lines = text.splitlines()
        records = defaultdict(list)
        receipts = {}
        section = None
        for line in lines:
            if line.startswith("#"):
                match = re.match(r"^#{1,6} (" + NODE + r") · ", line)
                section = match[1] if match else None
            if section:
                records[section].append(line)
            if not line.startswith("|"):
                continue
            cells = _columns(line)
            if plan == "spells" and len(cells) == 3 and cells[0] in CHATS:
                if all(re.fullmatch(NODE, node) for node in cells[2].split()):
                    for node in cells[2].split():
                        self.owners["spells/" + node] = CHATS[cells[0]]
            if plan == "character-engines" and len(cells) == 2:
                if m := re.match(r"^([1-3]) and descendants$", cells[0]):
                    receipts[m[1]] = cells[1]

        header = None
        count = 0
        for i, line in enumerate(lines):
            if not line.startswith("|"):
                header = None
                continue
            cells = _columns(line)
            if _header(cells) or (plan == "classes44" and cells[:2] in (
                    ["ID and output", "Specific"], ["ID", "Output and acceptance"])):
                header = cells
                continue
            if not header or all(re.fullmatch(r":?-+:?", cell) for cell in cells):
                continue
            try:
                data = dict(zip(header, cells, strict=True))
                if plan == "classes44" and "Depth" not in data:
                    _classes44(data)
                if "Chat" in data and data["Chat"] not in CHATS:
                    raise ValueError
                node = data["ID"]
                parent = data["Parent"]
                state = data.get("Status") or data.get("State")
                title = (data.get("Outcome") or data.get("Output") or data.get("Specific")
                         or data.get("Deliverable and integration method"))
                deps = (data.get("Needs") or data.get("Blockers") or data.get("Blocking IDs")
                        or data.get("Children and blockers") or "")
                expected = "—" if node == "root" else node.rpartition(".")[0] or "root"
                depth = 0 if node == "root" else node.count(".") + 1
                if (not re.fullmatch(NODE, node) or expected != parent or state not in STATES
                        or data["Depth"] != str(depth) or not title or not deps):
                    raise ValueError
                needs = [] if deps == "—" else re.split(r"[, ]+", deps)
                if not all(re.fullmatch(NODE, n) for n in needs):
                    raise ValueError
            except (ValueError, KeyError):
                self.issues.append(f"{source}:{i+1}: unsupported schedule row")
                continue

            count += 1
            key = f"{plan}/{node}"
            reviewer = self.owners.get(key, self.owners.get(plan, CHATS.get(data.get("Chat"), "lead")))
            if plan == "classes44-dm":
                reviewer = "dm"
            if plan == "character-engines":
                if m := re.match(r"Chat ([1-4])\b", data.get("Owner") or data.get("Achievable", "")):
                    reviewer = CHATS[m[1]]
            body = "\n".join(records[node]).strip()
            if plan == "animation-engine":
                if m := re.search(r"\*\*(?:Achievable|Integration)\*\* — (Rules|Player|Effects|Host) lead", body):
                    reviewer = {"Rules": "dm", "Player": "world", "Effects": "engine", "Host": "lead"}[m[1]]
            evidence = next((v for k, v in data.items() if k.startswith(("Evidence", "Planned handoff"))), "")
            if plan == "character-engines":
                evidence = receipts.get(node[0], "")
            if plan == "classes44":
                evidence = text.partition("\n## Execution\n")[2]
            row = _unit(key, title, source, state, _hash(data, body, evidence),
                        requirement=_hash(title, body),
                        parent=None if parent == "—" else f"{plan}/{parent}",
                        needs=[f"{plan}/{n}" for n in needs] + self.needs.get(key, []),
                        reviewer=reviewer, order=count)
            if plan in ROADMAP and (link := f"roadmap/{ROADMAP[plan]}") in self.units:
                row["links"] = [link]
            if plan.startswith(("production/", "death-house/")):
                self.handoff(row, NOTES.get(reviewer))
            if key in self.ledger_keys:
                self.handoff(row, "dm-work-ledger")
            if plan == "spells":
                self.handoff(row, SPELL_NOTES.get(reviewer))
            self.references(row, evidence)
            if evidence == "—" and state == "complete":
                self.hold(row, "completed schedule row lacks evidence")
            if state == "blocked":
                row.setdefault("blocked", f"Review the recorded blocker in {source}, row {node}.")
            if evidence and evidence != "—":
                row["note"] = f"See {source} row {node} for evidence and limits."
            self.add(row)
        if not count:
            self.issues.append(f"{source}: missing or unsupported schedule")

    def plans(self):
        for folder in ("design", PLANS, PLANS + "/death-house"):
            for name in self.files(folder):
                if not re.fullmatch(r"[a-z0-9-]+\.md", name) or "draft" in name:
                    continue
                if folder == "design" and not name.endswith("-brain-tree.md"):
                    continue
                if name in {p + ".md" for p in (*NOTES.values(), *SPELL_NOTES.values())}:
                    continue
                path = folder + "/" + name
                text = self.read(path)
                stem = name[:-3]
                if folder == "design":
                    plan = "earlier/" + stem.removesuffix("-brain-tree")
                elif folder.endswith("/death-house") and stem in HOUSE.values():
                    plan = "death-house/" + stem
                elif re.fullmatch("[0-9]{2}", stem):
                    plan = "production/" + stem
                elif stem == "classes44" or any(_header(_columns(line)) for line in text.splitlines()
                                                 if line.startswith("|")):
                    plan = stem
                else:
                    continue
                self.tables(path, plan, text)
        for key in self.needs:
            if key not in self.units:
                self.issues.append(f"{key}: indexed gate or consumer missing")

    def transfers(self):
        """Attach immutable offer references. A historical offer is never a claim."""
        for name in ("spells-redistribution-r4.csv", "spells-rolling.csv"):
            source = PLANS + "/" + name
            text = self.read(source)
            if text is None:
                continue
            rows = csv.reader(io.StringIO(text), strict=True)
            columns = ["packet", "current_writer_and_level_review", "proposed_effect_writer",
                       "level", "r5_batch", "spell_id"]
            if next(rows, []) != columns:
                raise ValueError(f"Unsupported transfer header {source}")
            for n, fields in enumerate(rows, 2):
                if (len(fields) != 6 or fields[1] not in CHATS or fields[2] not in CHATS or
                        not re.fullmatch("[0-7]", fields[3]) or
                        not all(re.fullmatch("[a-zA-Z0-9-]+", fields[i]) for i in (0, 5))):
                    self.issues.append(f"{source}:{n}: unsupported transfer row")
                    continue
                packet, owner, proposed, level, batch, spell = fields
                node = f"6.{int(level) + 1}"
                row = self.units.get("spells/" + node)
                if not row or not re.fullmatch(re.escape(node) + r"/individual/\d+", batch):
                    self.issues.append(f"{source}:{n}: unmatched level or batch")
                    continue
                row["refs"].append(source)
                for chat in (owner, proposed):
                    self.handoff(row, SPELL_NOTES[CHATS[chat]])
                row.setdefault("legacy_transfers", []).append({
                    "source": source, "packet": packet, "spell": spell, "batch": batch,
                    "review": CHATS[owner], "proposed": CHATS[proposed]})

    def finish(self, mapping):
        if (not isinstance(mapping, dict) or set(mapping) - {"aliases", "successors", "links"}
                or not all(isinstance(v, dict) for v in mapping.values())):
            raise ValueError("Expected aliases, successors and links dictionaries")
        aliases = mapping.get("aliases", {})
        successors = mapping.get("successors", {})
        links = mapping.get("links", {})

        def live(key):
            return isinstance(key, str) and key in self.units

        def targets(values):
            return (isinstance(values, list) and values and all(map(live, values))
                    and len(set(values)) == len(values))

        for key in set(aliases) | set(successors):
            if (not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_./-]{0,180}", key)
                    or any(p in ("", ".", "..") for p in key.split("/"))
                    or live(key) or key in aliases and key in successors):
                raise ValueError("Invalid or ambiguous retired work identity")
        if not all(map(live, aliases.values())) or not all(map(targets, successors.values())):
            raise ValueError("Redirects must point directly to live work identities")
        for key, values in links.items():
            if not live(key) or not targets(values) or key in values:
                raise ValueError("Invalid related scope")
            self.units[key].setdefault("links", []).extend(values)

        for row in self.units.values():
            if row.get("links"):
                row["links"] = _unique(row["links"])
                related = [self.units[x] for x in row["links"] if x.startswith("roadmap/")]
                if related and not row["key"].startswith("roadmap/"):
                    row["priority"], row["order"] = min((x["priority"], x["order"]) for x in related)
            row["refs"] = _unique(row["refs"])
            row["needs"] = _unique(new for old in row["needs"] for new in
                                    successors.get(old, [aliases.get(old, old)]))
            for key in [row["parent"], *row["needs"]]:
                if key and key not in self.units:
                    self.hold(row, f"missing prerequisite or parent {key}")
            # Priority and position can move an item in the queue, never erase its work.
            row["version"] = _hash({k: v for k, v in row.items() if k not in ("priority", "order")})
        return {"units": list(self.units.values()), "issues": _unique(self.issues),
                "aliases": aliases, "successors": successors,
                "handoffs": {k: v for k, v in self.handoffs.items() if v}}


def _no_duplicates(items):
    values = dict(items)
    if len(values) != len(items):
        raise ValueError("Ambiguous mappings in handoff-map.json")
    return values


def scan(root: Path, migrations=None) -> dict:
    """Read only. Optional mapping overrides design/production/handoff-map.json.

    aliases maps absent alternative IDs directly to live keys. successors
    maps retired IDs to nonempty lists of live keys (one-to-many splits and
    many-to-one merges). links adds hold scopes, never completion gates.
    No history, authorization, reservations or verification are synthesized.
    """
    fd = os.open(root, _DIR)
    try:
        catalog = _Catalog(fd)
        catalog.roadmap()
        catalog.index()
        catalog.plans()
        catalog.transfers()
        if migrations is None:
            raw = catalog.read(PLANS + "/handoff-map.json")
            migrations = {} if raw is None else json.loads(raw, object_pairs_hook=_no_duplicates)
        return catalog.finish(migrations)
    except (OSError, csv.Error):
        raise ValueError("Unable to read public handoff sources safely") from None
    finally:
        os.close(fd)

