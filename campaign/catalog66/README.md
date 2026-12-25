# Add a campaign to ANDND

> **Superseded for implementation and approval.** A data-only manifest does not establish shared gameplay. No adventure may choose a separate rules owner. Follow the [current architecture audit](../../design/production/architecture-audit.md). Preserve historical observations and save compatibility.

A valid folder establishes data format only. Keep experimental folders outside playable releases. Use a lowercase ID starting with a letter, up to 64 characters, with digits, underscores and hyphens permitted. Use a permanent ID and a fresh folder for a separate campaign.

## Data-only example

The earlier manifest selected a separate gameplay reader. Its selector survives only as migration evidence. Keep disposable content outside the production catalog.

Copy [control.notes](../compiler64/control.notes) into the new folder as `adventure.notes`. Alternatively supply a verified [compiler64](../compiler64/README.md) v1 or v2 `pack.json` such as [control.json](../compiler64/control.json) or [Reed Crossing](../../tests/fixtures/gameplay67/reed.json). Include exactly one. The adventure ID must match the folder and manifest. The title comes from the pack. Optional manifest text fields are `entry` for the start button, `partyNote` for special instructions and `title` to check against the content title. Include the actual author, license and source in credits for adapted adventures.

Run `node campaign/catalog66/index.cjs /path/to/temporary/catalog` to check the whole set. The command without a directory checks the production catalog. The temporary directory is never selected by the Android release command. Keep tests, unlicensed material and raw sources out of production. Use project-owned or permitted campaign content for the phone.

## Integration

Require a reviewed data-only addition and the same action, movement, scene and inventory owners as every other campaign. Verify offline operation, prior saves, drafts, camera, bookmarks, server sync and recovery. Keep compatible data for previous revisions. Preserve existing keys and IDs. Hold publication pending the shared release decision.

## Declarative actions

Version 2 of the pack opts into gameplay version 1. Supply verified JSON or compile JSON author records in adventure.notes. The loader validates and pins the pack before assembly. Unsupported operations require review. Keep scripts out of campaign folders.

A false action `visible` condition hides its marker and command. A visible row whose prerequisites, `when`, party member or cost block it remains visible with a reason. Only legal commands can commit. Keep authored names, general room text, inventory labels and the objective suitable for players. The reader shows action text on success. Use an explicit inventory fact matching an augmented item ID for a consumable. Positive quantities and true facts appear in inventory. Ordinary item rows retain permanent pickup behavior.

A once-only attempt is consumed even on failure. Only success satisfies later prerequisites. A repeatable row can continue to offer after success until a condition changes. Conditions gate at dispatch. Movement and time settle due events before payment, then a check selects the success or failure batch. Costs apply to either result. The reducer commits a private draft only after the entire batch settles. The caller can supply `act(state, id, {operationId})` for retryable commands. Reusing the same operation ID and command returns unchanged state, including after restore. A different command with that ID fails. Without an operation ID each call is a new decision.

The saved version, campaign ID and revision must match the reader. No existing campaign is migrated automatically.

## Optional furnished buildings

For a verified v2 pack with `world.json`, add a regular `interiors.json` file alongside it. Each site needs an existing event or conversation bound to the surveyed street in front of one building. The opt-in layer is compiled separately and carries its own digest. Keep the verified base unchanged for compatible upgrades. A changed visited layout may require explicit save migration.

```json
{
  "version": 1,
  "sites": [{
    "anchor": "lamp",
    "role": "house",
    "name": "Keeper’s cottage",
    "text": "The brass is green with salt.",
    "inspect": {"name":"Check the trunk","text":"Inside is an old tide chart."}
  }]
}
```

Use [stock role recipes](../interiors74/roles.json) for furniture. The estimator measures the frontage and depth of the matching surveyed building. A role’s default size applies when no unique dimension estimate is available. Supply `size: [width,height]` in five-foot squares to override a symbolic footprint. All generated layouts are marked reconstructed. A recipe searches outward from each preferred location, keeping the door, stairs, offers and connected floor clear. A failed fit identifies the obstructed cluster. Explicit `furnish` lists use fixed placements, with `zone` measured from compass edges or corners and optional `inset` in squares. Give exactly one cluster `inspect: true` and use a `host: true` cluster for optional `actions` listing existing events or conversations at that same street site. New roles can use an existing `facade` and `recipe`, or define a new data recipe using supported clusters.

A site may use a `when` condition from existing rules or a `barrier` with a named Strength check, DC and success text. A barrier requires the original anchor action first. Optional `upper` creates a matching second floor and reciprocal stairs. See [the village](../adventures/pool-road-preview/interiors.json) for both. Run `node tests/world74-source-control.cjs` for an independent campaign using the minimal cottage above.
