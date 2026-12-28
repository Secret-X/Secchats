# SECCHATS

**v0.0.1 · Initial preview** · [Release notes](./CHANGELOG.md) · [Manual checks](./docs/TEST_PLAN.md#manual-release-checklist) · [Privacy notice](./PRIVACY.md)

Sharing your screen? SECCHATS lets you blur names and previews in the WhatsApp Web chat list while you read a conversation. When you step away, you can cover the whole tab. The extension also includes chat themes, notes, reminders and saved replies.

SECCHATS is a free, MIT-licensed Manifest V3 extension for Chrome, Edge and compatible Chromium browsers. It's independent of WhatsApp and Meta. This preview isn't in the browser stores yet.

## Try the local build

Use a browser profile you control. You can try the blur settings on a sample chat without signing in.

1. Extract `secchats-0.0.1-chrome.zip` for Chrome or Brave, or `secchats-0.0.1-edge.zip` for Edge. Choose a folder you won't need to move. If you downloaded the source code, [build the extension](#development) first.
2. Open your browser's extensions page using the address in the table. Turn on **Developer mode** and select **Load unpacked**.
3. Choose the folder containing `manifest.json`. If you built from source, use the path in the last column. If you [already have SECCHATS installed](#updating-an-earlier-installation), reload that copy instead.
4. Pin SECCHATS to the toolbar and open **Settings → Privacy**. To try it on WhatsApp Web, open or refresh the tab and choose a non-sensitive conversation. You can open the popup with Alt+Shift+W if your browser assigned the shortcut.

| Browser | Extensions page | Folder built from source |
|---|---|---|
| Chrome | `chrome://extensions` | `.output/chrome-mv3` |
| Edge | `edge://extensions` | `.output/edge-mv3` |
| Brave | `brave://extensions` | `.output/chrome-mv3` |

Missing a button? Close the popup, open the chat or media viewer you want, then reopen the popup. If the button still doesn't appear, SECCHATS may not recognize that layout. The [manual checklist](./docs/TEST_PLAN.md#manual-release-checklist) describes what to expect.

## Visual privacy and settings

Blur, idle protection and the chat header button are off by default. You can turn each one on separately.

In the popup, turn on **Privacy blur** and choose what to hide: messages, chat previews, contact and group names, profile pictures or media. Under **Settings → Privacy**, set the blur strength from 2 to 20 px. You can reveal items on hover or focus, use one of the options below, or choose **Keep blurred**.

**Before sharing your screen, check the tab.** Messages can appear while the extension starts or if WhatsApp changes its layout. The popup lists categories it couldn't find. Blur and the curtain don't encrypt messages, prevent screenshots or lock your account.

| To do this | How |
|---|---|
| Reveal with the keyboard | Choose **On click or keyboard activation**. Tab to an eligible blurred item, then press Enter or Space. Press Escape or move focus away to conceal it. |
| Reveal one item briefly | Choose **Timed reveal** and set a duration from 1 to 60 seconds (default 5). Click or tap the item, or focus it and press Enter or Space. Press Escape to hide it early. It also blurs again if you leave the tab or WhatsApp reuses the row for another message. |
| Cover idle tabs | Turn on **Idle protection** and choose a delay from 1 to 60 minutes (default 5). Each tab counts its own idle time, including time in the background. |
| Hide chats from a conversation | Turn on **Privacy → Chat header shortcut**. In a supported chat header, select the crossed-out eye to cover that tab. |
| Hide the active tab immediately | Choose **Hide chats now** in the popup or use the panic shortcut (suggested: Alt+Shift+H). Check **Privacy** for the shortcut your browser assigned. This works even with blur and idle protection off. |
| Resume | Select **Show chats** on the curtain, or press Tab and then Enter. Repeating the shortcut, moving the mouse or pressing Escape cannot dismiss it. |

Anyone can uncover the tab with **Show chats** or by reloading it. Turning off idle protection removes an automatic curtain but leaves a manual one in place. If the browser suspends the tab, the timer can run late. SECCHATS checks the deadline again when you return.

## Account privacy

To change who can see your online status or read receipts, use WhatsApp's own settings. SECCHATS doesn't read or change them. You'll find instructions under **Privacy → Account privacy in WhatsApp**. See [WhatsApp’s privacy choices](https://faq.whatsapp.com/3307102709559968) and [read receipt exceptions](https://faq.whatsapp.com/665923838265756).

## Anti-delete for one chat

Anti-delete is off by default. Once you turn it on, SECCHATS can keep a temporary copy of incoming text. It can't prevent a deletion or recover a message that was already gone when you started.

1. Open a conversation and choose **Anti-delete → Start for this chat** in the popup. The option appears only when SECCHATS can identify the message list and match incoming messages by ID.
2. Keep the chat open. If someone deletes a message, choose **Anti-delete on → View deleted text**. You'll only see text if SECCHATS detected a deletion on the same message. It can miss changes.
3. Choose **Stop and clear** to erase the session. Switching chats, losing the message list or reloading the tab also clears it. Closing the popup doesn't stop capture.

The tab keeps up to 50 visible incoming messages in memory, including messages nobody deletes. Each can contain up to 2,000 characters. SECCHATS skips blurred text, quoted replies, media and messages it recognizes as temporary. Capture pauses while the tab is hidden or the curtain is up.

**Copy text** puts the results on your device clipboard. Clearing the session won't clear the clipboard.

## Save a status or profile photo

Open a photo or video status, or enlarge a profile photo (DP). Open SECCHATS while the item is on screen. If the extension can identify a single item, you'll see **Download status photo**, **Download status video** or **Download profile photo**. If the status advances, reopen the popup before downloading.

Photos save as PNG files up to 16 megapixels. For video, the browser must already have a local MP4 or WebM file of up to 32 MiB. SECCHATS can't save streams, photos blocked by cross-origin restrictions, view-once items or expired or deleted statuses. Downloads are unencrypted. Save only media you have permission to keep.

## Export chat text

**Exports can include blurred messages in plain text.** The file is unencrypted, so keep it private.

1. Open the conversation and choose **Export chat** in the popup. SECCHATS reads the text for export only when you select **Preview export**.
2. Keep both directions or select incoming or outgoing messages. If reliable timestamps are available, you can filter by local date. The filter includes both dates and skips messages without timestamps.
3. Expand **Show unblurred preview** to check the contents. Download TXT or JSON, or cancel to discard the preview.

The export covers up to 200 recent messages already on the page, including some outside the visible area. SECCHATS doesn't scroll back or fetch earlier history. It skips messages over 4,000 characters, attachments, quoted previews and items it recognizes as protected or deleted. The total limit is 100,000 characters.

## Appearance

Under **Appearance**, choose light, dark or system mode for the SECCHATS popup and settings. To style WhatsApp Web separately, turn on **Use chat theme** or choose Forest, Midnight or Clay. A preset changes the colors, font and bubble corners without touching your wallpaper, message size, layout or navigation.

You can use AMOLED black, pick an accent color and a local font, and set message text from 12 to 24 px. You can also adjust bubble corners, compact the chat list, style the scrollbar and hide Channels or Communities. **Reset chat theme** removes these changes and the wallpaper but keeps your blur settings.

Choose a wallpaper you're comfortable sharing with WhatsApp Web. The page can access it when you apply it. Both theme and settings backups include the image even when the theme is off.

- **Wallpaper:** Use a PNG, JPEG or WebP up to 5 MiB and 24 megapixels, with neither side longer than 8,192 pixels. SECCHATS resizes it in your browser and saves a WebP up to 96 KiB and 1,600 pixels on its longest side.
- **Backups:** In **Settings**, export your preferences, import a JSON backup or restore defaults. Importing a full backup replaces your privacy, appearance and chat theme preferences. Importing a theme changes only the chat theme. Both accept JSON files up to 144 KiB.

## Tools

**Reminders.** Enter a label, a future time in your time zone and an optional draft. Choose **Save reminder**. Pin SECCHATS to see how many reminders are due. The count may update late after sleep or a browser restart. Reminders don't trigger notifications, choose a chat or send a message.

In **Tools**, you can review a draft, edit the time, pause, resume or delete a reminder. **Mark done** asks you to confirm before removing both the reminder and its draft.

**Quick replies.** Save a name and plain text in **Tools**. Click in the WhatsApp message box, open SECCHATS, select a reply and choose **Insert draft**. SECCHATS never sends the reply. Check the recipient and wording before you send it. If the insertion fails, check the message box before trying again.

**Local notes.** Type your own chat label. SECCHATS doesn't look up contact names for notes or link them to a WhatsApp account.

**Rotate image.** Open a single image in a supported viewer and choose **Rotate image** in the popup. Each click turns the preview 90° clockwise. Four clicks return it to the original view. The image file stays unchanged.

Anyone using the same browser profile can read your notes, replies and reminders. SECCHATS stores them without encryption. Settings backups don't include them, and restoring defaults won't delete them. Manage them in **Tools**.

You can save up to 100 of each. Labels can have up to 60 characters, replies and drafts up to 1,000, and notes up to 4,000.

Suggested shortcuts are Alt+Shift+L for Tools and Alt+Shift+J for rotation. Check the assignments in Tools; your browser may leave shortcuts unassigned.

## Updating an earlier installation

The first public preview is v0.0.1. If your internal build has a higher version number, you'll need to update it manually.

**Don't uninstall your existing copy.** Use the same browser profile and replace the unpacked files in the original folder. Reload the extension, then refresh WhatsApp Web. A different folder can give the extension a new ID and separate storage. A settings backup won't bring back notes, replies or reminders.

## Development

Use Node.js 24 or 26 and pnpm 12.29.0. Run these commands from the folder containing `package.json`. After installing dependencies, run the build command for your browser:

    pnpm install --frozen-lockfile
    pnpm run build          # Chrome and Brave
    pnpm run build:edge     # Edge

To run the automated checks separately:

    pnpm exec playwright install --no-shell chromium
    pnpm run validate

Validation checks formatting, lint and TypeScript, then runs the unit tests and builds both targets. Playwright loads each build in Chromium using a temporary profile and synthetic pages. You don't need a WhatsApp account. See the [test plan](./docs/TEST_PLAN.md).

Use `pnpm dev` for development, `pnpm format` to format, and `pnpm run zip` and `pnpm run zip:edge` for local archives.

### Workspace layout

[Architecture](./docs/ARCHITECTURE.md) explains how the popup, service worker and WhatsApp tab exchange data.

| Path | Contents |
|---|---|
| [entrypoints](./entrypoints/) | WXT popup, dashboard, service worker and content script |
| [src](./src/) | Features, compatibility selectors, UI, settings, messaging and reminders |
| [public](./public/) | PNG icons used by the extension. The [editable logo](./src/ui/mark.svg) stays in the source tree. |
| [tests](./tests/) | Unit tests, Playwright suites and synthetic fixtures |
| [scripts](./scripts/) | Production package checks |
| [docs](./docs/) | Architecture and manual checks |
| `.output/` | Generated unpacked extensions and local ZIP files |

## Scope and privacy

The content script runs only on `https://web.whatsapp.com/*`. SECCHATS uses storage for preferences and alarms for reminders. It has no backend, analytics, ads or remote executable code. Read the [privacy notice](./PRIVACY.md) for what stays in the browser, what goes into downloads and how to clear it.

## Contributing

For bug reports, tell us which browser and extension versions you used, what you did, what happened and what you expected. Use fictional examples. If the extension exposed data or took an unintended action, follow the [private reporting instructions](./SECURITY.md).

Keep each change focused and explain any new permissions, dependencies or data flows. If you change how a feature works, add a regression test with synthetic data. Run `pnpm run validate` before submitting. Leave generated builds and real account data out of contributions.

## License

The original SECCHATS code is [MIT licensed](./LICENSE). See [third-party notices](./THIRD_PARTY_NOTICES.md).
