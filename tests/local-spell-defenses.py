"""Offline suppression checks from supervised batch spells-defenses-01.

Run with python3 -B tests/local-spell-defenses.py. The three accepted local
helpers are preserved verbatim. The replay runner uses only their data.
"""
import json
from pathlib import Path
import subprocess


def barkskin_cases(data):
    result = []
    for armor in data:
        for elapsed in [0, 5, 6, 3599, 3600]:
            if elapsed < 6:
                expected = armor
            elif elapsed >= 3600:
                expected = armor
            else:
                expected = max(16, armor)
            result.append([armor, elapsed, expected])
    return result


# Reviewer replacement. Both local attempts flattened rows and missed expiry.
def blur_cases(data):
    result = []
    for relies_on_sight, sees_through in data:
        for elapsed in [0, 5, 6, 59, 60]:
            active = 6 <= elapsed < 60
            penalty = int(active and relies_on_sight and not sees_through)
            result.append([relies_on_sight, sees_through, elapsed, penalty])
    return result


def darkvision_cases(data):
    result = []
    for innate in data:
        for second in [5, 6, 28799, 28800]:
            if second < 6:
                effective_range = innate
            elif second >= 6 and second < 28800:
                effective_range = max(innate, 60)
            elif second == 28800:
                effective_range = innate
            first_out_of_range = effective_range + 1
            result.append([innate, second, effective_range, first_out_of_range])
    return result


def see_invisibility_cases(data):
    result = []
    for kind, permitted in data:
        for second in [5, 6, 3599, 3600]:
            if second < 6:
                expected = None
            elif second >= 3600:
                expected = None
            elif permitted:
                if kind == 'invisible':
                    expected = 'solid'
                elif kind == 'ethereal':
                    expected = 'translucent'
                else:
                    expected = None
            else:
                expected = None
            result.append([kind, permitted, second, expected])
    return result


if __name__ == "__main__":
    cases = {
        "barkskin": barkskin_cases([11, 15, 16, 17, 24]),
        "blur": blur_cases([[True, False], [False, False], [True, True], [False, True]]),
        "darkvision": darkvision_cases([0, 30, 60, 90]),
        "see-invisibility": see_invisibility_cases([
            ["invisible", True], ["ethereal", True], ["invisible", False],
            ["ethereal", False], ["visual-illusion", True],
        ]),
    }
    subprocess.run(["node", str(Path(__file__).with_suffix(".cjs"))],
                   input=json.dumps(cases), text=True, check=True)
