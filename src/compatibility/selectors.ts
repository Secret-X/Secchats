// Synthetic coverage: tests/fixtures/whatsapp.html. These are not version guarantees.
const messageList = '[data-testid="conversation-panel-messages"]';
const messageText = '.selectable-text, [data-testid="selectable-text"]';
export const COPYABLE_TEXT = ".copyable-text";

export const SELECTOR_REGISTRY = {
  app: "#app",
  chatList: "#pane-side",
  // A copyable wrapper may also contain controls or media. Only mask it directly if it is a leaf.
  messages: `#main :is(${messageText}, ${messageList} ${COPYABLE_TEXT}:not(:has(*))):not(footer *, [contenteditable="true"], [contenteditable="true"] *)`,
  previews: '#pane-side :is([data-testid="cell-frame-secondary"], [data-testid="last-msg-status"])',
  names:
    '#pane-side :is([data-testid="cell-frame-title"], [data-testid="cell-frame-label"]), #main header [data-testid="conversation-info-header-chat-title"]',
  avatars:
    '#pane-side :is([role="row"], [role="listitem"]) img:not([data-testid="cell-frame-secondary"] *, [data-testid="cell-frame-title"] *)',
  media:
    '#main :is([data-animate-media-viewer] img, [data-animate-media-viewer] video, [data-testid="sticker"], [data-testid="media-url-provider"])',
} as const;

export const CHAT_SELECTORS = {
  chat: "#app #main",
  header: ":scope > header",
  interactive: 'button, a[href], [role="button"], [contenteditable="true"]',
} as const;

// Tool availability is checked only on demand, separately from passive blur targets.
export const TOOL_SELECTORS = {
  modal: ':modal, [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]',
  composer: '#app #main footer [contenteditable="true"]:is([role="textbox"], :not([role]))',
  notComposer:
    '[role="search"], [role="searchbox"], [data-testid*="search" i], [aria-readonly="true"]',
  viewer: '#app :is([data-animate-media-viewer], [data-testid="media-viewer"])',
  inlineMedia: 'header, footer, .message-in, .message-out, [data-testid="msg-container"]',
  viewOnce:
    '[data-view-once], [data-testid*="view-once" i], [data-icon*="view-once" i], [data-testid*="viewonce" i]',
  hidden: '[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"]',
} as const;

const temporaryMessage = [
  TOOL_SELECTORS.viewOnce,
  "[data-ephemeral], [data-disappearing]",
  ...["viewonce", "disappearing", "ephemeral"].map(
    (marker) => `[data-icon*="${marker}" i], [data-testid*="${marker}" i]`,
  ),
].join(",");

// Export and opt-in deleted text share the same row exclusions and text markers.
export const EXPORT_SELECTORS = {
  chat: CHAT_SELECTORS.chat,
  list: messageList,
  bubble: '.message-in, .message-out, [data-testid="msg-container"]',
  incoming: ".message-in",
  outgoing: ".message-out",
  datedContainer: '[data-testid="msg-container"][data-timestamp]',
  text: messageText,
  fallback: COPYABLE_TEXT,
  protected: [
    temporaryMessage,
    "[data-deleted]",
    ...["revoked", "deleted", "recalled"].map(
      (marker) => `[data-icon*="${marker}" i], [data-testid*="${marker}" i]`,
    ),
  ].join(","),
  excluded: [
    TOOL_SELECTORS.hidden,
    TOOL_SELECTORS.viewer,
    'header, footer, nav, aside, dialog, [role="dialog"], [role="toolbar"], [role="button"]',
    'button, input, textarea, select, [contenteditable="true"], [role="textbox"]',
    "script, style, time, blockquote, img, video, audio, canvas, [data-icon]",
    ".quoted-message, .message-time, .message-author, [data-quoted-message]",
    ...[
      "quoted",
      "msg-meta",
      "timestamp",
      "msg-time",
      "author",
      "sender",
      "metadata",
      "contact",
      "media-url-provider",
      "link-preview",
      "system-message",
      "reaction",
    ].map((marker) => `[data-testid*="${marker}" i]`),
  ].join(","),
} as const;

export const DELETION_SELECTORS = {
  row: ".message-in, .message-out",
  identity: "[data-id]",
  container: '[data-testid="msg-container"][data-id]',
  revoked: [
    '[data-deleted="true"], [data-testid="msg-revoked"], [data-testid="recalled"]',
    '[data-icon="recalled"], [data-icon="revoked"], [data-icon="msg-revoked"]',
  ].join(","),
  skip: [
    temporaryMessage,
    "img, video, audio, canvas, [data-secchats-target], blockquote, [data-quoted-message]",
    '.quoted-message, [data-testid*="quoted" i], [data-testid="media-url-provider"]',
  ].join(","),
} as const;

// Blur class matches depend only on classes on the target itself.
export const SELECTOR_ATTRIBUTES = [
  "class",
  "contenteditable",
  "data-animate-media-viewer",
  "data-testid",
  "id",
  "role",
];

export type Capabilities = Record<keyof typeof SELECTOR_REGISTRY, boolean>;

export function detectCapabilities(root: Document): Capabilities {
  const app = root.querySelector(SELECTOR_REGISTRY.app);
  return Object.fromEntries(
    Object.entries(SELECTOR_REGISTRY).map(([key, selector]) => [
      key,
      key === "app" ? !!app : !!app?.querySelector(selector),
    ]),
  ) as Capabilities;
}

export const DOWNLOAD_SELECTORS = {
  status:
    '[data-animate-status-viewer], [data-testid="status-viewer"], [data-testid="status-video"]',
  profile:
    '[data-animate-profile-picture-viewer], [data-testid="profile-picture-viewer"], [data-testid="profile-photo-viewer"]',
  excluded:
    'header, footer, aside, nav, button, [role="button"], #pane-side, .message-in, .message-out, [data-testid="msg-container"], [data-testid*="avatar" i], [data-testid*="thumbnail" i], [data-testid*="status-list" i]',
} as const;
