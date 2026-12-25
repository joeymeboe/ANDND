# Ask the DM · ANDND 0.50

This optional feature is for the desktop owner's own enrolled phone. Ordinary campaign choices still work without signing in. Keep ZeroTier connected for the game and updates.

## Connect once on the computer

1. In a desktop terminal, run the following from the project folder. This opens a temporary setup page on this computer.

   ```sh
   cd ~/Documents/ANDND
   node campaign/chatgpt-setup47.cjs sign-in
   ```

2. Select **Continue with ChatGPT**. Choose the account and workspace whose allowance you want ANDND to use. Approve plan use only on your own device. The connection is stored in the desktop keyring. The temporary callback page closes to new requests after sign-in. If it times out, run the command again.
3. When you see **Welcome to Ask the DM** or **Desktop connected**, open ANDND on the phone. In an active Death House scene with no decision awaiting confirmation, tap **Ask the DM**. Reopen the campaign screen if the connection status hasn't refreshed.
4. Type up to 400 characters under **Your question**. Tap **Send to ChatGPT** once. This shares the question and relevant visible facts and choices. Keep sensitive information out of your question. Typing alone keeps the draft on the phone. If the request fails, you can return to the draft or the game.

## Quick answers

Tap any of the four buttons under **Quick answers · No AI** for an immediate answer from the current game screen. These leave your draft alone and use no plan allowance. Typing the same words in the box and pressing Send uses ChatGPT.

ChatGPT can point to visible observations, suggest an available action or ask for clarification. The game asks you to confirm an action and its cost before acting. The game does not attach private notes, saves, portraits or a history of player dialogue.

## Usage and recovery

Desktop 50a uses GPT-6 Luna with low reasoning effort for typed questions. It verifies the complete reply against the visible facts and available choices before showing it. The [live emulator checks](../evidence/production/dm50-format/checks.md) used Android 0.50.

**ANDND’s local request limits are off by default.** Ask as many questions as your ChatGPT plan allows. [Manage usage in ChatGPT](https://chatgpt.com/settings/usage). The desktop records attempts for duplicate protection and recovery. This count cannot measure your remaining ChatGPT allowance. ANDND never switches to an API key or reads an existing chat transcript.

If the desktop cannot verify a reply, the notice explains what failed. The count shows attempts for this campaign. The app cannot determine how much of your ChatGPT plan was consumed. **Edit question** keeps your draft on this screen. **Check reply** only looks for the original response.

If a request is interrupted, reopen **Ask the DM** to check the same reply. A cancellation or lost response after dispatch may still count. No automatic generation retry occurs. If the decision changed, the reply is discarded. After a host restart a pending result may be unavailable. Use normal choices to keep playing.

From the project folder you can manage the connection with these commands.

| Command | Effect |
| --- | --- |
| `node campaign/chatgpt-setup47.cjs status` | Show local state, connection numbers and the local attempt count. No online check. |
| `node campaign/chatgpt-setup47.cjs limits on` | Restore local limits of three attempts per campaign and twelve per installation. Counts include past attempts. |
| `node campaign/chatgpt-setup47.cjs limits off` | Disable both local limits immediately, retaining history. |
| `node campaign/chatgpt-setup47.cjs sign-in` | Open the local setup page and use the selected connection, or register this computer on first use. |
| `node campaign/chatgpt-setup47.cjs sign-in 1` | Explicitly reauthorize saved connection 1. |
| `node campaign/chatgpt-setup47.cjs add` | Register another workspace you own. Select the intended workspace even if two have the same email. |
| `node campaign/chatgpt-setup47.cjs sign-out` | Disable the selected connection, request revocation and clear local tokens. ZeroTier and campaign data stay in place. Supply a connection number to disconnect another saved registration. |

The desktop uses a dedicated Secret Service entry per registration. Keep your keyring unlocked when asking a question. If remote revocation cannot be confirmed, disconnect ANDND in ChatGPT settings. Don't post callback URLs or credentials in chat. [Desktop administration](zero44.md) · [Implementation record](../design/production/chatgpt-plan.md)
