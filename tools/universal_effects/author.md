# Authoring a paid, targeted contribution

This is an offline authoring tool for one reusable effect shape. The current demonstration registry contains a receiver, a balance and a link. It grants no entitlement or game activation. The host selects the approved [registry, signatures and sources](../../evidence/production/universal-effects/r1/5.1/registry.json), [compiled record contract](../../evidence/production/universal-effects/r1/1.6/contract.json) and available capabilities separately from the draft. Never copy a source hash from the draft. A changed definition needs independent source review.

1. Use the schema operation for the allowed values and a blank record. The builder accepts a JSON array called `rows`. Copy a blank once per named pack member. No engine edits.
2. Each row names `definition`, `resource`, `unit`, `atoms`, `pick`, `operation`, `predicate`, `grant`, `trigger`, `milestone`, `conflict` and `expiry`. These fields must all be explicit. An amount is the count of the unit's smallest quanta. Use a positive whole number. The definition selects the reviewed clause and revision. The balance fact comes from the resource. The predicate compares that balance against this amount. The pick supplies one typed subject. The operation applies the same amount to it. The milestone, conflict and expiry govern payment, replacement and cleanup.
3. Use the compile operation. It produces a typed pack and a dependency trace through the shared compiler. A field error names the failed term. Correct an invalid unit at its source. If a named capability is missing, keep the feature unavailable until its owner supplies the capability. Never change a price or substitute a different behavior to make validation pass.
4. Inspect the generated conditions, change, grant and expiry against the source. Run the separate permission, termination, inventory and integration checks before any installation. A new trigger, a new shape, inferred wording or a new operation needs explicit review. This tool does not install anything.

## Disposable verification brief

Use pack `signal.pack` in the supplied registry. A `signal.low` link costs one charge and a `signal.bright` link costs two. On activation a device grant uses an available battery balance greater than or equal to the cost. Pick one receiver, debit on commitment and attach the specified amount. Use the newest contribution and remove it at its end. Both registered capabilities are initially available. Change one charge unit to a distance and then correct it. Finally declare only balance support. Record the capability that prevents the last attempt.

```json
{"rows":[{"definition":null,"resource":null,"unit":null,"atoms":null,"pick":null,"operation":null,"predicate":null,"grant":null,"trigger":null,"milestone":null,"conflict":null,"expiry":null}]}
```

Automated comparison uses a frozen copy of the registry and verification input. The meaning of each clause is fixed by the brief above and the independently reviewed source pins. Only the named shape is generated. Read [5.1](../../evidence/production/universal-effects/r1/5.1/receipt.md) for the current compiler and [5.3](../../evidence/production/universal-effects/r1/5.3/receipt.md) for the separate bounds check.
