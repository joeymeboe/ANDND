"""python -m campaign.mapmaking.source63 SOURCE... --out RESULT_DIRECTORY"""
import argparse
import json
import os
from pathlib import Path
import sys

from .runner import interpret


def main():
    os.umask(0o077)
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('files', type=Path, nargs='+', help='PDFs, map images and UTF-8 notes')
    ap.add_argument('--out', type=Path, required=True, help='dedicated private output directory')
    ap.add_argument('--prefer', type=Path, action='append', default=[],
                    help='explicitly preferred input on the same subject, last has highest priority')
    ap.add_argument('--feedback', type=Path, help='JSON exclusions from a downstream check of this source set')
    ap.add_argument('--profile', type=Path, help='unsupported in native mode')
    args = ap.parse_args()
    try:
        feedback = json.loads(args.feedback.read_bytes()) if args.feedback else None
        result = interpret(args.files, args.out, prefer=args.prefer, feedback=feedback, profile=args.profile)
    except (ValueError, KeyError, OSError, TypeError, AttributeError) as exc:
        print(json.dumps({'error':type(exc).__name__,'detail':str(exc)[:220]}),file=sys.stderr)
        return 2
    print(json.dumps(dict(state=result['state'],run=result['run'],**result['metrics']['counts'],
                          seconds=result['metrics']['seconds'])))
    return 2 if result['metrics']['counts']['failed'] else 0


if __name__ == '__main__':
    sys.exit(main())
