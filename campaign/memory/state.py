"""Reconstruct one play from its starting event and ordered changes.

The resulting state and deadline details are GM data. Use sheet() and
combat_view() for public fields. Authors must put public descriptions there.
"""

from copy import deepcopy
from math import isfinite

from .recall import _identifier


def _text(value):
    return type(value) is str and bool(value.strip())


def _number(value):
    return type(value) is int and value >= 0


def _patch(current, change):
    """Merge into locally owned objects, copying incoming containers on the way."""
    if isinstance(change, dict):
        result = current if isinstance(current, dict) else {}
        for key, value in change.items():
            if type(key) is not str or key == "$delete":
                raise ValueError("Invalid key or misplaced deletion")
            if isinstance(value, dict) and "$delete" in value:
                if len(value) != 1 or value["$delete"] is not True or key not in result:
                    raise ValueError("Invalid deletion or missing key")
                del result[key]
            else:
                result[key] = _patch(result.get(key), value)
        return result
    if type(change) is list:
        return [_patch(None, item) for item in change]
    if change is None or type(change) in (str, int, bool):
        return change
    if type(change) is float and isfinite(change):
        return change
    raise ValueError("Changes must contain finite JSON values")


def _character(state):
    pc = state.get("pc") if isinstance(state, dict) else None
    if not isinstance(pc, dict):
        raise ValueError("Missing character")
    if not (_number(pc.get("hp")) and _number(pc.get("maxHp"))
            and pc["maxHp"] > 0 and pc["hp"] <= pc["maxHp"]):
        raise ValueError("Invalid hit points")
    return pc


def _entities(state, group):
    records = state.get(group, {})
    if not isinstance(records, dict):
        raise ValueError(f"Expected a map for {group}")
    for key, record in records.items():
        if not _text(key) or not isinstance(record, dict):
            raise ValueError(f"Expected an ID and object in {group}")
    return records


def _clocks(state):
    clocks = _entities(state, "clocks")
    for clock in clocks.values():
        if not _number(clock.get("due")):
            raise ValueError("Expected a nonnegative deadline in game seconds")
        if clock.get("status", "active") not in ("active", "completed", "cancelled"):
            raise ValueError("Invalid clock status")
    return clocks


def _validate_combat(c):
    """Check the active encounter envelope. The game engine owns the rules."""
    if not isinstance(c, dict) or not _number(c.get("round")) or c["round"] == 0:
        raise ValueError("Expected a combat object with a positive round")
    order = c.get("order")
    if not isinstance(order, list) or not order:
        raise ValueError("Expected a nonempty combat order")
    for actor in order:
        _identifier(actor, actor=True)
    if len(order) != len(set(order)) or c.get("active") not in order:
        raise ValueError("Expected unique participants and an active participant")
    positions = c.get("positions")
    if not isinstance(positions, dict) or set(positions) != set(order):
        raise ValueError("Expected a position for every combat participant")
    # Defeated actors can retain a cell that a living actor later occupies.
    for cell in positions.values():
        if not isinstance(cell, list) or len(cell) != 2 or any(type(n) is not int for n in cell):
            raise ValueError("Expected integer axial combat coordinates")
    if not _number(c.get("steps")) or type(c.get("action")) is not bool:
        raise ValueError("Expected remaining combat steps and action availability")
    for key in ("bonus", "reaction"):
        if key in c and type(c[key]) is not bool:
            raise ValueError("Expected boolean combat availability")
    if "effects" in c and (not isinstance(c["effects"], list) or not all(map(_text, c["effects"]))):
        raise ValueError("Expected combat effect names")
    if "engine" in c:
        # A list replaces the prior checkpoint as a unit under _patch.
        saved = c["engine"]
        if not isinstance(saved, list) or len(saved) != 1 or not isinstance(saved[0], dict):
            raise ValueError("Expected one wrapped combat engine checkpoint")


def combat_view(state, viewer):
    """A participant knows their own position and the budget on their turn.

    Other observations belong in the witness log. Never pass through arbitrary
    encounter metadata, actor IDs, unrevealed effects, rolls or engine internals.
    """
    current = state.get("combat")
    if current is None or viewer not in current["order"]:
        return None
    view = dict(round=current["round"], position=current["positions"][viewer].copy(),
                yourTurn=viewer == current["active"])
    if view["yourTurn"]:
        for key in ("steps", "action", "bonus", "reaction"):
            if key in current:
                view[key] = current[key]
    return view


def _validate(state):
    _character(state)
    scene = state.get("scene")
    if not isinstance(scene, dict) or not _text(scene.get("location")):
        raise ValueError("Missing scene location")
    for field in ("party", "present"):
        ids = scene.get(field)
        if not isinstance(ids, list) or not all(map(_text, ids)) or len(set(ids)) != len(ids):
            raise ValueError(f"Expected a list of unique IDs in scene.{field}")
    if type(state.get("pending")) is not str:
        raise ValueError("Expected pending text")

    for group in ("npcs", "places", "quests"):
        _entities(state, group)
    for item in _entities(state, "items").values():
        if "holder" not in item or not (item["holder"] is None or _text(item["holder"])):
            raise ValueError("Expected a single item holder or explicit null")
        if (item["holder"] is None or "status" in item) and not _text(item.get("status")):
            raise ValueError("An unheld item needs a status")
        if "count" in item and not _number(item["count"]):
            raise ValueError("Invalid item count")
    _clocks(state)
    if state.get("combat") is not None:
        _validate_combat(state["combat"])


def rebuild(events):
    """Replay a full starting state and its patches, validating each committed turn.

    Objects merge recursively. Lists, scalars and null replace their old value.
    A patch value of {"$delete": true} removes an existing optional key.
    """
    if not isinstance(events, list) or not events:
        raise ValueError("Expected a nonempty list beginning with a starting state")
    state = {}
    previous, tick = None, 0
    for event in events:
        if not isinstance(event, dict) or not isinstance(event.get("changes"), dict):
            raise ValueError("Expected an event with a changes object")
        seq = event.get("seq")
        if not _number(seq) or (previous is not None and seq != previous + 1):
            raise ValueError("Invalid event sequence")
        if not _number(event.get("tick")) or event["tick"] < tick:
            raise ValueError("Invalid or decreasing game time")
        previous, tick = seq, event["tick"]
        try:
            state = _patch(state, event["changes"])
            _validate(state)
        except RecursionError as exc:
            raise ValueError("Changes are cyclic or nested too deeply") from exc
        except ValueError as exc:
            raise ValueError(f"Event {seq}: {exc}") from exc
    return state


def deadlines(state, tick):
    """List active deadlines for the GM. Record any effects in a separate event."""
    if not isinstance(state, dict) or not _number(tick):
        raise ValueError("Expected a state and nonnegative game time")
    rows = []
    for key, clock in _clocks(state).items():
        if clock.get("status", "active") == "active":
            due = clock["due"]
            phase = "future" if tick < due else "due" if tick == due else "overdue"
            rows.append(dict(deepcopy(clock), id=key, phase=phase))
    return sorted(rows, key=lambda row: (row["due"], row["id"]))


_ABILITIES = ("str", "dex", "con", "int", "wis", "cha")
_BONUSES = {
    "stats": _ABILITIES,
    "saves": _ABILITIES,
    "skills": (
        "acrobatics", "animalHandling", "arcana", "athletics", "deception",
        "history", "insight", "intimidation", "investigation", "medicine",
        "nature", "perception", "performance", "persuasion", "religion",
        "sleightOfHand", "stealth", "survival",
    ),
    "supplies": ("oilFlasks", "ropeFeet", "rationDays", "waterSkinsFull", "gp"),
}


def sheet(state):
    """Return a detached, allowlisted projection of the player's character."""
    pc = _character(state)
    public = {}
    if "name" in pc and (pc["name"] is None or type(pc["name"]) is str):
        public["name"] = pc["name"]
    for kind, fields in (
        (str, ("ancestry", "role", "soloSafeguardRule")),
        (bool, ("provisional", "lanternLit")),
        (int, ("level", "hp", "maxHp", "ac", "speed", "passive", "proficiency",
               "darkvision", "soloSafeguard")),
    ):
        for field in fields:
            if type(pc.get(field)) is kind:
                public[field] = pc[field]
    for field in ("hitDice", "conditions", "gear", "traits", "languages", "expertise"):
        if isinstance(pc.get(field), list):
            public[field] = [item for item in pc[field] if type(item) is str]
    for field, allowed in _BONUSES.items():
        values = pc.get(field)
        if isinstance(values, dict):
            public[field] = {key: values[key] for key in allowed if type(values.get(key)) is int}
    return public
