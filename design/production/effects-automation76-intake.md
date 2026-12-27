# Spell rules · Batch 01 · Source intake

**Project effects-automation76 · Task 2.1.1 · Builder · Revision 1**

Build a working, standalone component that answers a basic question for an offline tabletop RPG. When a player chooses a spell, which exact published rule are they allowed to use? A spell with the same name in another edition can have different effects. Guessing can change the outcome of a turn.

The deliverable is running software, its tests and a handoff. This file contains the entire assignment. Choose the design and implementation yourself.

## 1. Start in isolation

Use a fresh hosted Codex session in an empty, isolated workspace. Use only this document, standard development tools, your own work from this session and original fictional material you create here. **Local AI models are prohibited**, including for planning, verification, diagnostics and retries. Ordinary local programs and tests are allowed.

Before writing code, record what establishes the session and workspace boundary, the starting files and the sources of any inputs. The main project, Git history, other chats, saved memories, prior attempts, connected storage, external search and hidden evaluation material must be unavailable. A new branch or a promise to ignore accessible files is insufficient. Do not probe for secrets. If the boundary is missing or prior material reaches you, stop and report the specific gap without reproducing the material.

Work offline with standard tools already present. Use no external services, downloaded dependencies, player data or real publication text. Keep the work self-contained and separate from any game. Do not push, deploy, change account settings, grant access or delegate.

## 2. Build the intake and lookup component

- Accept a collection of source texts with editions, supplements, permission information and rule identities. Define and document the smallest practical input contract. Distinguish facts supplied by the owner from what the component derives automatically.
- Produce a usable index from the supplied material. Let a caller resolve a rule by its primary name or a permitted alternative in the requested edition. Preserve distinct rules and sources even when their wording is similar.
- For a successful lookup, identify the exact rule, supporting publication, edition and passage in the unmodified original. A second person must be able to use the returned reference to recover the precise text. Define how you measure positions.
- Explain any failure in terms a caller can act on. Missing authority, ambiguous or duplicated names, inconsistent editions and invalid references must not silently choose a result. Isolate the affected material so unrelated valid entries still work.
- Make repeated use deterministic and offline. An unfamiliar publication following your contract must work without source edits, one-off handlers, manual corrections by the caller or further model calls.

Limit the work to identifying authorized source material. Spell interpretation, casting, combat, presentation, production integration and independent acceptance belong to other assignments.

## 3. Demonstrate it

Create your own short fictional publications and development tests. Demonstrate an ordinary lookup, a dispute over identity or permissions, and continued access to unrelated material. Include a fresh collection added after the first implementation. Show how someone else can verify the source references and reproduce successes and refusals with one offline command from a clean directory.

Run the checks. Keep the first result, any failures and the final result distinct. Correct general defects and rerun affected checks. If a particular rule is undecidable, report the missing fact and continue independent work. Never change test expectations just to obtain a pass.

## 4. Return one package

Return the source files, original examples, tests and a short README together as a downloadable archive or individual files. Exclude version history, environments, caches, binaries, credentials and machine-specific data.

Include the exact command, runtime requirements, what actually passed, unsupported cases and the boundary observations from step 1. List files with their SHA-256 digests. Record manual decisions, retries, available usage measurements and one brief automation observation. Mark missing measurements unavailable. State what adding another publication would require from a person.

Return the package to the requester for independent review. Do not self-approve, run unseen evaluations, expand to another task or claim that game integration is complete.
