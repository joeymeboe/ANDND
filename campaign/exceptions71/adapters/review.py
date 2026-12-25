"""Recheck a supplied author decision. Never create one or install its pack."""
import json
from pathlib import Path
import subprocess
import tempfile


def revalidate(source, sheet, review):
    if not isinstance(source, str) or not isinstance(sheet, dict) or not isinstance(review, dict):
        raise ValueError("expected source text, sheet and review")
    data = json.dumps(dict(source=source, sheet=sheet, review=review), allow_nan=False)
    with tempfile.TemporaryDirectory() as tmp:
        return json.loads(subprocess.check_output(
            ["node", Path(__file__).with_name("review.cjs").resolve()],
            input=data.encode(), cwd=tmp, stderr=subprocess.PIPE, timeout=20))
