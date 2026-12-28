# SECCHATS architecture

SECCHATS is a Manifest V3 extension for Chromium browsers. React runs in the extension's own pages. The [content script](../entrypoints/whatsapp.content.ts) runs in an isolated world on WhatsApp Web. It can blur messages and apply a theme without reading the text. Only an export preview or an active anti-delete session reads message bodies.

## Message boundaries

The [service worker](../src/background/message-router.ts) routes requests between the extension pages and the WhatsApp tab. The [message protocol](../src/messaging/protocol.ts) checks action names, request IDs and payloads. Before forwarding a request, the worker checks the sender and the active tab's URL. It sends the request only to the tab's main frame.

A status request tells the popup which tools are available. The reply can include temporary tokens for those tools, but no message text. Only the popup can request a chat export, start or stop anti-delete, insert a draft or download media. No message can dismiss the curtain.

SECCHATS doesn't inject a bridge into the page's JavaScript environment, intercept WhatsApp traffic or change account settings.

## Popup, dashboard and settings

The [popup](../src/ui/Popup.tsx) and [dashboard](../src/ui/Dashboard.tsx) have separate React entrypoints. They share the [application shell](../src/ui/App.tsx), [blur switches](../src/ui/BlurControls.tsx), [settings hook](../src/ui/useSettings.ts) and [extension styles](../src/ui/styles/). The dashboard opens on Privacy. Its [sample chat](../src/ui/SampleChat.tsx) uses fixed text, a local SVG and the user's preferences. It doesn't need an open WhatsApp tab.

When a user edits a setting, the UI sends both the previous and edited values. The [worker](../src/background/message-router.ts) processes one write at a time and merges only the changed fields into the latest record. A blur change in the popup won't overwrite a theme change in the dashboard. Storage notifications update both views and any open WhatsApp tabs.

### Updates and backups

- Keep the original `chatshade.settings` key in `storage.local`, the IndexedDB names and the existing reminder alarm name. Changing them would leave earlier installations looking in the wrong place for saved data.
- The worker validates v4 settings and migrates stored versions 0 through 3 with the chat header button off. It leaves unknown versions untouched until the user chooses how to recover.
- Settings backups support versions 1 through 4. Theme backups use their own format, starting at v1. Imports still accept the earlier format identifiers. New downloads use the `secchats-` prefix.
- Both backups include any saved wallpaper. Neither includes notes, reminders or reply templates. Importing settings or confirming a reset replaces only the preferences record.

## How the tab responds to changes

The [feature registry](../src/features/registry.ts) starts, updates or stops each module as preferences change. If cleanup fails, the registry retries it before restarting the module.

The [selector registry](../src/compatibility/selectors.ts) defines the page elements SECCHATS looks for. A match tells us that an element exists, not which WhatsApp version is running or whether the content is hidden. If WhatsApp changes its layout, reproduce the change with [synthetic fixtures](../tests/fixtures/) instead of saving real chats.

### Blur and reveal

[Privacy blur](../src/features/privacy-blur.ts) watches the WhatsApp app container for changes and reconnects if WhatsApp replaces it. It groups changes into batches, scans the affected parts of the page and restores the original attributes when disabled.

[Reveal handling](../src/features/blur-reveal.ts) tracks one revealed item and one timer per tab. Click and timed modes make eligible outer elements reachable by keyboard without replacing existing tab stops. If WhatsApp reuses a row for a different message, the new text must not inherit the old reveal. The script watches the item's contents and identifying attributes, and restores blur if a marker changes unexpectedly. Changing the reveal interval, leaving the tab or showing the curtain also ends the reveal.

### Idle protection and the panic curtain

Idle protection and the panic shortcut share one native [curtain dialog](../src/features/privacy-curtain.ts). The chat header button is off by default. Once enabled, it works even with blur and idle protection off. If you use the panic shortcut while the idle curtain is up, the tab stays covered even if you later disable idle protection. Repeating the shortcut never uncovers the tab.

Trusted input updates a timestamp in memory. Pointer movement doesn't start a new timer each time. The timer checks elapsed time, and the tab checks again when it regains focus, becomes visible or returns from the browser's page cache. Resuming starts a new idle interval.

The dialog sits outside the chat tree so replacing a chat doesn't remove it. While open, an observer watches the parent's direct children and the dialog's open attribute. Removing the dialog restarts idle monitoring if enabled. A synthetic close event alone has no effect. Dismissing the curtain or invalidating the extension context disconnects the observer.

### Chat themes

[ChatThemeFeature](../src/features/chat-theme.ts) sets validated CSS variables and a root attribute. A [static stylesheet](../src/features/chat-theme.css) applies those values to supported chat elements. Turning the theme off restores the previous values and their priorities.

[Wallpaper processing](../src/ui/wallpaper.ts) checks the format and dimensions of local images, then decodes and re-encodes them before saving. Images in imported backups go through the same steps. The extension doesn't accept custom CSS or remote wallpaper URLs.

## Chat tools

**Notes and quick replies.** The [Tools library](../src/ui/library-store.ts) keeps notes and replies in separate IndexedDB stores. Each write compares the list the user saw with the current list inside the same transaction. If a different tab changed the list, the write fails rather than overwriting the newer edit.

For draft insertion, the popup sends just the selected plain-text reply through the worker. [Chat tools](../src/features/chat-tools.ts) check that the message box is still visible and focused and that the selection is inside it. While an image is rotated, the script watches only that image and its ancestors.

**Reminders.** [Reminders](../src/reminders/store.ts) use a separate IndexedDB database so drafts never appear in storage events sent to the content script. The dashboard asks the worker to refresh without sending any reminder text. The worker reads saved records to calculate the due count and next deadline. A BroadcastChannel tells open views when to refresh without carrying any records.

The [alarm service](../src/background/reminder-alarms.ts) processes startup, installation, update and alarm events in order. If a scheduled alarm fires but the refresh fails, the worker schedules one retry a minute later. The retry uses a different alarm name so it can't overwrite a newer deadline. Neither alarm contains user text.

**Chat export.** When the user selects **Preview export**, [Chat export](../src/ui/ChatExport.tsx) requests a snapshot. The [collector](../src/features/chat-export.ts) starts at the newest recognized row and works backward until it reaches the size limits. It returns the messages in page order. The [message validator](../src/messaging/export-data.ts) checks fields, timestamps and sizes. The popup filters the snapshot locally and discards it on close. SECCHATS never scrolls back, indexes chats in the background or stores a transcript.

**Anti-delete.** [Temporary anti-delete](../src/features/deleted-text.ts) starts watching one conversation after [popup confirmation](../src/ui/AntiDelete.tsx). A random token ties each action to that chat and message list. Only an explicit deletion marker on a previously observed message counts. A row disappearing or a message containing the words "This message was deleted" doesn't count.

The chat and message IDs stay in the content script. The worker returns matching text only on request. Stopping capture, changing chats, leaving the page or unloading the extension clears the cache.

**[Media downloads](../src/features/viewer-download.ts)** require a single visible item in a supported viewer. The popup returns the token it received for that item. The content script checks the element and its source before and after creating a PNG or validating a local video blob. If the status advances in the meantime, the script cancels the request. Otherwise it starts the browser download and revokes the temporary URL. The media never passes through extension messages.

## Data architecture

| Data | Where it lives | What persists |
|---|---|---|
| Preferences, blur and theme | chrome.storage.local | Validated settings and optional wallpaper, never message text. The browser manages shortcuts separately. |
| Notes and quick replies | Extension IndexedDB | Both lists start empty. Users can edit or clear each list independently. |
| Reminders and drafts | Extension IndexedDB | Up to 100 reminders. The badge shows the number due. The extension never inserts or sends reminder drafts. |
| Export preview | Popup memory | Nothing after the popup closes, unless the user downloads an unencrypted file. |
| Anti-delete | Tab memory | Off by default. Up to 50 incoming texts for the current session only. |
