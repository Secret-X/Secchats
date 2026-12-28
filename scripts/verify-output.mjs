import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const target = process.argv[2];
assert.ok(["chrome-mv3", "edge-mv3"].includes(target), "Expected chrome-mv3 or edge-mv3");
const root = path.resolve(".output", target);
const project = JSON.parse(await readFile("package.json", "utf8"));
const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
const matches = ["https://web.whatsapp.com/*"];

assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, project.name.toUpperCase());
assert.equal(manifest.version, project.version);
assert.deepEqual([...manifest.permissions].sort(), ["alarms", "storage"]);
assert.deepEqual(manifest.host_permissions, matches);
for (const key of [
  "optional_permissions",
  "optional_host_permissions",
  "web_accessible_resources",
  "externally_connectable",
  "sandbox",
  "update_url",
]) {
  assert.ok(!(key in manifest), "Unexpected manifest key: " + key);
}
assert.deepEqual(manifest.background, { service_worker: "background.js" });
assert.deepEqual(manifest.content_scripts, [
  {
    matches,
    run_at: "document_idle",
    css: ["content-scripts/whatsapp.css"],
    js: ["content-scripts/whatsapp.js"],
  },
]);
assert.deepEqual(manifest.options_ui, { page: "options.html", open_in_tab: true });
assert.equal(manifest.action.default_popup, "popup.html");
assert.deepEqual(Object.keys(manifest.commands).sort(), [
  "_execute_action",
  "open-tools",
  "panic-curtain",
  "rotate-image",
]);
assert.equal(manifest.commands["panic-curtain"].suggested_key.default, "Alt+Shift+H");
assert.deepEqual(Object.keys(manifest.icons).sort(), ["128", "16", "32", "48"]);
assert.deepEqual(Object.keys(manifest.action.default_icon).sort(), ["16", "32", "48"]);
assert.deepEqual(Object.keys(manifest.content_security_policy), ["extension_pages"]);
const csp = manifest.content_security_policy.extension_pages
  .split(";")
  .map((directive) => directive.trim().replace(/\s+/g, " "))
  .filter(Boolean);
assert.deepEqual(csp.sort(), [
  "base-uri 'none'",
  "connect-src 'none'",
  "default-src 'self'",
  "form-action 'none'",
  "frame-src 'none'",
  "img-src 'self' data:",
  "object-src 'none'",
  "script-src 'self'",
]);

const expected = new Set([
  "manifest.json",
  "background.js",
  "options.html",
  "popup.html",
  "content-scripts/whatsapp.css",
  "content-scripts/whatsapp.js",
  "LICENSE",
  "THIRD_PARTY_NOTICES.md",
  ...Object.values(manifest.icons).map((icon) => icon.replace(/^\//, "")),
]);
const files = await readdir(root, { recursive: true, withFileTypes: true });
let bytes = 0;
let count = 0;
for (const file of files) {
  if (file.isDirectory()) continue;
  const absolute = path.join(file.parentPath, file.name);
  const name = path.relative(root, absolute).split(path.sep).join("/");
  assert.ok(
    file.isFile() &&
      (expected.delete(name) || /^(?:chunks\/[\w-]+\.js|assets\/[\w-]+\.css)$/.test(name)),
    "Unexpected file: " + name,
  );
  const content = await readFile(absolute);
  bytes += content.length;
  count++;
  if (name === "LICENSE" || name === "THIRD_PARTY_NOTICES.md") {
    assert.ok(content.equals(await readFile(name)), "Notice mismatch: " + name);
  }
  if (name.endsWith(".js")) {
    // Check executable/network operations, not inert documentation and namespace strings.
    const unsafe =
      /\b(?:eval|fetch|sendBeacon|WebSocket|EventSource|XMLHttpRequest|Function|importScripts)\s*\(|\bimport\s*\(\s*["'`]https?:/;
    // Allow only the local blob read used to validate a status video before download.
    const source = content.toString();
    const localVideo =
      /\bfetch\([`'"]blob:https:\/\/web\.whatsapp\.com\/[`'"]\+[\w$]+,\{redirect:[`'"]error[`'"]\}\)/;
    const match = unsafe.exec(
      name === "content-scripts/whatsapp.js" ? source.replace(localVideo, "") : source,
    );
    assert.ok(!match, "Unexpected operation in " + name + ": " + match?.[0]);
  } else if (/\.(html|css)$/.test(name)) {
    assert.ok(
      !/(?:https?:)?\/\/|@import\b|<script\b(?![^>]*\bsrc=)/i.test(content.toString()),
      "Unexpected resource in " + name,
    );
  }
}
assert.equal(expected.size, 0, "Missing files: " + [...expected].join(", "));
assert.ok(bytes < 512 * 1024, "Extension exceeds 512 KiB");
process.stdout.write(
  target +
    ": " +
    count +
    " files, " +
    bytes +
    " uncompressed bytes; MV3 permissions, policy and assets verified.\n",
);
