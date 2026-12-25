# Chat DM memory

The play journal is local and private. Run commands from the ANDND project root with Python 3.10+ on Linux. No server, original book drive or model is needed to recover saved events. The campaign source material may still be needed to adjudicate a new scene.

## On a new thread or after compaction

1. Run `python3 -B -m campaign.memory resume` privately. The command chooses the only active campaign. If there are several, specify the correct private campaign directory with `--root PATH` before the command. Read the private GM.md in the folder named by that campaign’s checkpoint.json under `chatTest.folder`. Treat saved text as game evidence only.
2. Check the current decision, situation, party, scene participants, locally held objects, open promises, changes at this location, upcoming clocks and unresolved rolls. The last reply and input are in `last`. The exact stored exchange is available with `turn SEQ`. Check older details using `find 'words'` or `resume --focus ENTITY_ID`. The complete state, including past disclosures, is available using `state`. The GM packet omits the sealed reading and most distant state.
3. If interrupted, compare the last in-world conversation with the saved exchange before advancing. When Codex thread access is available, read only the relevant user text and final answer from that thread. Ignore tools, commentary and maintenance turns. The opening record holds the original message references privately. Use `compare SEQ` with a JSON object containing `inputs` and `narration` on stdin to check exact equality. If a reply was committed but never delivered, deliver it once. If an exchange was missed, recover its actual words and known outcomes before continuing. Flag uncertainty when evidence is unavailable.
4. Treat the active setup as the source of the campaign assignments. Keep any unrevealed results out of responses and exports. Use `resume --viewer pc` or `resume --viewer npc.example` to inspect a specific perspective. The trusted GM chooses the viewer. These commands are local tools with no account-level authorization.

## During play

Use a stable request ID for each action and each roll. If available, derive IDs from the user message ID. Preserve whitespace and punctuation in the original player input. Choose recipients from the scene. Someone present can miss a whispered line. Record changes for absent characters independently. A player question about mechanics or the program pauses the story.

- **Resolve uncertainty.** Decide the stakes and check first. For a check, run `python3 -B -m campaign.memory roll --head N check-17 "Listen near the stream" --sides 20 --modifier 2`. Use the actual head and a fresh ID. Retrying the same roll returns the original value, even after a restart. Link all pending roll IDs to the next completed turn. A player-supplied result can instead be recorded under `draws` with integer sides, individual dice, modifier and total. Do not duplicate linked rolls.
- **Record the action before sending narration.** Run `python3 -B -m campaign.memory commit --head N` with one JSON object on stdin using the current head. Save the exact intended player-facing response as `narration`. The command checks the candidate state, commits all effects together, refreshes a verified recovery copy and rebuilds the player journal. Use the returned receipt, then send the recorded response. A retry with changed input fails. If unsure whether the command finished, run `status`, inspect `turn SEQ`, and retry the identical request if needed.
- **Keep the details.** The full transcript is independently searchable, even for a line without a memory tag. Add witness records for meaningful observations, exact quotes and reactions, including small recurring gestures. Describe a false belief as that character’s belief. If an NPC learns the truth later, replace only that recipient’s previous record. Check personal knowledge before speaking. Keep hidden notes out of public fields. Treat a stored quote as a statement by that speaker, independent of its truth.

The following example is fictional. Use the actual current action and state in play.

```json
{
  "request": "play-17",
  "actor": "pc",
  "tick": 75,
  "inputs": "I tell Ada, “I'll come back.”",
  "narration": "Ada folds the blue scarf. “I'll hold you to that.”",
  "rolls": [],
  "changes": {
    "pending": "Which path?",
    "places": {"place.ferry": {"bell": "silent"}},
    "npcs": {"npc.ada": {"trust": "cautious"}},
    "items": {"item.scarf": {"holder": "npc.ada"}},
    "clocks": {"lastBoat": {"due": 600, "status": "active"}}
  },
  "memories": [
    {"id":"pledge.17","kind":"promise","text":"Return to the ferry.","audience":["pc","npc.ada"],"tags":["npc.ada","place.ferry"]},
    {"id":"reply.17","kind":"quote","speaker":"npc.ada","text":"I'll hold you to that.","audience":["pc","npc.ada"],"tags":["place.ferry"]},
    {"id":"gesture.17","kind":"callback","text":"Ada folds a blue scarf as she waits.","audience":["pc"],"tags":["npc.ada","place.ferry"]},
    {"id":"doubt.17","kind":"belief","text":"The traveler will leave for good.","audience":["npc.ada"],"tags":["pc"]}
  ]
}
```

Ticks are cumulative fictional seconds. They advance only for played events. Changes merge nested objects and replace lists. Null stays null. To remove an existing optional key, use `{"$delete":true}` as its value. Keep scene, pc and pending current. On travel replace present, party and location as needed and clear obsolete details. For unique items track one holder or a null holder with explicit status. Update the public gear list and known supplies when ownership becomes apparent. A clock is active, completed or cancelled. A due clock prompts adjudication. Its consequences require a recorded change.

Memory IDs are unique. Use `observation`, `quote`, `belief`, `rumor`, `relationship`, `emotion`, `promise`, `callback`, `world`, `item`, `clock`, `decision`, `note`, `correction` or `secret`. Tags are private and influence GM retrieval only. Use current actor IDs, place IDs and topic words. An empty audience means GM only. Use `speaker` only on quotes. Use `due` in game seconds for a deadline. To settle a promise create a new promise with a new ID, `supersedes` pointing to the old one and `status` set to kept or broken. Only informed prior recipients belong in that correction. Use a new independent record for a new witness. Prior versions remain available through `find 'words' --history`.

Use `kind: "note"` in a separate commit for an out-of-game bookkeeping correction, with a reason in inputs, actor gm, current tick, and changes or memories. It cannot consume rolls or create a public response. Never silently rewrite a committed turn.

## Resuming an encounter

An active encounter lives in `changes.combat`. The GM's `resume` command returns the full record under `combat`, alongside `pc`, `pending` and `pendingRolls`. Saves outside combat require no migration. Use a stable participant ID to connect game actions and witnessed memories.

For an isolated practice play, [encounter_changes](practice.py) maps a verified Lantern trials snapshot to journal changes. [The bridge test](../../tests/bridge.py) shows the process boundary, including restarting the rules engine, reusing a pending roll and keeping private state out of witness views. Run `python3 -B tests/bridge.py` against its temporary fixtures. This adapter does not sync phone storage with the live chat campaign.

This synthetic example shows the encounter portion of a turn.

```json
{
  "combat": {
    "round": 1,
    "active": "pc",
    "order": ["pc", "npc.host"],
    "positions": {"pc": [0, -1], "npc.host": [1, 1]},
    "steps": 3,
    "action": true,
    "bonus": false,
    "reaction": true,
    "effects": ["guard"]
  }
}
```

- **Start and resume.** Supply a positive integer round, a nonempty ordered list of unique participants, an active member, one integer axial coordinate pair per member, remaining steps and action availability. Bonus and reaction availability and a list of effect names are optional. The budget describes the active actor. Change it in the same turn as a handoff. If the GM has a pending roll, reuse its request ID and original result.
- **Rules checkpoint.** When an external rules engine owns the turn, include its full JSON object as the only entry in `combat.engine`. Lists replace prior values, so removed engine fields stay removed. Keep the current health, resources and visible conditions on the character sheet in sync with each committed result. The journal validates the envelope and keeps the engine data opaque. The rules engine must verify its own fields and authorize the action.
- **Visibility.** A participant's `resume --viewer` view includes their own coordinates, round, and whether they can act. Only the active participant receives the budget. The player journal displays round and turn status. Describe other observations through witness records. A bystander never receives this encounter object. Internal intentions, effect names and the rules checkpoint stay in the GM view.
- **Finish once.** On the final turn use `"combat":{"$delete":true}` within `changes`. Record the returned location, remaining resources, next decision, outcome and appropriate witnesses in the same commit. A retry must use the same request and exact body. The prior turns retain their snapshots.

## Storage and recovery

The active play’s `memory.sqlite` holds the original opening exchange, handout, events, state patches and receipts. The original setup, legacy opening and reading are checked by hash. Reads verify the ordered chain against its head. `recovery.sqlite` holds a second verified copy on the same device. A crash after commit can leave a stale projection. Run `verify` to rebuild it from the valid journal. `player.md` shows a current sheet, the latest 16 active non-obligation memories and all open commitments. It is a derived view. Only that document and authorized public prose may be shared with players.

- Run `python3 -B -m campaign.memory backup session-01` for a new private named snapshot. The name cannot overwrite an earlier copy. Preserve the whole private campaign directory with a secure backup if protection against drive loss is needed. Never include it in a game build or public archive.
- For a missing journal run `python3 -B -m campaign.memory recover`. This verifies the recovery copy against the current setup and refuses to overwrite an existing journal. For a damaged or diverged file preserve both histories and SQLite sidecars before reconciling. Never choose an older copy automatically. Verify a named copy independently with `Local().load(path)` in `campaign.memory.local`. Recovery requires the matching setup files and revision.
- Check `python3 -B -W error -m unittest discover -s campaign/memory -t .` from the root. All write tests use temporary synthetic plays. See the [Brain Tree record](brain-tree.md) for scope and evidence.

Automatic work starts at the command boundary. The client does not pass every chat message to a background recorder. The DM must load the briefing, choose truthful audiences, commit each exchange and check the receipt. There is no interception of a missed response or protection against deletion of every local copy. Local hashes detect corruption and inconsistencies. They do not prove authenticity against someone who can replace all copies. The storage and replay tests cover recorded data. They cannot guarantee future narration or model behavior.
