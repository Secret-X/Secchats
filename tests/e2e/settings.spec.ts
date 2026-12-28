import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import type { browser } from "wxt/browser";
import {
  createSettingsBackup,
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
} from "../../src/settings/schema";

import { test, expect, toggleSwitch } from "./fixtures";

declare const chrome: typeof browser;

async function exportSettings(options: Page) {
  const downloading = options.waitForEvent("download");
  await options.getByRole("button", { name: "Export", exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("secchats-settings.json");
  return readFile(await download.path());
}

test("legacy v3 backups import without touching unrelated data and re-export as SECCHATS", async ({
  extension,
}) => {
  const options = await extension.openPage();
  await options.getByRole("button", { name: "Settings", exact: true }).click();
  await options.evaluate(() => chrome.storage.local.set({ unrelated: "preserve me" }));
  const settings = {
    ...DEFAULT_SETTINGS,
    privacy: { ...DEFAULT_SETTINGS.privacy, enabled: true, blurStrength: 13 },
    theme: { ...DEFAULT_SETTINGS.theme, enabled: true, amoled: true },
  };
  await options.locator("#settings-import").setInputFiles({
    name: "chatshade-settings.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "chatshade-settings",
        version: 3,
        settings: {
          ...settings,
          schemaVersion: 3,
          privacy: { ...settings.privacy, headerButton: undefined },
        },
      }),
    ),
  });
  await expect(options.getByText("Settings imported.")).toBeVisible();
  const bytes = await exportSettings(options);
  expect(JSON.parse(bytes.toString())).toEqual(createSettingsBackup(settings));
  expect(await options.evaluate(() => chrome.storage.local.get(null))).toEqual({
    [SETTINGS_STORAGE_KEY]: settings,
    unrelated: "preserve me",
  });
});

test("account privacy is an instruction guide, not an account control", async ({ extension }) => {
  const options = await extension.openPage();
  await options.getByRole("button", { name: "Privacy", exact: true }).click();
  const guide = options.locator("details.account-guide");
  await guide.locator("summary").press("Enter");
  await expect(guide.getByText("Last seen and online", { exact: true })).toBeVisible();
  await expect(guide.getByText("Read receipts", { exact: true })).toBeVisible();
  await expect(guide.locator("input,select,button")).toHaveCount(0);
  await expect(guide.getByRole("link")).toHaveAttribute("href", /^https:\/\/faq\.whatsapp\.com\//);
});

test("the dashboard preview follows the selected categories and strength without a WhatsApp tab", async ({
  extension,
}) => {
  const options = await extension.openPage();
  const sample = options.getByRole("figure");
  const message = sample.getByText("Found our route.");
  const preview = sample.getByText("See you at the trailhead!");
  await expect(message).toHaveCSS("filter", "none");
  await toggleSwitch(options, "Privacy blur", true);
  await expect(message).toHaveCSS("filter", "blur(6px)");
  await toggleSwitch(options, "Chat previews", false);
  await expect(preview).toHaveCSS("filter", "none");
  await expect(options.getByRole("button", { name: "Privacy", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await options.getByRole("slider", { name: "Blur strength" }).press("ArrowRight");
  await expect(message).toHaveCSS("filter", "blur(7px)");
  await toggleSwitch(options, "Messages", false);
  await expect(sample.getByText("Blur off")).toBeVisible();
  await toggleSwitch(options, "Media", true);
  await expect(sample.locator("svg")).toHaveCSS("filter", "blur(7px)");
  await options.setViewportSize({ width: 320, height: 720 });
  expect(await options.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    320,
  );
});

test("popup and dashboard synchronize appearance and privacy changes", async ({ extension }) => {
  const options = await extension.openPage();
  const popup = await extension.openPage("popup");
  await popup.emulateMedia({ colorScheme: "light" });
  await options.getByRole("button", { name: "Appearance" }).click();
  await options.getByLabel("Dark", { exact: true }).click();
  await expect(popup.locator("html")).toHaveAttribute("data-theme", "dark");
  await options.getByLabel("System", { exact: true }).click();
  await expect(popup.locator("html")).toHaveAttribute("data-theme", "light");
  await popup.emulateMedia({ colorScheme: "dark" });
  await expect(popup.locator("html")).toHaveAttribute("data-theme", "dark");
  await options.getByRole("button", { name: "Privacy", exact: true }).click();
  await toggleSwitch(popup, "Privacy blur", true);
  for (const name of ["Contact and group names", "Profile pictures", "Media"]) {
    await toggleSwitch(popup, name, true);
    await expect(options.getByRole("switch", { name })).toBeChecked();
  }
  await expect(options.getByRole("switch", { name: "Enable privacy blur" })).toBeChecked();
  await toggleSwitch(options, "Chat previews", false);
  await expect(popup.getByRole("switch", { name: "Chat previews" })).not.toBeChecked();
});

test("settings export round-trips; cancel and invalid imports keep the existing choice", async ({
  extension,
}) => {
  const options = await extension.openPage();
  await options.emulateMedia({ colorScheme: "light" });
  await options.getByRole("button", { name: "Appearance" }).click();
  await options.getByLabel("Dark", { exact: true }).click();
  await expect(options.getByText("Saved on this device.")).toBeVisible();
  await options.getByRole("button", { name: "Settings", exact: true }).click();
  const bytes = await exportSettings(options);
  expect(JSON.parse(bytes.toString())).toEqual(
    createSettingsBackup({ ...DEFAULT_SETTINGS, appearance: { mode: "dark" } }),
  );

  const restore = options.getByRole("button", { name: "Restore", exact: true });
  await restore.click();
  await options.getByRole("button", { name: "Cancel" }).click();
  await expect(options.getByRole("dialog")).not.toBeVisible();
  const input = options.locator("#settings-import");
  for (const [mimeType, buffer, expected] of [
    ["text/plain", bytes, /JSON format/i],
    ["application/json", Buffer.alloc(144 * 1024 + 1), /too large/i],
    ["application/json", Buffer.from("{"), /invalid/i],
    ["application/json", Buffer.from('{"version":1,"history":[]}'), /invalid/i],
  ] as const) {
    await input.setInputFiles({ name: "settings.json", mimeType, buffer });
    await expect(options.getByRole("alert")).toHaveText(expected);
  }
  await options.reload();
  await expect(options.locator("html")).toHaveAttribute("data-theme", "dark");
  await restore.click();
  await options.getByRole("dialog").getByRole("button", { name: "Restore defaults" }).click();
  await expect(options.locator("html")).toHaveAttribute("data-theme", "light");
  await input.setInputFiles({ name: "settings.json", mimeType: "application/json", buffer: bytes });
  await expect(options.getByText("Settings imported.")).toBeVisible();
  await expect(options.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("an unsupported stored version survives until an explicit reset", async ({ extension }) => {
  const options = await extension.openPage();
  await expect(options.getByRole("navigation")).toBeVisible();
  await options.evaluate(
    (key) => chrome.storage.local.set({ [key]: { schemaVersion: 99 }, unrelated: true }),
    SETTINGS_STORAGE_KEY,
  );
  await options.reload();
  await expect(options.getByRole("alert")).toContainText("cannot read");
  await options.getByRole("button", { name: "Restore defaults" }).click();
  const readStorage = () => options.evaluate(() => chrome.storage.local.get(null));
  expect(await readStorage()).toEqual({
    [SETTINGS_STORAGE_KEY]: { schemaVersion: 99 },
    unrelated: true,
  });
  await options.getByRole("dialog").getByRole("button", { name: "Restore defaults" }).click();
  await expect(options.getByRole("navigation")).toBeVisible();
  expect(await readStorage()).toEqual({
    [SETTINGS_STORAGE_KEY]: DEFAULT_SETTINGS,
    unrelated: true,
  });
});

test("the popup opens the dashboard without account or sending controls", async ({ extension }) => {
  const popup = await extension.openPage("popup");
  const opened = extension.context.waitForEvent("page");
  await popup.getByRole("button", { name: "Open full settings" }).click();
  const options = await opened;
  await expect(options).toHaveURL(extension.origin + "/options.html");
  await expect(options.getByRole("button", { name: "Privacy" })).toBeVisible();
  await expect(options.getByRole("button", { name: "Appearance" })).toBeVisible();
  await expect(options.getByRole("button", { name: "Settings" })).toBeVisible();
  await expect(options.getByRole("switch", { name: /read receipts|online status/i })).toHaveCount(
    0,
  );
  await expect(options.getByText(/send message/i)).toHaveCount(0);
});
