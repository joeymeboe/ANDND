# Offline assisted map batch

Run from the project root with Node 22, the autonomous63 Python dependencies, Playwright available to Node and CHROME pointing to the local Chromium executable (default /tmp/chromium).

```sh
node tools/map_batch63/run.cjs MANIFEST OUT
```

Use a trusted private JSON manifest with project-relative paths. Start with a dedicated empty OUT under private/mapmaking/autonomous63 or /tmp. Use one writer per output folder.

```json
{
  "benchmark": "private/mapmaking/autonomous63/benchmark.json",
  "verified": "evidence/production/autonomous63/assisted/results.json",
  "maps": [{"id":"sample","dir":"private/mapmaking/autonomous63/prepared/sample","title":"Sample"}]
}
```

Replace the example row with each selected benchmark job. Benchmark version 1 supplies unique job IDs, original files relative to the benchmark, matching sha256 arrays and initial interventions. Each prepared folder supplies notes.md, survey.json, expected.json, decisions.json and optionally scenario.json in assisted format. Use an independent cells/edges or floor reference and a decision array with type, cause and optional role. Title defaults to the ID. Only navigation and inspections without placed props are supported. Preparation and interpretation happen upstream. No submitted scripts run.

Each row freezes inputs, runs the offline engine, checks both disposable catalogs and saved replay, and builds a private walk. The optional verified field accepts only the shown baseline receipt. Byte-identical HTML for the same ID can reuse its prior browser check or the preceding successful report's check. Other previews require an offline tap and tour in Chromium. Engine checks still apply.

Use report.json as the current roster. Its maps list only passing previews. browserReused identifies reused browser proof. grouped counts prepared ledger entries separately from initial benchmark interventions. walks.json retains the measured engine details. Receipt names resolve under runs/. Prior snapshots and previews may remain on disk after a hold.

- Exit 0 means every submitted map passed.
- Exit 2 means read exceptions, fix only the named submissions and record any intervention. Escalate unresolved source ambiguity with the ID and reason. Preserve the trusted pins and independent reference. Rerun the same command with the same roster. Checkpoints can be reused and attempts records prior failures.
- Exit 1 means check manifest, environment and output ownership before retrying. Use a fresh OUT for another roster.

All results are disposable and private. Nothing publishes or modifies player saves.
