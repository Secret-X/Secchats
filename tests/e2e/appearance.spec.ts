import type { Page } from "@playwright/test";
import { enablePrivacy, expect, test } from "./fixtures";

async function openAppearance(options: Page) {
  await options.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(options.locator("#theme-enabled")).not.toBeChecked();
}

test("bubble shapes, list density and scrollbars apply only to chat surfaces", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  await openAppearance(options);
  await options.locator("#theme-enabled").check();
  const outgoing = whatsapp.getByTestId("msg-container");
  const incoming = whatsapp.locator(".message-in .copyable-text");
  const row = whatsapp.getByTestId("list-item-fixture");
  const list = whatsapp.locator("#pane-side");
  const messages = whatsapp.getByTestId("conversation-panel-messages");
  for (const [shape, radius] of [
    ["square", "2px"],
    ["soft", "10px"],
    ["round", "18px"],
  ] as const) {
    await options.locator("#theme-bubbles").selectOption(shape);
    await expect(outgoing).toHaveCSS("border-radius", radius);
    await expect(incoming).toHaveCSS("border-radius", radius);
  }
  await expect(row).toHaveCSS("padding-top", "12px");
  await options.locator("#theme-compact").check();
  await expect(row).toHaveCSS("padding-top", "4px");
  await expect(row).toHaveCSS("min-height", "44px");
  await options.locator("#theme-accent").fill("#123456");
  const scrollbar = options.locator("#theme-scrollbar");
  await scrollbar.selectOption("accent");
  for (const surface of [list, messages]) {
    await expect(surface).toHaveCSS("scrollbar-color", "rgb(18, 52, 86) rgb(255, 255, 255)");
  }
  await scrollbar.selectOption("thin");
  for (const surface of [list, messages]) {
    await expect(surface).toHaveCSS("scrollbar-width", "thin");
    await expect(surface).toHaveCSS("scrollbar-color", "auto");
  }
  await expect(whatsapp.locator("body")).toHaveCSS("scrollbar-width", "auto");
  await options.locator("#theme-enabled").uncheck();
  await expect(row).toHaveCSS("padding-top", "12px");
  await expect(outgoing).toHaveCSS("border-radius", "0px");
  await expect(incoming).toHaveCSS("border-radius", "0px");
  await expect(messages).toHaveCSS("scrollbar-width", "auto");
  await expect(list).toHaveCSS("scrollbar-width", "auto");
});

test("only the selected navigation buttons are hidden and disabling restores them", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  await openAppearance(options);
  await options.locator("#theme-enabled").check();
  const channels = whatsapp.getByTestId("channels-tab");
  const communities = whatsapp.getByTestId("community-fixture");
  const settings = whatsapp.getByTestId("settings-tab");
  await expect(channels).toBeVisible();
  await expect(communities).toBeVisible();
  await options.locator("#theme-hide-channels").check();
  await expect(channels).toHaveCSS("display", "none");
  await expect(communities).toBeVisible();
  await options.locator("#theme-hide-communities").check();
  await expect(communities).toHaveCSS("display", "none");
  await expect(settings).toBeVisible();
  await options.locator("#theme-hide-channels").uncheck();
  await expect(channels).toBeVisible();
  await expect(communities).not.toBeVisible();
  await options.locator("#theme-enabled").uncheck();
  await expect(communities).toBeVisible();
});

test("chat colors are opt-in, maintain contrast and reset independently of privacy", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  await enablePrivacy(options);
  await openAppearance(options);
  const chat = whatsapp.locator("#main");
  const bubble = whatsapp.getByTestId("msg-container");
  // A supported text marker inside an unknown bubble must keep its native foreground.
  await whatsapp
    .locator("#main .message-out")
    .first()
    .evaluate((row) => {
      const text = document.createElement("span");
      text.className = "selectable-text";
      text.style.color = "#202020";
      text.style.backgroundColor = "#ffffff";
      text.textContent = "Other bubble";
      row.append(text);
    });
  const unknown = whatsapp.getByText("Other bubble");
  const badge = whatsapp.getByTestId("icon-unread-count");
  const message = whatsapp.getByTestId("selectable-text");
  const accent = options.locator("#theme-accent");
  const enabled = options.locator("#theme-enabled");
  const original = await chat.evaluate((node) => getComputedStyle(node).backgroundColor);
  await expect(whatsapp.locator("html")).not.toHaveAttribute("data-secchats-theme");
  await enabled.check();
  await options.locator("#theme-amoled").check();
  await expect(chat).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(whatsapp.locator("#pane-side")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(whatsapp.locator(".message-in .copyable-text")).toHaveCSS(
    "background-color",
    "rgb(24, 24, 24)",
  );
  for (const [value, background, foreground] of [
    ["#ffefcc", "rgb(255, 239, 204)", "rgb(0, 0, 0)"],
    ["#123456", "rgb(18, 52, 86)", "rgb(255, 255, 255)"],
  ] as const) {
    await accent.fill(value);
    await expect(message).toHaveCSS("color", foreground);
    await expect(unknown).toHaveCSS("color", "rgb(32, 32, 32)");
    for (const target of [bubble, badge]) {
      await expect(target).toHaveCSS("background-color", background);
      await expect(target).toHaveCSS("color", foreground);
    }
  }
  await expect(message).toHaveCSS("filter", "blur(6px)");
  await enabled.uncheck();
  await expect(chat).toHaveCSS("background-color", original);
  await expect(whatsapp.locator("html")).not.toHaveAttribute("data-secchats-theme");
  await enabled.check();
  await expect(bubble).toHaveCSS("background-color", "rgb(18, 52, 86)");
  await options.getByRole("button", { name: "Reset chat theme" }).click();
  await expect(enabled).not.toBeChecked();
  await expect(chat).toHaveCSS("background-color", original);
  await expect(message).toHaveCSS("filter", "blur(6px)");
});

test("message typography survives remounts without resizing the composer or icons", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  await openAppearance(options);
  const root = whatsapp.locator("html");
  const message = whatsapp.getByTestId("selectable-text");
  const typography = () =>
    whatsapp
      .locator("footer [contenteditable], [data-icon=msg-check]")
      .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).font));
  const original = await typography();
  expect(original).toHaveLength(2);
  await root.evaluate((node) => node.style.setProperty("--secchats-size", "15px", "important"));
  await options.locator("#theme-enabled").check();
  await options.locator("#theme-font").selectOption("mono");
  await options.locator("#theme-font-size").press("End");
  await expect(message).toHaveCSS("font-size", "24px");
  await expect(message).toHaveCSS("font-family", /monospace/);
  await whatsapp.locator("#app").evaluate((app) => app.replaceWith(app.cloneNode(true)));
  await expect(message).toHaveCSS("font-size", "24px");
  await expect(message).toHaveCSS("font-family", /monospace/);
  expect(await typography()).toEqual(original);
  await options.locator("#theme-enabled").uncheck();
  await expect(root).not.toHaveAttribute("data-secchats-theme");
  expect(
    await root.evaluate((node) => [
      node.style.getPropertyValue("--secchats-size"),
      node.style.getPropertyPriority("--secchats-size"),
      node.style.getPropertyValue("--secchats-font"),
    ]),
  ).toEqual(["15px", "important", ""]);
});
