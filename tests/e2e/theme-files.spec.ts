import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import type { browser } from "wxt/browser";
import { SETTINGS_STORAGE_KEY } from "../../src/settings/schema";
import { createThemeBackup, DEFAULT_THEME } from "../../src/settings/theme";
import { expect, test } from "./fixtures";

declare const chrome: typeof browser;

async function downloadJson(options: Page, button: string, filename: string) {
  const downloading = options.waitForEvent("download");
  await options.getByRole("button", { name: button, exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(filename);
  const buffer = await readFile(await download.path());
  return { name: filename, mimeType: "application/json", buffer };
}

async function openMidnight(options: Page) {
  await options.getByRole("button", { name: "Appearance", exact: true }).click();
  await options.getByRole("button", { name: "Midnight" }).click();
  await expect(options.locator("#theme-enabled")).toBeChecked();
  await expect(options.locator("#theme-amoled")).toBeChecked();
  await expect(options.locator("#wallpaper-file")).toBeEnabled();
}

test("wallpaper is normalized, removable and restored from theme and settings backups", async ({
  extension,
}) => {
  const chat = (await extension.openWhatsApp()).locator("#main");
  const options = await extension.openPage();
  await openMidnight(options);
  const original = await chat.evaluate((node) => getComputedStyle(node).backgroundImage);
  const wallpaper = /data:image\/webp;base64,/;
  const upload = options.locator("#wallpaper-file");
  for (const format of ["jpeg", "webp", "png"]) {
    const mimeType = "image/" + format;
    const image = await options.evaluate((type) => {
      const canvas = document.createElement("canvas");
      canvas.width = 32;
      canvas.height = 16;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#28594e";
      context.fillRect(0, 0, 32, 16);
      return canvas.toDataURL(type).split(",")[1]!;
    }, mimeType);
    await upload.setInputFiles({
      name: "sample." + format,
      mimeType,
      buffer: Buffer.from(image, "base64"),
    });
    await expect(chat).toHaveCSS("background-image", wallpaper);
    if (format !== "png") {
      await options.getByRole("button", { name: "Remove wallpaper" }).click();
      await expect(chat).toHaveCSS("background-image", original);
    }
  }

  const theme = await downloadJson(options, "Export theme", "secchats-theme.json");
  expect(JSON.parse(theme.buffer.toString())).toMatchObject({
    format: "secchats-theme",
    version: 1,
    theme: { enabled: true, amoled: true, wallpaper: expect.stringMatching(wallpaper) },
  });
  await options.getByRole("button", { name: "Reset chat theme" }).click();
  await expect(chat).toHaveCSS("background-image", original);
  await options.locator("#theme-import").setInputFiles(theme);
  await expect(options.locator("#theme-amoled")).toBeChecked();
  await expect(chat).toHaveCSS("background-image", wallpaper);

  await options.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = await downloadJson(options, "Export", "secchats-settings.json");
  expect(JSON.parse(settings.buffer.toString())).toMatchObject({
    format: "secchats-settings",
    version: 4,
    settings: { schemaVersion: 4, theme: { wallpaper: expect.stringMatching(wallpaper) } },
  });
  await options.getByRole("button", { name: "Restore", exact: true }).click();
  await options.getByRole("dialog").getByRole("button", { name: "Restore defaults" }).click();
  await expect(chat).toHaveCSS("background-image", original);
  await options.locator("#settings-import").setInputFiles(settings);
  await expect(chat).toHaveCSS("background-image", wallpaper);
});

test("untrusted theme and image files leave preferences unchanged", async ({ extension }) => {
  const options = await extension.openPage();
  await openMidnight(options);
  const readSettings = () =>
    options.evaluate((key) => chrome.storage.local.get(key), SETTINGS_STORAGE_KEY);
  const saved = await readSettings();
  expect(saved).toMatchObject({ [SETTINGS_STORAGE_KEY]: { theme: { amoled: true } } });
  const remote = createThemeBackup(DEFAULT_THEME);
  const invalidTheme = {
    ...remote,
    theme: { ...remote.theme, wallpaper: "https://example.invalid/image.webp" },
  };
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
  for (const [name, mimeType, buffer] of [
    ["vector.svg", "image/svg+xml", svg],
    ["spoof.png", "image/png", svg],
    ["oversize.png", "image/png", Buffer.alloc(5 * 1024 * 1024 + 1)],
    ["remote.json", "application/json", Buffer.from(JSON.stringify(invalidTheme))],
    ["malformed.json", "application/json", Buffer.from("{")],
    ["oversize.json", "application/json", Buffer.alloc(144 * 1024 + 1)],
  ] as const) {
    await options.reload();
    const input = options.locator(name.endsWith(".json") ? "#theme-import" : "#wallpaper-file");
    await input.setInputFiles({ name, mimeType, buffer });
    await expect(options.getByRole("alert")).toBeVisible();
    expect(await readSettings()).toEqual(saved);
  }
});
