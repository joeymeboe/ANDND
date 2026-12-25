# Play Death House on Android

ANDND 0.54 uses the computer as game master over your private ZeroTier network. Leave the computer awake, signed in and connected to ZeroTier. The desktop service starts at login. The same ZeroTier connection delivers signed updates. No API key is needed.

## Start

1. If you are on 0.45 or later, open ANDND with ZeroTier connected. Tap **Update** when 0.54 is ready, then approve Android’s update prompt. You can also use **Updates → Check now**.
2. Keep ZeroTier on and open ANDND. Wait for **Desktop connected · ZeroTier**. No terminal, pairing code or shared folder is needed for gameplay.
3. Tap **Resume campaign** for an existing bookmark or **New campaign** for Death House. Earlier campaigns continue with their original rules.
4. Choose your class, origin, background, ability scores, equipment and class options. Tap **Review party → Edit companion** and give the two adventurers distinct names. Tap **Start campaign** to save the party on the desktop.

New campaigns can start with a **Tarocchi** or **Pugilist** in either party slot. A **Rogue** can choose **Mastermind** at level 3. Death House currently awards levels through 3. Campaigns started before 0.46 keep their original class options.

You can try the creator while the computer is unavailable. **Settings** controls text size and motion.

## Optional rules

Tap **Optional rules** from the new campaign screen, while editing a character, from **Your party**, or beside **Journal & belongings** during play. Choose the preferences you want and tap **Apply**. These choices are saved for later. None of them changes gameplay yet.

Before starting a campaign, you can save the party draft to keep its preferences on the phone. In play, **Apply** saves them on the desktop for that campaign, and both party members share them. Another campaign keeps its own choices. Existing saves and their progress remain available. Older campaigns start with the standard preferences until you select others.

**Back** discards changes you have not applied. **Reset preferences** changes the draft to the standard choices. Tap **Apply** to keep that reset. If a reply is interrupted, resume the campaign to read the saved choices. If the desktop cannot read preferences, reconnect and try again. While the game is waiting for a decision or combat is underway, finish that decision before applying preference changes.

## Optional Ask the DM

[Connect your ChatGPT plan on the desktop](chatgpt47.md). In an active scene, tap **Ask the DM**, type a question and tap **Send to ChatGPT**. All four **Quick answers** use only the visible game and leave any draft alone. The DM can point to visible facts or suggest an action. You decide whether to act.

## Updates after 0.45

Open ANDND with ZeroTier connected. When a newer build is available, it downloads automatically. Tap **Update** and approve Android’s prompt. The app checks again about every 90 seconds while open. You can also tap **Updates → Check now**. KDE Connect and a shared update folder are no longer needed.

## Play

Tap an exit or its numbered label to approach and cross. Use **Stop** to interrupt an approach. **Travel together** brings both characters. Switching control changes which discoveries you see. The minimap follows your own visits. Locations without measured positions show a trail. During an encounter the active character and available choices appear in the encounter panel. Open **Move** to see destinations when available.

**Journal & belongings** shows your selected adventurer's equipment, resources and discoveries. Review each adventurer's advancement separately when earned, through level 3. Some automatically granted features are inactive for this playtest. Each committed choice is saved on the desktop. **Save and leave** returns to Campaign. **Disconnect desktop** pauses the connection for this session. Tap **Reconnect desktop** or reopen the app to connect again.

## Reconnecting

If a reply is interrupted, the app checks the current saved decision after reconnecting. Use **Resume campaign** if it stays paused. Avoid submitting the move again. Check that both devices still show the same ZeroTier network and that the desktop is awake. The phone can use mobile data or Wi-Fi.

Keep app data intact. Clearing it or reinstalling removes the device credential and local bookmarks. Version 0.50 can resume retained bookmarks. The earlier KDE bookmark recovery screen below is unavailable on this connection. See [host administration](zero44.md) before changing devices.

## Legacy KDE recovery for versions through 0.43

- Choose **Resume campaign** and re-link when prompted. If a reply was interrupted, use **Resume campaign** before choosing anything again. It reads the current decision without resending your action.
- If the phone has lost its bookmark, use `python3 -B campaign/session-kde40.py --list` on the computer to see campaign numbers and decision counts. Start the host with `python3 -B campaign/session-kde40.py --recover 1`, substituting the desired number. On the phone, choose **Link desktop** and then **Restore desktop bookmark**. Only the selected bookmark is offered. The recovered bookmark can have a different number on a new phone.
- If the phone cannot read its bookmark list, link the desktop using the recovery command above. **Resume recovered campaign** opens the selected visit without replacing the damaged list.
- A **Save limit reached** notice preserves your journal at the last safe decision. A completed visit and a paused save are distinct. Keep that save for a future compatible continuation.

### Optional private backup

Run these from the project directory. Backups contain all plays in the journal and unrevealed information. They are unencrypted and stay under the owner's private directory. Keep them off the shared DM folder. The original source files and matching host revision are still needed.

```sh
node campaign/session-backup40.cjs backup private/phone-campaigns after-visit
```

To recover into a **new** directory and open that copy separately, stop the host and run

```sh
node campaign/session-backup40.cjs restore after-visit private/recovered-visit
python3 -B campaign/session-kde40.py --journal recovered-visit --list
python3 -B campaign/session-kde40.py --journal recovered-visit
```

Use a fresh label and destination for another backup or restore. Launching without `--journal` uses the original saves again. While playing a recovered copy, keep using its `--journal` option. If a bookmark is missing too, append `--recover 1` to the last command with the appropriate number.
