# SECCHATS privacy notice

SECCHATS v0.0.1 · Initial preview · 28 December 2026

SECCHATS runs in your browser. It doesn't send your chats, contacts, files or usage data to the developers. It has no backend, analytics or ads, and it doesn't load code from remote servers.

WhatsApp Web still communicates with WhatsApp as usual. The privacy help link opens WhatsApp's website.

## What the extension can access

SECCHATS can read and change pages on `https://web.whatsapp.com/*`. It checks the layout to find the chat header, the message box and the items you've chosen to blur.

Even with anti-delete off, SECCHATS may check message IDs and the source of the photo or video you're viewing to decide which buttons to show. Those IDs and media URLs stay in the tab. The popup gets temporary tokens for the available actions.

The extension uses the browser's storage permission to save your preferences and wallpaper locally. It uses alarms to check when reminders are due. The toolbar badge shows the count without the reminder text.

Blur and idle protection are off by default. If you turn on idle protection, the tab tracks when you last interacted with it without recording which keys you pressed. Blurred or covered content stays on the page, and anyone can dismiss the curtain. These controls don't change your online status, read receipts or account security.

## What stays in your browser profile

Anyone using your browser profile can access your saved preferences, wallpaper, notes, quick replies, reminders and drafts. They remain available after you restart the browser or switch WhatsApp accounts. SECCHATS doesn't encrypt them or keep separate records for each account.

WhatsApp Web can see a wallpaper when you apply it. When you choose **Insert draft**, WhatsApp can read or retain the text in the message box. SECCHATS never sends it. Deleting a saved reply won't remove text you've already inserted.

To clear saved data:

- Choose **Settings → Restore defaults** to reset preferences and remove the wallpaper. This won't delete anything in **Tools**.
- In **Tools**, delete notes or replies individually, or choose **Clear notes** or **Clear replies**.
- For each reminder, choose **Delete reminder** or **Mark done**, then confirm. This also removes its draft.

## What happens to chat content

### Anti-delete

When you choose **Start for this chat**, the tab begins keeping copies of incoming text in memory, including messages nobody deletes. It keeps up to 50 messages that were visible in the chat, each up to 2,000 characters. It skips blurred items, media, quoted replies and messages it recognizes as disappearing.

**View deleted text** shows a copy only if SECCHATS detected that WhatsApp marked the same message as deleted. Changes to the page layout can cause it to miss deletions.

Closing the popup leaves capture on. Hiding the tab or covering it with the curtain pauses capture but keeps the copies. To erase them, choose **Stop and clear**. If the button is missing, reload the tab. The session also ends when you close the tab or SECCHATS detects a chat switch or loses the message list.

### Chat export

When you choose **Preview export**, the popup receives up to 200 messages already on the page. The preview can include blurred text and messages outside the visible area. Where available, it shows the timestamp and whether you sent or received each message.

Filters apply after the popup receives the messages. Cancel or close the popup to discard the preview. SECCHATS doesn't save chat history in its database.

## Files and clipboard

Save only content you have permission to keep. The following copies live outside SECCHATS:

- Settings and theme backups include your saved wallpaper even when the theme is off. They leave out chats, notes, replies and reminders.
- Chat exports contain unblurred text. Status and profile downloads use the image you're viewing or a video the browser has already loaded. Your browser may keep a download history.
- **Copy text** puts deleted text on the system clipboard. Other apps may read it, and clipboard history or device sync may keep copies.

SECCHATS doesn't encrypt downloaded files. Even if you reset or uninstall the extension, you'll need to remove downloads, backups and clipboard copies separately in your browser or operating system.
