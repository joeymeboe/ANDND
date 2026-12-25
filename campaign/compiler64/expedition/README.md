# Expedition intake

Run offline from the project root. Each destination must be fresh and under private storage. The first command retains source text and #64 observations. Only counts and digests go to stdout.

```sh
tool=campaign/compiler64/expedition/intake.cjs
node "$tool" scan private/source.txt private/new-scan
node "$tool" compile private/source.txt private/new-build private/review.json
node "$tool" mine private/campaign-runtime64/operator/raw.txt private/new-mine
node tests/expedition-source65.cjs
```

Give the test the pinned text path as one extra argument for the source comparison. Build code can call `validate(pack)` without the text. It verifies this scenario only.

## New source

Read draft.json privately. Keep its sha256 and review all raw:N holds. Grouping uses Room, Markdown and numbered title/colon headings. Numbered rows following a single roll cue are candidate table faces. Check ambiguous lists, nouns after counts, dice and action hints against the original. Confirm order and scope manually. Unknown formats need a grouping adapter. A changed source needs a new review.

Use the synthetic shore in tests/expedition-source65.cjs as the JSON sheet example. Supply sha256, template, checks and bindings. Template is a data-only pack with authored grid, props, starts, typed components and credits. Checks supply allowed handlers, gates and required prop IDs for index.cjs. Each binding covers inclusive source lines from through to, default one line, with an area ID or explicit exception reason. Every nonblank line needs exactly one disposition. Use a distinct heading per area. A named encounter noun extracts its integer or bounded count. A table binding asserts the face count and order. With cache true it fills die and count on the named cache component. Other components stay author supplied. Existing values must agree. See mine.cjs for the reviewed profile.

Compilation clones the template and emits pack.json and summary.json. It does not grant interactions from prose, interpret arbitrary spells, infer safe geometry or install a scenario. Each new scenario needs its own semantic contracts, rule adapters and play checks. Author exceptions record decisions and can be wrong. Review them independently.
