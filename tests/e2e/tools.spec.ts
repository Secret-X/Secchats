import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const replyName = "Approval";
const replyText = "<b>Review & approve</b> ✓";
const editorSelector = '#main footer [contenteditable="true"]';

async function saveReply(options: Page) {
  await options.getByRole("button", { name: "Tools", exact: true }).click();
  await options.locator("#reply-label").fill(replyName);
  await options.locator("#reply-text").fill(replyText);
  await options.getByRole("button", { name: "Save reply" }).click();
  await expect(options.getByText("Reply saved.", { exact: true })).toBeVisible();
}

async function focusDraft(whatsapp: Page) {
  await whatsapp.bringToFront();
  const editor = whatsapp.locator(editorSelector);
  await editor.focus();
  await editor.press("End");
  return editor;
}

test("the popup inserts a literal reply at the caret without sending or simulating keys", async ({
  extension,
}) => {
  await saveReply(await extension.openPage());
  // Keep the synthetic WhatsApp page active while loading the actual popup document.
  const popup = await extension.context.newPage();
  const whatsapp = await extension.openWhatsApp();
  await popup.setViewportSize({ width: 380, height: 600 });
  const editor = await focusDraft(whatsapp);
  await whatsapp.evaluate(() => {
    const send = document.createElement("button");
    send.dataset.testid = "send";
    send.textContent = "Send";
    document.querySelector("#main footer")!.append(send);
    const record = () => document.body.setAttribute("data-unexpected-action", "true");
    send.addEventListener("click", record);
    for (const type of ["keydown", "keyup", "keypress", "submit"]) {
      document.addEventListener(type, record, true);
    }
  });
  await popup.goto(extension.origin + "/popup.html");
  const insert = popup.getByRole("button", { name: "Insert draft" });
  await expect(insert).toBeDisabled();
  await expect(popup.getByRole("button", { name: "Open full settings" })).toBeInViewport({
    ratio: 1,
  });
  await popup.locator("#quick-reply").selectOption({ label: replyName });
  await insert.click();
  await expect(editor).toContainText(replyText);
  await expect(editor).toContainText("Synthetic draft");
  await expect(editor.locator("b")).toHaveCount(0);
  await expect(whatsapp.locator("body")).not.toHaveAttribute("data-unexpected-action");
});

test("reply insertion rejects stale focus and tools disappear behind the curtain", async ({
  extension,
}) => {
  await saveReply(await extension.openPage());
  const popup = await extension.context.newPage();
  const whatsapp = await extension.openWhatsApp();
  const editor = await focusDraft(whatsapp);
  await popup.goto(extension.origin + "/popup.html");
  const select = popup.locator("#quick-reply");
  const insert = popup.getByRole("button", { name: "Insert draft" });
  await select.selectOption({ label: replyName });
  await expect(insert).toBeEnabled();
  await whatsapp.evaluate(() => {
    const search = document.createElement("input");
    search.type = "search";
    document.querySelector("#pane-side")!.append(search);
    search.focus();
  });
  await insert.click();
  await expect(popup.getByRole("alert")).toBeVisible();
  await expect(editor).toHaveText("Synthetic draft");
  await expect(whatsapp.getByRole("searchbox")).toHaveValue("");
  await popup.reload();
  await expect(insert).toBeDisabled();
  await popup.getByRole("button", { name: "Hide chats now" }).click();
  await expect(whatsapp.getByRole("dialog", { name: "Chats hidden" })).toBeVisible();
  await expect(select).not.toBeVisible();
  await expect(popup.locator("#rotate-image")).not.toBeVisible();
});

test("a modal blocks tools even when the composer keeps focus", async ({ extension }) => {
  await saveReply(await extension.openPage());
  const popup = await extension.context.newPage();
  const whatsapp = await extension.openWhatsApp();
  const editor = await focusDraft(whatsapp);
  await popup.goto(extension.origin + "/popup.html");
  await popup.locator("#quick-reply").selectOption({ label: replyName });
  const insert = popup.getByRole("button", { name: "Insert draft" });
  await expect(insert).toBeEnabled();
  await whatsapp.evaluate(() => {
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.textContent = "Fixture overlay";
    document.body.prepend(overlay);
  });
  await expect(editor).toBeFocused();
  await insert.click();
  await expect(popup.getByRole("alert")).toBeVisible();
  await expect(editor).toHaveText("Synthetic draft");
  await popup.reload();
  await expect(popup.getByText("Focus the message box, then reopen SECCHATS.")).toBeVisible();
  await expect(popup.locator("#rotate-image")).toHaveCount(0);
  await expect(popup.getByRole("button", { name: "Export chat text" })).toHaveCount(0);
  await whatsapp.getByRole("dialog").evaluate((node) => node.setAttribute("hidden", ""));
  await popup.reload();
  await expect(popup.locator("#rotate-image")).toBeVisible();
});

test("image rotation is temporary and resets after a full turn or viewer reuse", async ({
  extension,
}) => {
  const popup = await extension.context.newPage();
  const whatsapp = await extension.openWhatsApp();
  const image = whatsapp.getByAltText("Fixture media");
  const original = await image.getAttribute("src");
  await image.evaluate((node: HTMLImageElement) =>
    node.style.setProperty("rotate", "0deg", "important"),
  );
  await whatsapp.bringToFront();
  await popup.goto(extension.origin + "/popup.html");
  const rotate = popup.locator("#rotate-image");
  await expect(rotate).toHaveAccessibleName("Rotate image");
  for (const angle of ["90deg", "180deg", "270deg", "0deg", "90deg"]) {
    await rotate.click();
    await expect(image).toHaveCSS("rotate", angle);
  }
  expect(await image.getAttribute("src")).toBe(original);

  await image.evaluate((node: HTMLImageElement) => {
    node.src = node.src.replace("navy", "gray");
  });
  await expect(image).toHaveCSS("rotate", "0deg");
  expect(
    await image.evaluate((node: HTMLImageElement) => node.style.getPropertyPriority("rotate")),
  ).toBe("important");
  await image.evaluate((node) => node.setAttribute("data-view-once", "true"));
  await rotate.click();
  await expect(popup.getByRole("alert")).toBeVisible();
  await expect(image).toHaveCSS("rotate", "0deg");
});
