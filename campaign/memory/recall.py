"""Rebuild actor-specific recall from a verified, ordered campaign log.

The trusted GM tool chooses the viewer. Put only information safe for every
recipient in text. Authentication is the caller's responsibility.
"""

from collections import defaultdict
from itertools import chain, islice, zip_longest
import re


KINDS = frozenset({
    "quote", "observation", "belief", "relationship", "promise", "callback",
    "world", "item", "clock", "correction", "emotion", "secret", "decision",
    "note", "rumor",
})
_FIELDS = {"id", "kind", "text", "audience", "tags", "speaker", "supersedes", "status", "due"}
_ID = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._:-]*")
_TERMINAL = {
    "abandoned", "broken", "canceled", "cancelled", "closed", "complete",
    "completed", "done", "expired", "failed", "fired", "fulfilled", "kept",
    "paid", "resolved", "settled", "triggered",
}


def _identifier(value, *, actor=False):
    if type(value) is not str or not _ID.fullmatch(value):
        raise ValueError("invalid memory or actor ID")
    if actor and value.casefold() == "gm":
        raise ValueError("gm is implicit and cannot be an actor ID")


def _nonblank(value):
    return type(value) is str and bool(value.strip())


def _validate(row):
    if not isinstance(row, dict) or row.keys() - _FIELDS:
        raise ValueError("invalid memory fields")
    _identifier(row.get("id"))
    kind = row.get("kind")
    if type(kind) is not str or kind not in KINDS:
        raise ValueError("unknown memory kind")
    if not _nonblank(row.get("text")):
        raise ValueError("memory text must be nonblank")
    audience = row.get("audience")
    if not isinstance(audience, list):
        raise ValueError("memory audience must be a list")
    for recipient in audience:
        _identifier(recipient, actor=True)
    if len(set(audience)) != len(audience):
        raise ValueError("duplicate memory recipient")
    tags = row.get("tags", [])
    if not isinstance(tags, list) or not all(map(_nonblank, tags)):
        raise ValueError("memory tags must be a list of nonblank strings")
    if kind == "quote":
        _identifier(row.get("speaker"), actor=True)
    elif "speaker" in row:
        raise ValueError("only quotes have a speaker")
    if "supersedes" in row:
        _identifier(row["supersedes"])
    if "status" in row and not _nonblank(row["status"]):
        raise ValueError("memory status must be nonblank")
    if "due" in row and type(row["due"]) is not int:
        raise ValueError("memory due tick must be an integer")


def _pending(row):
    return (row["kind"] in ("promise", "clock")
            and row.get("status", "").strip().casefold() not in _TERMINAL)


def _deadline(row):
    return row.get("due", float("inf"))


def _focus_count(row, viewer, terms, body):
    hits = {term for term in terms if term in body}
    # Avoid revealing hidden tags or speaker IDs through actor result order.
    if viewer == "gm" and terms:
        labels = {tag.casefold() for tag in row["tags"]}
        if "speaker" in row:
            labels.add(row["speaker"].casefold())
        hits.update(terms & labels)
    return len(hits)


def _ranked(pairs):
    # Stable sorting leaves ties in newest-first order.
    pairs.sort(key=lambda pair: pair[0])
    return (row for _, row in pairs)


class Recall:
    """Keep the original rows and a separate set of current recipients."""

    def __init__(self, events):
        self._witnessed = defaultdict(list)
        self._current = {}
        self._ordinal = {}
        self._tick = 0
        previous = None
        for event in events:
            if (not isinstance(event, dict)
                    or type(event.get("seq")) is not int
                    or type(event.get("tick")) is not int
                    or not isinstance(event.get("memories"), list)):
                raise ValueError("invalid event for recall")
            seq = event["seq"]
            if previous is not None and seq <= previous:
                raise ValueError("events must be in sequence order")
            previous = seq
            self._tick = event["tick"]
            for row in event["memories"]:
                self._add(row, seq)

    def _add(self, row, seq):
        _validate(row)
        key = row["id"]
        if key in self._current:
            raise ValueError(f"duplicate memory ID {key}")
        self._ordinal[key] = len(self._ordinal)
        audience = row["audience"]
        if "supersedes" in row:
            old = self._current.get(row["supersedes"])
            # A correction reaches only its own audience. A later correction
            # may still branch from the same claim for other witnesses.
            if not old or not old.issuperset(audience) or (not audience and "gm" not in old):
                raise ValueError(f"no active prior memory for recipients of {key}")
            old.difference_update(audience)
            old.discard("gm")
        snapshot = dict(row, seq=seq, tick=self._tick, audience=list(audience),
                        tags=list(row.get("tags", [])))
        self._current[key] = {"gm", *audience}
        for viewer in self._current[key]:
            self._witnessed[viewer].append(snapshot)

    def _visible(self, viewer, history):
        if type(viewer) is not str or viewer != "gm":
            _identifier(viewer, actor=True)
        for row in reversed(self._witnessed.get(viewer, ())):
            remaining = self._current[row["id"]]
            if history or (remaining if viewer == "gm" else viewer in remaining):
                yield row

    def _project(self, row, viewer, history):
        if viewer != "gm":
            return {"kind": row["kind"], "text": row["text"]}
        remaining = self._current[row["id"]]
        audience = [who for who in row["audience"] if history or who in remaining]
        return dict(row, audience=audience, tags=list(row["tags"]))

    def recent(self, viewer, limit=16, exclude=()):
        """Latest active memories in chronological order, independent of ranking."""
        matching = (row for row in self._visible(viewer, False) if row['kind'] not in exclude)
        rows = list(islice(matching, limit))
        return [self._project(r, viewer, False) for r in reversed(rows)]

    def open(self, viewer="gm"):
        """List every active promise and clock still pending, earliest due first."""
        pending = filter(_pending, self._visible(viewer, False))
        return [self._project(row, viewer, False) for row in sorted(pending, key=_deadline)]

    def query(self, viewer="gm", *, text="", focus=(), limit=12, history=False):
        """Filter by literal text, then rank by urgency, scene relevance and recency.

        Interleave deadlines, callbacks, other matches and pending commitments
        so one busy topic cannot take every slot. Use recent rows as fallback.
        """
        if type(text) is not str or type(history) is not bool:
            raise ValueError("invalid recall text or history")
        if limit is not None and (type(limit) is not int or limit < 0):
            raise ValueError("limit must be a nonnegative integer or None")
        if isinstance(focus, str):
            focus = (focus,)
        try:
            terms = tuple(focus)
        except TypeError as exc:
            raise ValueError("invalid recall focus") from exc
        if not all(map(_nonblank, terms)):
            raise ValueError("focus terms must be nonblank strings")
        terms = {term.strip().casefold() for term in terms}
        needle = text.casefold()
        urgent, callbacks, matches, pending, recent = [], [], [], [], []
        for row in self._visible(viewer, history):
            body = row["text"].casefold()
            if needle not in body:
                continue
            hits = _focus_count(row, viewer, terms, body)
            if _pending(row):
                due = _deadline(row)
                if due <= self._tick:
                    urgent.append(((due, -hits), row))
                else:
                    pending.append(((-hits, due), row))
            elif hits:
                target = callbacks if row["kind"] == "callback" else matches
                target.append((-hits, row))
            else:
                recent.append(row)

        groups = [_ranked(urgent), _ranked(callbacks), _ranked(matches), _ranked(pending)]
        if not callbacks and not matches:
            # Without a scene match, interleave recent context with obligations.
            groups.append(recent)
            recent = []
        ranked = (row for group in zip_longest(*groups) for row in group if row is not None)
        rows = list(islice(chain(ranked, recent), limit))
        # Rank the selection first, then keep each turn's spoken lines in order.
        # Do not move private rows into the result when sorting a witness view.
        speech = defaultdict(list)
        for i, row in enumerate(rows):
            if row["kind"] == "quote":
                speech[row["seq"]].append(i)
        for slots in speech.values():
            ordered = sorted((rows[i] for i in slots), key=lambda r: self._ordinal[r["id"]])
            for i, row in zip(slots, ordered):
                rows[i] = row
        return [self._project(row, viewer, history) for row in rows]
