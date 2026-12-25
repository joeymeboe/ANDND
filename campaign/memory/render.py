"""Player journal in Markdown. Read only player projections and write no files."""

import re
import unicodedata

from .state import combat_view, sheet


# Keep each value on one line and escape syntax before Markdown parses it.
# Entities preserve the visible characters without creating tags or links.
_ESCAPES = str.maketrans({char: f"&#{ord(char)};" for char in "\\`*_{}[]()#+!<>&|~@$=^:/"})
_ABILITIES = {
    "str": "Strength", "dex": "Dexterity", "con": "Constitution",
    "int": "Intelligence", "wis": "Wisdom", "cha": "Charisma",
}
_SUPPLIES = {
    "gp": "Gold pieces", "oilFlasks": "Oil flasks", "ropeFeet": "Rope (ft)",
    "rationDays": "Rations (days)", "waterSkinsFull": "Full waterskins",
}


def _plain(value):
    line = " ".join(value.split())
    line = "".join(c for c in line if not unicodedata.category(c).startswith("C"))
    # A character description can begin a line by itself. Avoid accidental
    # lists or horizontal rules as well as bare domain autolinks.
    line = line.strip().translate(_ESCAPES)
    line = re.sub(r"^-", "&#45;", line)
    line = re.sub(r"^(\d+)\.(?= |$)", r"\1&#46;", line)
    return re.sub(r"\.(?=\w)", "&#46;", line)


def _character(pc):
    sections = ["## Character sheet"]
    identity = []
    if pc.get("name"):
        identity.append(f"**{_plain(pc['name'])}**")
    if "level" in pc:
        identity.append(f"Level {pc['level']}")
    identity.extend(_plain(pc[k]) for k in ("ancestry", "role") if pc.get(k))
    if identity:
        sections.append(" · ".join(identity))
    if pc.get("provisional"):
        sections.append("*You can keep this starter character or replace it with your own.*")

    vitals = [f"**HP** {pc['hp']} / {pc['maxHp']}"]
    for key, label, fmt in (
        ("ac", "AC", "{}"), ("speed", "Speed", "{} ft"), ("passive", "Passive", "{}"),
        ("proficiency", "Proficiency", "{:+d}"), ("darkvision", "Darkvision", "{} ft"),
        ("soloSafeguard", "Solo safeguard", "{}"),
    ):
        if key in pc:
            vitals.append(f"**{label}** {fmt.format(pc[key])}")
    sections.append(" · ".join(vitals))
    for key, label in (("hitDice", "Hit dice"), ("conditions", "Conditions")):
        if key in pc:
            sections.append(f"**{label}** " + (", ".join(map(_plain, pc[key])) or "None"))

    stats, saves = pc.get("stats", {}), pc.get("saves", {})
    if stats or saves:
        table = ["| Ability | Score | Modifier | Save |", "| --- | ---: | ---: | ---: |"]
        for key, ability in _ABILITIES.items():
            if key in stats or key in saves:
                modifier = f"{(stats[key] - 10) // 2:+d}" if key in stats else "—"
                bonus = f"{saves[key]:+d}" if key in saves else "—"
                table.append(f"| {ability} | {stats.get(key, '—')} | {modifier} | {bonus} |")
        sections.append("\n".join(table))
    if pc.get("skills"):
        skills = []
        for key, value in pc["skills"].items():
            name = re.sub(r"([A-Z])", r" \1", key).capitalize()
            skills.append(f"{name} {value:+d}")
        sections.append("**Skills** " + " · ".join(skills))
    for key in ("expertise", "languages", "traits"):
        if pc.get(key):
            sections.append(f"**{key.capitalize()}** " + " · ".join(map(_plain, pc[key])))
    if pc.get("soloSafeguardRule"):
        sections.append("**Solo safeguard rule** " + _plain(pc["soloSafeguardRule"]))

    pack = []
    if "lanternLit" in pc:
        pack.append("**Lantern** " + ("Lit" if pc["lanternLit"] else "Unlit"))
    if "gear" in pc:
        pack.append("**Gear** " + (", ".join(map(_plain, pc["gear"])) or "None"))
    if pc.get("supplies"):
        pack.append(" · ".join(f"**{label}** {pc['supplies'][key]}"
                               for key, label in _SUPPLIES.items() if key in pc["supplies"]))
    if pack:
        sections.extend(["### Inventory", *pack])
    return sections


def journal_text(story):
    """Render current player memories, all open commitments and the public PC."""
    sections = ["# My journal"]
    combat = combat_view(story.state, "pc")
    if combat:
        sections.append(f"## Combat · Round {combat['round']}")
        if combat["yourTurn"]:
            ready = [name for key, name in (("action", "action"), ("bonus", "bonus action"),
                                             ("reaction", "reaction")) if combat.get(key)]
            steps = combat["steps"]
            resources = [f"{steps} movement step{'s' if steps != 1 else ''}", *ready]
            sections.append("Your turn. Remaining this turn · " + " · ".join(resources))
        else:
            sections.append("Waiting for your turn.")
    commitments = story.memory.open("pc")
    if commitments:
        sections.append("## Promises and deadlines")
        sections.append("\n".join("- " + _plain(row["text"]) for row in commitments))
    # Show witnessed notes in narrative order. Relevance ranking is for GM recall.
    memories = []
    for row in story.memory.recent("pc", limit=16, exclude={"promise","clock"}):
        kind = row["kind"]
        text = _plain(row["text"])
        if kind == "quote":
            text = f"“{text}”"
        if kind in ("belief","rumor","correction"):
            text = f"**{kind.capitalize()}** · {text}"
        memories.append("- " + text)
    if memories:
        sections.extend(["## What I remember", "\n".join(memories)])
    sections.extend(_character(sheet(story.state)))
    return "\n\n".join(sections) + "\n"
