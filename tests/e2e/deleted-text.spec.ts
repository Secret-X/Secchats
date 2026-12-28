import type { Page } from "@playwright/test";
import type { browser } from "wxt/browser";
import { expect, requestActivePage, test } from "./fixtures";

declare const chrome: typeof browser;

const original = "Synthetic <b>message</b> before deletion";
const panel = '[data-testid="conversation-panel-messages"]';

async function populate(chat: Page) {
  await chat.locator(panel).evaluate((list, original) => {
    function add(id: string, text: string, outgoing = false) {
      const row = document.createElement("div");
      row.className = outgoing ? "message-out" : "message-in";
      if (id) row.dataset.id = String(outgoing) + "_123@c.us_" + id;
      const body = document.createElement("span");
      body.className = "selectable-text";
      body.textContent = text;
      row.append(body);
      list.append(row);
      return row;
    }
    list.replaceChildren();
    add("FIRST", original);
    add("OLD", "Before consent");
    add("LITERAL", "Edited, not revoked");
    add("HIDDEN", "Hidden row").hidden = true;
    add("PROTECTED", "Protected row").setAttribute("data-view-once", "true");
    add("SENT", "My own message", true);
    add("", "No stable ID");
  }, original);
}

async function revoke(chat: Page, selector: string) {
  await chat
    .locator(panel)
    .locator(selector)
    .evaluateAll((rows) => {
      for (const row of rows) {
        row.removeAttribute("hidden");
        row.removeAttribute("data-view-once");
        const marker = document.createElement("span");
        marker.dataset.icon = "recalled";
        marker.textContent = "Deleted";
        row.replaceChildren(marker);
      }
    });
}

async function start(popup: Page) {
  await popup.getByRole("button", { name: "Anti-delete", exact: true }).click();
  await popup.getByRole("button", { name: "Start for this chat" }).click();
  await expect(popup.getByRole("button", { name: "Stop and clear" })).toBeVisible();
}

test("only an observed incoming revocation can be read, on demand and until cleared", async ({
  extension,
}) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await populate(chat);
  await revoke(chat, '[data-id$="_OLD"]');
  await popup.goto(extension.origin + "/popup.html");
  await start(popup);
  await chat.locator('[data-id$="_LITERAL"] span').evaluate((text) => {
    text.textContent = "This message was deleted";
  });
  await revoke(chat, ':scope > div:not([data-id$="_LITERAL"])');
  await popup.reload();
  await popup.getByRole("button", { name: "Anti-delete on" }).click();
  const dialog = popup.getByRole("dialog");
  await expect(dialog.getByText(original, { exact: true })).toHaveCount(0);
  await expect(chat.getByText(original, { exact: true })).toHaveCount(0);
  expect(JSON.stringify(await requestActivePage(popup))).not.toContain(original);
  await dialog.getByRole("button", { name: "View deleted text" }).click();
  await expect(dialog.getByRole("listitem")).toHaveText([original]);
  await expect(dialog.locator("b")).toHaveCount(0);
  expect(JSON.stringify(await popup.evaluate(() => chrome.storage.local.get(null)))).not.toContain(
    original,
  );
  await popup.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text;
        },
      },
    });
  });
  await dialog.getByRole("button", { name: "Copy text" }).click();
  await expect(popup.locator("body")).toHaveAttribute("data-copied", original);
  await dialog.getByRole("button", { name: "Stop and clear" }).click();
  await expect(dialog).not.toBeVisible();
  await start(popup);
  await dialog.getByRole("button", { name: "View deleted text" }).click();
  await expect(dialog.getByText(original, { exact: true })).toHaveCount(0);
});

test("a late protection marker removes previously matched text", async ({ extension }) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await populate(chat);
  await popup.goto(extension.origin + "/popup.html");
  await start(popup);
  const row = '[data-id$="_FIRST"]';
  await revoke(chat, row);
  const view = popup.getByRole("button", { name: "View deleted text" });
  await view.click();
  await expect(popup.getByRole("listitem")).toHaveText([original]);
  await chat.locator(row).evaluate((node) => node.setAttribute("data-disappearing", "true"));
  await view.click();
  await expect(popup.getByText("No matching deletions observed.")).toBeVisible();
  await expect(popup.getByRole("listitem")).toHaveCount(0);
});

test("chat replacement and reload end capture; the curtain hides the control", async ({
  extension,
}) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await populate(chat);
  await popup.goto(extension.origin + "/popup.html");
  await start(popup);
  await chat.locator(panel).evaluate((list) => list.replaceWith(list.cloneNode(true)));
  await popup.reload();
  await start(popup);
  await chat.reload();
  await populate(chat);
  await popup.reload();
  await expect(popup.getByRole("button", { name: "Anti-delete", exact: true })).toBeVisible();
  await popup.getByRole("button", { name: "Hide chats now" }).click();
  await expect(chat.getByRole("dialog", { name: "Chats hidden" })).toBeVisible();
  await expect(popup.getByRole("button", { name: /^Anti-delete/ })).toHaveCount(0);
});

test("an old prompt cannot arm a different chat in the same panel", async ({ extension }) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await populate(chat);
  await popup.goto(extension.origin + "/popup.html");
  await popup.getByRole("button", { name: "Anti-delete", exact: true }).click();
  await chat.locator(panel + " [data-id]").evaluateAll((rows) => {
    for (const row of rows)
      row.setAttribute("data-id", row.getAttribute("data-id")!.replace("123@", "456@"));
  });
  await popup.getByRole("button", { name: "Start for this chat" }).click();
  await expect(popup.getByRole("alert")).toBeVisible();
  expect(await requestActivePage(popup)).toMatchObject({
    data: { capabilities: { antiDelete: { active: false } } },
  });
});

test("the cache evicts the oldest text and skips long, quoted, blurred, temporary and media rows", async ({
  extension,
}) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await chat.locator(panel).evaluate((list) => {
    list.replaceChildren();
    for (let i = 0; i < 56; i++) {
      const row = document.createElement("div");
      row.className = "message-in";
      row.dataset.id = "false_123@c.us_ID" + i;
      row.style.cssText = "height:9px;font-size:7px;overflow:hidden";
      const text = document.createElement("span");
      text.className = "selectable-text";
      text.textContent = i === 51 ? "x".repeat(2001) : "Row " + i;
      if (i === 52) row.setAttribute("data-quoted-message", "");
      if (i === 53) text.setAttribute("data-secchats-target", "blur");
      if (i === 54) row.setAttribute("data-disappearing", "true");
      if (i === 55) row.append(new Image());
      row.append(text);
      list.append(row);
    }
  });
  await popup.goto(extension.origin + "/popup.html");
  await start(popup);
  await revoke(chat, ":scope > .message-in");
  await popup.getByRole("button", { name: "View deleted text" }).click();
  await expect(popup.getByRole("listitem")).toHaveText(
    Array.from({ length: 50 }, (_, i) => "Row " + (i + 1)),
  );
});
