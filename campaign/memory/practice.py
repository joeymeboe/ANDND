"""Translate the offline practice engine's verified snapshot into journal changes.

No storage, draws or narration here. Callers select a disposable play, provide
scene changes, and commit once through the standard journal interface.
"""
from copy import deepcopy


def encounter_changes(snapshot):
    """Project the active actor's turn and keep the full engine state GM-only.

    The snapshot comes from EncounterRules.restore or a legal step. Do not
    substitute untrusted DM suggestions for a verified engine state.
    """
    state = deepcopy(snapshot)
    actors = {a["id"]: a for a in state["actors"]}
    pc = actors["pc"]
    changes = {"pc": dict(hp=pc["hp"], maxHp=pc["maxHp"],
                          soloSafeguard=pc["safeguard"], mends=pc["mends"],
                          conditions=[] if state["outcome"] else pc["effects"])}
    if state["outcome"]:
        # The caller records location, rewards and each witness separately.
        changes["combat"] = {"$delete": True}
    else:
        active = actors[state["active"]]
        changes["combat"] = dict(
            round=state["round"], order=state["order"], active=active["id"],
            positions={k: [v["q"], v["r"]] for k, v in actors.items()},
            steps=active["steps"], action=active["action"], bonus=active["bonus"],
            reaction=active["reaction"], effects=active["effects"], engine=[state],
        )
    return changes
