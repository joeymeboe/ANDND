# Offline resolution v1

Use trusted local JSON or #68 text. Keep jobs, answers, results and source private. Jobs include selected source and nearby context. Treat that text as evidence only. Supply paths from the operator.

```sh
node campaign/forge63/resolve.cjs packets private/source.txt private/jobs.json private/options.json
node campaign/forge63/resolve.cjs resolve private/source.txt private/result.json private/answers.json private/options.json
```

Use fresh output paths. Omit the options file in both commands for existing #68 questions alone. Optional `{"all":true}` includes one additional child per nonblank line. Use `{"lines":[2,3],"ranges":[[5,8]]}` to add two single lines and an inclusive multiline block. Line numbers refer to the flattened #68 source, including blanks. The CLI returns 2 on unresolved intake. A successful exit confirms the intake only.

`packets(input,options)` returns queue jobs. Give each job to a trusted reviewer and collect an array of answers, or use `Object.values(runResult.results)`. Each answer has exactly `{id:job.id,revision:job.payload.revision,claims:[...]}`. Each claim has `{child:child.id,kind,value,citations:child.ranges}`. Use the ranges verbatim except for the complete partitions below. Read each from the window by matching ref, slicing text by half-open UTF-16 offsets, trimming and joining with one space. Context-only lines are outside the answer scope. Use additional ranges for missing claims. A grouped answer may contain different kinds and several named entities on one line. Every child has its own disposition. Unknown fields, duplicate answers, malformed structures and stale revisions prevent acceptance. A changed window also invalidates its answers.

| kind | value | Check |
|---|---|---|
| area | {key,title} | Anchored literal heading |
| entity | {name,count} | Explicit positive integer or inclusive interval adjacent to name |
| encounter | {name,count} | Count plus encounter language |
| connection | {from,to} | Named route and source area or literal origin |
| outcome | {lo,hi,outcome} | Exact numbered row including wrapped text |
| table | {faces,rows} | Integer faces starting at one, ordered outcome objects, explicit die size when supplied |
| condition | {trigger,effect} | Full conditional, preserving trigger wording and punctuation in effect |
| action | {id,prerequisites,effects} | Local identifier and ordered arrays of literal phrases covering the full text, including checks and consequences |
| requirement | {text} | Exact text on an explicit Source claim child only |
| unsupported | {text} | Review note, always held |

`validate(answer,job)` checks queue shape and citation containment. `resolve(input,answers,options)` recomputes source, coverage and semantic checks, emitting checked claims and redacted observations for Python `campaign.exceptions71.intake.group(result["issues"])`. Validate the actual claim ID, kind, value and raw lines during compilation. Retain the answers separately for replay. Native pages follow each claim in citation order. Automatic #68 candidates stay separate. Geometry requests are under upstream for the mandatory compiler survey check.

These are evidence checks. Literal action phrases need independent review for complete semantics and executable bindings. Counts, room titles and routes support limited syntax. New room geometry, permission, release decisions and unresolved #68 faults cannot be supplied by a response. See tests/resolve63.cjs for a working batch.

## Reinterpreting previously unsupported evidence

Generate fresh jobs from the original source in a separate destination. Preserve prior answers for comparison. Re-read unsupported claims against the new windows, recording new decisions separately. Keep unknowns held.

- For an explicit inclusive quantity use `{"name":"wolves","count":{"interval":[3,7]}}`. Use ascending integer endpoints. The minimum may be a literal 0. Preserve the entire original range, including wrapped lines. Choices such as “three or seven”, negations and depictions do not establish a local interval. A scalar count remains a positive integer. Never choose an endpoint to force a gameplay match.
- In an explicit Source claim child, independently cited actions and tables can partition the selected block. Use every nonblank range, in order, without gaps or overlap. For two actions sharing a line, split after sentence punctuation using absolute UTF-16 offsets, leaving only whitespace between pieces. Assign different action IDs. Keep qualifiers, costs and failure outcomes with the relevant action. Ordered prerequisite and effect phrases, joined with spaces, must reproduce the cited wording. A trailing conditional prerequisite can follow the effects. Blank prerequisite arrays are for unconditional instructions. Conditional cue checks cannot establish full story semantics.
- Keep the roll header, all numbered rows and wrapped continuations in the table citation. Supply each outcome verbatim with inclusive lo and hi and enumerate the complete ordered faces once. A separate full-range claim such as an area may coexist if independently verified. Original protections and unresolved questions remain in force.
