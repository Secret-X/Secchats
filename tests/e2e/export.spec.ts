import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import type { browser } from "wxt/browser";
import { expect, requestActivePage, test } from "./fixtures";

declare const chrome: typeof browser;

async function preview(popup: Page) {
  await popup.getByRole("button", { name: "Export chat text" }).click();
  const dialog = popup.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: /^Download/ }).and(dialog.locator(":enabled")),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Preview export" }).click();
  await expect(dialog.getByRole("button", { name: "Download JSON" })).toBeEnabled();
  return dialog;
}

async function download(popup: Page, format: "JSON" | "TXT") {
  const downloading = popup.waitForEvent("download");
  await popup.getByRole("button", { name: "Download " + format }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("secchats-chat." + format.toLowerCase());
  await expect(popup.getByRole("dialog")).not.toBeVisible();
  return readFile(await file.path(), "utf8");
}

test("export needs an open conversation, not just the app or chat list", async ({ extension }) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  const exportButton = popup.getByRole("button", { name: "Export chat text" });
  const checkPopup = async (expected: boolean) => {
    await popup.goto(extension.origin + "/popup.html");
    await expect(popup.getByRole("button", { name: "Hide chats now" })).toBeVisible();
    await expect(exportButton).toHaveCount(expected ? 1 : 0);
  };
  await chat.locator("#main").evaluate((node) => node.setAttribute("hidden", ""));
  await checkPopup(false);
  await chat.locator("#main").evaluate((node) => node.removeAttribute("hidden"));
  await chat.locator(".message-out").evaluate((node) => node.remove());
  await checkPopup(true);
  await chat.locator("#main").evaluate((node) => node.remove());
  await checkPopup(false);
  await chat.locator("#pane-side").evaluate((node) => node.remove());
  await checkPopup(false);
});

test("chat export preserves repeated messages but omits quoted, hidden and unrelated text", async ({
  extension,
}) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await chat.bringToFront();
  await chat.locator(".message-in").evaluate((row) => {
    const hidden = row.cloneNode(true) as HTMLElement;
    hidden.hidden = true;
    hidden.firstElementChild!.textContent = "Hidden text";
    row.after(row.cloneNode(true), hidden);
    for (const marker of ["data-view-once", "data-disappearing", "data-deleted"]) {
      const skipped = row.cloneNode(true) as HTMLElement;
      skipped.setAttribute(marker, "true");
      skipped.firstElementChild!.textContent = "Omitted";
      row.after(skipped);
    }
    const quote = document.createElement("span");
    quote.dataset.testid = "quoted-message";
    quote.textContent = "Quoted text";
    row.querySelector(".copyable-text")!.prepend(quote);
  });
  await popup.goto(extension.origin + "/popup.html");
  await preview(popup);
  const data = await download(popup, "JSON");
  expect(JSON.parse(data)).toMatchObject({
    format: "secchats-chat",
    version: 1,
    messages: [
      { direction: "outgoing", text: "A synthetic private message." },
      { direction: "incoming", text: "Synthetic reply" },
      { direction: "incoming", text: "Synthetic reply" },
    ],
  });
  expect(data).not.toMatch(
    /Hidden text|Quoted text|Fixture contact|Synthetic draft|private preview/,
  );
  const stored = await popup.evaluate(() => chrome.storage.local.get(null));
  expect(JSON.stringify(stored)).not.toMatch(/Synthetic reply|synthetic private message/);
});

test("TXT filters combine direction with an inclusive local day, excluding undated messages", async ({
  extension,
}) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await chat.bringToFront();
  await chat.locator('[data-testid="conversation-panel-messages"]').evaluate((panel) => {
    const incoming = panel.querySelector<HTMLElement>(".message-in")!;
    const outgoing = panel.querySelector<HTMLElement>(".message-out")!;
    for (const [day, text] of [
      [4, "Keep this row"],
      [5, "Outside range"],
    ] as const) {
      const extra = incoming.cloneNode(true) as HTMLElement;
      extra.dataset.timestamp = String(new Date(2025, 8, day, 12).getTime() / 1000);
      extra.firstElementChild!.textContent = text;
      panel.append(extra);
    }
    outgoing.dataset.timestamp = String(new Date(2025, 8, 4, 12).getTime() / 1000);
  });
  await popup.goto(extension.origin + "/popup.html");
  const dialog = await preview(popup);
  await dialog.locator("#export-direction").selectOption("incoming");
  await dialog.locator("#export-from").fill("2025-09-04");
  await dialog.locator("#export-to").fill("2025-09-04");
  const text = await download(popup, "TXT");
  expect(text).toContain("Keep this row");
  expect(text).not.toMatch(/Outside range|Synthetic reply|synthetic private message/);
});

test("export keeps the latest 200 rendered rows and is unavailable when covered or missing the app", async ({
  extension,
}) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await chat.bringToFront();
  await chat.locator(".message-in").evaluate((row) => {
    const rows = Array.from({ length: 201 }, (_, i) => {
      const clone = row.cloneNode(true) as HTMLElement;
      clone.firstElementChild!.textContent = "Row " + i;
      return clone;
    });
    row.replaceWith(...rows);
  });
  await popup.goto(extension.origin + "/popup.html");
  await preview(popup);
  const { messages } = JSON.parse(await download(popup, "JSON"));
  expect(messages).toHaveLength(200);
  expect(messages[0].text).toBe("Row 1");
  expect(messages.at(-1).text).toBe("Row 200");
  const exportButton = popup
    .getByRole("button", { name: "Export chat text" })
    .and(popup.locator(":enabled"));
  await requestActivePage(popup, "curtain.show");
  await expect(chat.locator("dialog:modal")).toBeVisible();
  await popup.reload();
  await expect(popup.getByText(/Chats are hidden/)).toBeVisible();
  await expect(exportButton).toHaveCount(0);
  await chat.getByRole("button", { name: "Show chats" }).click();
  await chat.locator("#app").evaluate((node) => node.remove());
  await popup.reload();
  await expect(popup.getByRole("button", { name: "Hide chats now" })).toBeVisible();
  await expect(exportButton).toHaveCount(0);
});
