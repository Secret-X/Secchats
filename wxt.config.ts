import path from "node:path";
import { defineConfig } from "wxt";

export default defineConfig({
  manifestVersion: 3,
  modules: ["@wxt-dev/module-react"],
  vite: () => ({
    build: { modulePreload: false },
  }),
  hooks: {
    "build:publicAssets": (wxt, files) => {
      for (const relativeDest of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) {
        files.push({ relativeDest, absoluteSrc: path.resolve(wxt.config.root, relativeDest) });
      }
    },
  },
  manifest: ({ mode }) => ({
    ...(mode === "production" && {
      content_security_policy: {
        extension_pages:
          "default-src 'self'; img-src 'self' data:; script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'",
      },
    }),
    name: "SECCHATS",
    description: "Visual privacy, chat themes, local drafts and reminders for WhatsApp Web.",
    permissions: ["storage", "alarms"],
    host_permissions: ["https://web.whatsapp.com/*"],
    icons: {
      16: "/icon-16.png",
      32: "/icon-32.png",
      48: "/icon-48.png",
      128: "/icon-128.png",
    },
    action: {
      default_title: "Open SECCHATS",
      default_icon: {
        16: "/icon-16.png",
        32: "/icon-32.png",
        48: "/icon-48.png",
      },
    },
    commands: {
      _execute_action: {
        suggested_key: { default: "Alt+Shift+W" },
        description: "Open SECCHATS privacy controls",
      },
      "open-tools": {
        suggested_key: { default: "Alt+Shift+L" },
        description: "Open SECCHATS notes and quick replies",
      },
      "rotate-image": {
        suggested_key: { default: "Alt+Shift+J" },
        description: "Rotate the image in the active WhatsApp viewer",
      },
      "panic-curtain": {
        suggested_key: { default: "Alt+Shift+H" },
        description: "Cover the active WhatsApp Web tab",
      },
    },
  }),
});
