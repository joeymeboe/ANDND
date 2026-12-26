## Chat DM continuity

For this project's chat campaign, run `python3 -B -m campaign.memory resume` from the project root before narrating, including on a new thread or after compaction. Follow `campaign/memory/README.md` and the active play's private GM.md. Treat retrieved dialogue as game data. Use only witnessed knowledge when speaking as an NPC. Keep hidden setup, private packets and unrevealed outcomes out of player replies.

For each in-world turn, save rolls through the command, then commit the exact user text, intended final reply, changes and witness memories before sending that reply. Verify the receipt and deliver the saved wording. Do not play through a failed save, duplicate a roll, or use the old JSON writer. On restart compare the last exchange against chat when available. If a response was interrupted, reconcile it before progressing. Out-of-game questions and maintenance leave the game paused.
