# Test plan

Use invented messages and media in automated tests. Never commit real WhatsApp sessions, phone numbers, messages, contact lists, recordings, images, cookies or browser profiles.

## Manual release checklist

[Load the unpacked build](../README.md#try-the-local-build) of **v0.0.1** in Chrome Stable and Edge Stable. Run the checks separately in each browser. Use a test profile and only conversations and media you have permission to use. You can reuse an authorized session. Record Brave results separately if you try it.

In your copy of the checklist, note the date, browser version, WhatsApp Web version if shown, interface language and SECCHATS version or commit. Mark each result **Pass**, **Fail** or **Blocked**. Leave checks you haven't run blank.

If a button is missing, wait for the chat or viewer to load, then reopen the popup. Record which control is missing if it still doesn't appear. Mark a check as passed only after you see the expected result.

| Check | What to do and what to look for | Chrome | Edge |
|---|---|---|---|
| 01 · No chat | Open the popup with only the chat list visible. You shouldn't see options to export a chat, start anti-delete or download media. | | |
| 02 · Blur | Open a test chat with text and media. Turn on **Privacy blur** and try each of the five categories separately. Check the chat list and the conversation. The message box should stay readable. Reload the tab and note whether anything appears before blur starts. | | |
| 03 · Reveal | Leave **Privacy blur** and **Messages** on. Choose **On click or keyboard activation**. Tab to a blurred message, press Enter to reveal it and Escape to hide it. Set **Timed reveal** to 2 seconds. Click one message, then reveal another by keyboard. The first should blur immediately and the second after 2 seconds. Switch tabs during a reveal and check that the text is blurred when you return. | | |
| 04 · Curtain | Try **Hide chats now** and the assigned panic shortcut separately. Neither Escape nor moving the mouse should uncover the tab. Choose **Show chats** to resume. Set idle protection to 1 minute. Leave the tab untouched for a minute, then repeat with the tab in the background. The curtain should cover the chat in both cases. | | |
| 05 · Header | Turn off blur and enable **Chat header shortcut**. Try the eye button with the mouse and keyboard. It should cover the tab without opening contact details. Switch chats and try again. Turn off the shortcut and check that the usual header controls still work. | | |
| 06 · Anti-delete | With blur and idle protection off, open a test chat that already has incoming text. Choose **Anti-delete → Start for this chat**. Ask a consenting tester to send a harmless line. Keep it visible while they delete it for everyone. **View deleted text** should show the line in the popup without putting it back in the chat. | | |
| 07 · Clear | Choose **Stop and clear**, then start again. Previous results should be gone. Switch chats and check that capture stops. Start another session and reload the tab. That session should end too. Text from one chat must never appear in another. | | |
| 08 · Photos | Enlarge your own profile photo, open the popup and download it. Repeat with a test photo status. Open each PNG and check that it matches the photo you chose. The download buttons should be absent for ordinary chat thumbnails. | | |
| 09 · Video | Download a test video status. Play the MP4 or WebM and check that it matches your selection. Let a status advance while the popup stays open. The old button must not download the next item. Streaming-only video is unsupported. | | |
| 10 · Export | Preview a test chat, filter by direction and cancel. Check that no file was saved. Preview again and compare the TXT download with the preview. Downloading closes the dialog, so reopen it and apply the same filters for JSON. Check dates when available. Both files are unencrypted. | | |
| 11 · Appearance | Apply a preset, a wallpaper and a different bubble shape. Switch chats, then disable the theme. WhatsApp's original styling should return. Open a regular image in the viewer and rotate it four times. It should return to its original orientation. | | |
| 12 · Tools | Save a note and a quick reply. Click in an empty test message box, reopen SECCHATS, select the reply and choose **Insert draft**. The text should appear once without being sent. Clear the draft. Set a reminder and check the badge when it's due after a restart or sleep. Choose **Mark done**, then confirm with **Delete**. The reminder should disappear. | | |
| 13 · Settings | Export settings with a wallpaper, restore defaults and import the backup. The preferences and wallpaper should return. Notes and replies should survive the reset but stay out of the backup. Try importing a malformed file and check that your settings don't change. | | |

### If a check fails

Report the check number, versions, steps, expected result and what happened. Use invented examples. Don't share screenshots of real conversations, message IDs, QR codes, files or network logs.

### After the checks

Remove test drafts, downloads and saved items. If you linked a temporary profile, unlink only that session from your phone.

Before distributing a build, review the [privacy notice](../PRIVACY.md) and compare the manifest permissions with the previous build. Check for unexpected network destinations and review dependencies, licenses and notices. This build doesn't change account settings, keep persistent chat history or download models.

## Automated coverage

The [unit suite](../tests/unit/) checks validation, migrations, message routing and reminder scheduling. The [browser suite](../tests/e2e/) loads both production builds in Playwright Chromium using [synthetic data](../tests/fixtures/whatsapp.html). Neither suite needs a WhatsApp account. See [Development](../README.md#development) for setup.

## Acceptance rule

A passing fixture test tells you how the extension handled that sample page. A live check tells you what happened with the browser and WhatsApp Web versions you recorded. Neither guarantees account safety or compatibility with future versions.
