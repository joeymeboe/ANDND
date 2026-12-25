"""Route open scoped packets into #71 without copying private citations or choices."""
from campaign.exceptions71 import run
from campaign.exceptions71.intake import digest


def run_review(result, directory):
    packets = {packet["key"]: packet for packet in result["packets"]}
    rows = []
    for hold in result["holds"]:
        packet = packets[hold["key"]]
        if hold["id"] not in packet["ids"]:
            raise ValueError("unbound hold")
        rows.append(dict(stage="import", source=packet["key"],
                         location=digest(hold["id"]), reason=hold["reason"],
                         cause=digest([packet["floor"], packet["cause"]]),
                         checks=[digest(check) for check in packet["checks"]],
                         missing="scoped-review", role="protected" if packet["protected"] else "agent",
                         facts=["candidates-" + str(len(packet["candidates"])),
                                "citations-" + str(len(packet["citations"]))]))
    return run(rows, directory)
