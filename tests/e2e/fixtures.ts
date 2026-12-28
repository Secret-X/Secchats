import type { BrowserContext, Page } from "@playwright/test";
import { chromium, expect, test as base } from "@playwright/test";
import path from "node:path";
import type { browser } from "wxt/browser";

declare const chrome: typeof browser;

export { expect };

const whatsappUrl = "https://web.whatsapp.com/";

class Extension {
  constructor(
    readonly context: BrowserContext,
    readonly origin: string,
  ) {}

  async openWhatsApp() {
    const page = await this.context.newPage();
    await page.goto(whatsappUrl);
    await expect(page.locator("#app")).toBeVisible();
    return page;
  }

  async openPage(name: "popup" | "options" = "options") {
    const page = await this.context.newPage();
    await page.goto(this.origin + "/" + name + ".html");
    await expect(page.getByRole("heading", { name: "SECCHATS", level: 1 })).toBeVisible();
    return page;
  }
}

export async function launchExtension(target: string, hasTouch = false, profile = "") {
  const extensionPath = path.resolve(".output", target);
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    hasTouch,
    args: ["--disable-extensions-except=" + extensionPath, "--load-extension=" + extensionPath],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const origin = "chrome-extension://" + new URL(worker.url()).host;
    await context.route(/^https?:\/\//, (route) =>
      route.request().url() === whatsappUrl
        ? route.fulfill({ path: "tests/fixtures/whatsapp.html", contentType: "text/html" })
        : route.abort(),
    );
    return new Extension(context, origin);
  } catch (error) {
    await context.close();
    throw error;
  }
}

export const test = base.extend<{ extension: Extension }>({
  extension: async ({ hasTouch }, use, testInfo) => {
    const extension = await launchExtension(testInfo.project.name, hasTouch);
    try {
      await use(extension);
    } finally {
      await extension.context.close();
    }
  },
});

export async function toggleSwitch(page: Page, name: string, checked: boolean) {
  const control = page.getByRole("switch", { name });
  await control.setChecked(checked);
  await expect(control).toBeChecked({ checked });
}

export async function enablePrivacy(options: Page) {
  await options.getByRole("button", { name: "Privacy", exact: true }).click();
  await toggleSwitch(options, "Enable privacy blur", true);
  await expect(options.getByText("Saved on this device.")).toBeVisible();
}

export async function enableTimedReveal(options: Page) {
  await enablePrivacy(options);
  await options.locator("#reveal-mode").selectOption("timed");
  const seconds = options.locator("#reveal-seconds");
  await expect(seconds).toHaveValue("5");
  await expect(options.getByText("Saved on this device.")).toBeVisible();
  return seconds;
}

export function requestActivePage(
  options: Page,
  type: "status.active-page" | "curtain.show" = "status.active-page",
) {
  return options.evaluate(
    (action) =>
      chrome.runtime.sendMessage({
        type: action,
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
      }),
    type,
  );
}
