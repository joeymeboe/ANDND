"""Reviewer-owned V2 pilot fixtures. Only brief, function and source go to a worker.

The spell IDs are public engine-v3 review families. All traces and receipts are
synthetic. J07 and J08 seed independent faults in disposable helpers.
"""


def _draft(name, brief, cases, source=None):
    return dict(task="v2-" + name.replace("_", "-"), model="30b", function=name,
                brief=brief, source=source or f"def {name}(data):\n    pass\n", cases=cases)


def _subject(spell, subject, evidence, status="failed", **extra):
    return dict(spell=spell, subject=subject, evidence=evidence, status=status, **extra)


def _trace(*events):
    return [event.split("/") for event in events]


def _cost(cast, phase, cost, **extra):
    return dict(cast=cast, phase=phase, cost=cost, **extra)


def _focus(old, new, slots, *events):
    return dict(old=old, new=new, slots=slots, events=list(events))


def _checks(revision, *rows):
    return dict(revision=revision, rows=_trace(*rows))


def build():
    """Fresh V1 specifications. Cases are for the controller's first check."""
    return {
        "J03": _draft(
            "subject_packet",
            "Reduce a direct subject-review failure for a reviewer. data has spell (a string) "
            "and rows (an ordered list of dicts). Find the first row with matching spell, status "
            "'failed' and both subject and evidence nonempty strings. Skip incomplete or invalid "
            "rows. Return a dict with ONLY spell, subject and evidence from that row, or None "
            "if absent. Never copy grants or any other fields.",
            [
                [dict(spell="ceremony", rows=[
                    _subject("alter-self", "u1", "s1"),
                    _subject("ceremony", "u2", "s2", "passed"),
                    _subject("ceremony", "u3", "s3", grant=True)]),
                 dict(spell="ceremony", subject="u3", evidence="s3")],
                [dict(spell="alter-self", rows=[{}, _subject("alter-self", "a", "")]), None],
            ]),
        "J04": _draft(
            "cancel_repro",
            "Reduce a synthetic private-choice trace to replay commands. data is an ordered "
            "list of [ticket,event] string pairs. Ignore 'preview' events. Within each ticket "
            "look for four consecutive events 'open','cancel','apply','debit' in that order. "
            "The debit after cancellation is the recorded bug. For the FIRST such debit in "
            "global order return only the three preceding command pairs for that ticket, "
            "excluding the debit. Return None without a complete failure.",
            [
                [_trace("a/open", "a/cancel", "b/open", "a/apply", "a/debit"),
                 _trace("a/open", "a/cancel", "a/apply")],
                [_trace("c/open", "c/cancel", "c/apply"), None],
            ]),
        "J05": _draft(
            "preview_delta",
            "Find a public cost discrepancy in a synthetic spell trace. data is an ordered "
            "list of dicts with cast (string), phase ('preview' or 'outcome'), cost (int) "
            "and possible other fields. Each preview supersedes the previous preview for "
            "that cast. Each outcome consumes that cast's pending preview even on a match. "
            "Ignore outcomes without a preview. At the first unequal pair return ONLY "
            "{'cast':cast,'preview':preview_cost,'outcome':outcome_cost}. Otherwise return "
            "None. Never emit hidden defense data.",
            [
                [[_cost("p", "preview", 1), _cost("p", "outcome", 2, defense=9)],
                 dict(cast="p", preview=1, outcome=2)],
                [[_cost("q", "outcome", 0), _cost("q", "preview", 2), _cost("q", "outcome", 2)], None],
            ]),
        "J06": _draft(
            "focus_fixture",
            "Build expected state for a synthetic concentration replacement test. data has "
            "old (nonempty focus string or None), new (different string), slots (positive int) "
            "and events (list of strings). Stop at the first 'cancel' or 'cast'. Return None "
            "if neither occurs. Cancel always preserves old and slots with missing=False. "
            "With an existing focus a cast needs 'confirm' after the latest 'prompt' before "
            "that cast. Without this confirmation preserve old and slots and set missing=True. "
            "A valid cast (including no old focus) sets focus to new, spends one slot and "
            "sets missing=False. Return only a dict with keys focus, slots, missing.",
            [
                [_focus("a", "b", 2, "prompt", "cast"), dict(focus="a", slots=2, missing=True)],
                [_focus("c", "d", 1, "prompt", "cancel"), dict(focus="c", slots=1, missing=False)],
                [_focus("e", "f", 1, "prompt", "confirm", "cast"), dict(focus="f", slots=0, missing=False)],
            ]),
        "J07": _draft(
            "evidence_pair",
            "Fix this disposable reader/replay evidence selector. data has revision (string) "
            "and rows in arrival order. Each row is [run,revision,kind,ref] of strings, "
            "kind 'reader' or 'replay'. Only use rows matching the requested revision. "
            "Return [reader_ref,replay_ref] for the first run to collect both kinds, using "
            "the latest ref of each kind in that run at completion. Never mix runs. "
            "If none completes return None.",
            [
                [_checks("r2", "a/r2/reader/i", "b/r2/replay/j"), None],
                [_checks("r3", "c/r3/replay/k", "c/r3/reader/m"), ["m", "k"]],
            ],
            """def evidence_pair(data):
    refs = {}
    for run, revision, kind, ref in data['rows']:
        if revision != data['revision']:
            continue
        refs[kind] = ref
        if 'reader' in refs and 'replay' in refs:
            return [refs['reader'], refs['replay']]
    return None
"""),
        "J08": _draft(
            "replay_diff",
            "Repair the disposable replay report. data is a dict with expected and actual "
            "lists of event ID strings, possibly repeated. For each expected ID in order, "
            "match the earliest still unmatched equal actual ID anywhere in that list. "
            "Return a dict with missing (unmatched expected IDs in original order) and "
            "extra (unmatched actual IDs in original order). Each occurrence can match "
            "only once. Preserve input lists.",
            [
                [dict(expected=["debit"], actual=["debit", "debit"]), dict(missing=[], extra=["debit"])],
                [dict(expected=["start", "end"], actual=["end", "pause"]),
                 dict(missing=["start"], extra=["pause"])],
            ],
            """def replay_diff(data):
    want = data['expected']
    got = data['actual']
    return {'missing': [x for x in want if x not in got],
            'extra': [x for x in got if x not in want]}
"""),
    }


def holdouts():
    """Separate reviewer-only input/output pairs, never available for repair."""
    return {
        "J03": [
            [dict(spell="animal-messenger", rows=[
                _subject("animal-messenger", None, "i"), _subject("animal-messenger", "fox", 7),
                _subject("animal-messenger", "owl", "k", approved=False),
                _subject("animal-messenger", "bee", "w")]),
             dict(spell="animal-messenger", subject="owl", evidence="k")],
            [dict(spell="calm-emotions", rows=[_subject("ceremony", "g", "r"), {"status": "failed"}]), None],
            [dict(spell="distort-value", rows=[_subject("distort-value", "", "v"),
                                               _subject("distort-value", "0", "e")]),
             dict(spell="distort-value", subject="0", evidence="e")],
        ],
        "J04": [
            [_trace("v/open", "v/cancel", "v/open", "v/apply", "v/debit"), None],
            [_trace("t/open", "t/cancel", "s/open", "s/preview", "s/cancel", "s/apply",
                    "t/apply", "s/preview", "s/debit", "t/debit"), _trace("s/open", "s/cancel", "s/apply")],
            [_trace("z/open", "z/cancel", "z/apply", "y/debit"), None],
        ],
        "J05": [
            [[_cost("x", "preview", 3), _cost("y", "preview", 0, defense=5),
              _cost("x", "outcome", 3), _cost("x", "outcome", 1),
              _cost("y", "outcome", 1, defense={"roll": 8})], dict(cast="y", preview=0, outcome=1)],
            [[_cost("m", "preview", 4), _cost("m", "preview", 1), _cost("m", "outcome", 1)], None],
            [[_cost("h", "preview", 2), _cost("h", "outcome", 0), _cost("u", "preview", 2),
              _cost("u", "outcome", 3)], dict(cast="h", preview=2, outcome=0)],
        ],
        "J06": [
            [_focus("x", "y", 3, "prompt", "confirm", "prompt", "cast"), dict(focus="x", slots=3, missing=True)],
            [_focus("q", "r", 4, "confirm", "cancel", "cast"), dict(focus="q", slots=4, missing=False)],
            [_focus(None, "s", 3, "cast", "cancel"), dict(focus="s", slots=2, missing=False)],
            [_focus("i", "t", 5, "prompt", "prompt", "confirm", "cast"), dict(focus="t", slots=4, missing=False)],
            [_focus("m", "n", 1, "confirm", "cast", "prompt"), dict(focus="m", slots=1, missing=True)],
            [_focus("k", "j", 2, "prompt", "confirm"), None],
        ],
        "J07": [
            [_checks("r4", "q/r4/reader/1", "p/r4/replay/2", "q/r4/replay/3", "p/r4/reader/4"), ["1", "3"]],
            [_checks("r8", "p/r7/replay/5", "p/r8/reader/6", "p/r8/reader/7", "p/r8/replay/8"), ["7", "8"]],
            [_checks("r0", "s/r1/reader/9", "s/r0/replay/h", "u/r0/reader/j"), None],
        ],
        "J08": [
            [dict(expected=["x", "b", "x", "y", "x"], actual=["x", "a", "a"]),
             dict(missing=["b", "x", "y", "x"], extra=["a", "a"])],
            [dict(expected=["g"], actual=["g", "s", "g", "p"]), dict(missing=[], extra=["s", "g", "p"])],
            [dict(expected=[], actual=["z", "z"]), dict(missing=[], extra=["z", "z"])],
            [dict(expected=["p", "p", "q"], actual=["q", "p", "p"]), dict(missing=[], extra=[])],
        ],
    }
