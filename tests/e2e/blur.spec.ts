import {
  test,
  expect,
  enablePrivacy,
  enableTimedReveal,
  requestActivePage,
  toggleSwitch,
} from "./fixtures";

test("status follows the active tab, and blur reconnects after the app is replaced", async ({
  extension,
}) => {
  const options = await extension.openPage();
  await expect
    .poll(() => requestActivePage(options))
    .toMatchObject({ ok: true, data: { kind: "not-whatsapp" } });
  const whatsapp = await extension.openWhatsApp();
  const replacement = await whatsapp.locator("#app").evaluateHandle((app) => app.cloneNode(true));
  await enablePrivacy(options);
  await whatsapp.bringToFront();
  await expect
    .poll(() => requestActivePage(options))
    .toMatchObject({
      ok: true,
      data: {
        kind: "ready",
        phase: "ready",
        capabilities: {
          settingsReady: true,
          privacyFeature: "active",
          messages: true,
          media: true,
          previews: true,
          names: true,
          avatars: true,
        },
      },
    });
  await whatsapp.locator("#app").evaluate((app) => app.remove());
  await expect
    .poll(() => requestActivePage(options))
    .toMatchObject({
      data: { phase: "loading", capabilities: { app: false, messages: false } },
    });
  await whatsapp.evaluate((app) => document.body.append(app), replacement);
  await expect(whatsapp.getByTestId("selectable-text")).toHaveCSS("filter", "blur(6px)");
});

test("privacy follows target changes, ignores the composer and cleans up when disabled", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  await enablePrivacy(options);
  const text = whatsapp.getByTestId("msg-container").locator("span");
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await expect(whatsapp.getByTestId("cell-frame-secondary")).toHaveCSS("filter", "blur(6px)");
  await expect(whatsapp.getByText("Synthetic draft")).toHaveCSS("filter", "none");
  const fallback = whatsapp.locator(".message-in .copyable-text");
  await expect(fallback).toHaveCSS("filter", "blur(6px)");
  await fallback.evaluate((node) => {
    const body = document.createElement("span");
    body.className = "selectable-text";
    body.textContent = "Updated reply";
    node.replaceChildren(body);
  });
  await expect(fallback).toHaveCSS("filter", "none");
  await expect(fallback.locator("span")).toHaveCSS("filter", "blur(6px)");
  await fallback.evaluate((node) => {
    node.textContent = "Plain reply";
  });
  await expect(fallback).toHaveCSS("filter", "blur(6px)");
  await text.evaluate((node) => node.removeAttribute("data-secchats-target"));
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await text.evaluate((node) => node.setAttribute("data-secchats-target", "revealed"));
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await text.evaluate((node) => node.setAttribute("data-testid", "other"));
  await expect(text).toHaveCSS("filter", "none");
  await text.evaluate((node) => node.setAttribute("data-testid", "selectable-text"));
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await whatsapp.bringToFront();
  await text.hover();
  await expect(text).toHaveCSS("filter", "none");
  await whatsapp.mouse.move(0, 0);
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await toggleSwitch(options, "Enable privacy blur", false);
  await expect(
    whatsapp.locator("[data-secchats-target], [data-secchats-enabled], [data-secchats-reveal]"),
  ).toHaveCount(0);
  await expect(text).toHaveCSS("filter", "none");
});

test("click reveal ends on pointer exit and when a virtual row reuses text or media", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  await enablePrivacy(options);
  await toggleSwitch(options, "Media", true);
  await options.locator("#reveal-mode").selectOption("click");
  await expect(whatsapp.locator("html")).toHaveAttribute("data-secchats-reveal", "click");
  await whatsapp.bringToFront();
  const text = whatsapp.getByTestId("selectable-text");
  await text.click();
  await expect(text).toHaveCSS("filter", "none");
  await whatsapp.mouse.move(0, 0);
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await text.click();
  await expect(text).toHaveCSS("filter", "none");
  await text.evaluate((node) => {
    node.firstChild!.nodeValue = "Recycled message";
  });
  await expect(text).toHaveCSS("filter", "blur(6px)");
  const media = whatsapp.getByAltText("Fixture media");
  await expect(media).toHaveCSS("filter", "blur(6px)");
  await media.click();
  await expect(media).toHaveCSS("filter", "none");
  await media.evaluate((node: HTMLImageElement) => {
    node.src = node.src.replace("navy", "gray");
  });
  await expect(media).toHaveCSS("filter", "blur(6px)");
});

test("keyboard reveal ends on Escape; keep blurred ignores focus, activation and hover", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  await enablePrivacy(options);
  const text = whatsapp.getByTestId("selectable-text");
  const mode = options.locator("#reveal-mode");
  await mode.selectOption("click");
  await expect(whatsapp.locator("html")).toHaveAttribute("data-secchats-reveal", "click");
  await expect(text).toHaveAttribute("tabindex", "0");
  await whatsapp.bringToFront();
  await text.focus();
  await text.press("Enter");
  await expect(text).toHaveCSS("filter", "none");
  await text.press("Escape");
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await mode.selectOption("always");
  await expect(whatsapp.locator("html")).toHaveAttribute("data-secchats-reveal", "always");
  await expect(text).not.toHaveAttribute("tabindex");
  await text.evaluate((node) => node.setAttribute("tabindex", "0"));
  await text.click();
  await text.press("Enter");
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await toggleSwitch(options, "Messages", false);
  await toggleSwitch(options, "Chat previews", false);
  await expect(whatsapp.locator("[data-secchats-enabled], [data-secchats-target]")).toHaveCount(0);
});

test("timed reveal expires under focus or hover and survives pointer exit", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  const seconds = await enableTimedReveal(options);
  await toggleSwitch(options, "Chat previews", false);
  await seconds.press("Home");
  await expect(seconds).toHaveValue("1");
  await expect(options.getByText("Saved on this device.")).toBeVisible();

  await whatsapp.bringToFront();
  const text = whatsapp.getByTestId("selectable-text");
  const wrapper = whatsapp.getByTestId("msg-container");
  await expect(text).toHaveAttribute("tabindex", "0");
  await wrapper.evaluate((node) => node.classList.add("selectable-text"));
  await expect(wrapper).toHaveAttribute("tabindex", "0");
  await expect(text).not.toHaveAttribute("tabindex");
  await wrapper.evaluate((node) => node.classList.remove("selectable-text"));
  await expect(wrapper).not.toHaveAttribute("tabindex");
  await expect(text).toHaveAttribute("tabindex", "0");
  await whatsapp.keyboard.press("Tab");
  await expect(text).toBeFocused();
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await whatsapp.keyboard.press("Enter");
  await expect(text).toHaveCSS("filter", "none");
  await whatsapp.keyboard.press("Escape");
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await text.hover();
  await whatsapp.keyboard.press("Space");
  await expect(text).toHaveCSS("filter", "none");
  await expect(text).toHaveCSS("filter", "blur(6px)", { timeout: 3000 });
  await expect(text).toBeFocused();

  await text.click();
  await whatsapp.mouse.move(0, 0);
  await expect(text).toHaveCSS("filter", "none");
  await expect(text).toHaveCSS("filter", "blur(6px)", { timeout: 3000 });
  await toggleSwitch(options, "Enable privacy blur", false);
  await expect(text).not.toHaveAttribute("tabindex");
});

test.describe("touch input", () => {
  test.use({ hasTouch: true });

  test("tapping reveals only the current item and disabling removes its temporary state", async ({
    extension,
  }) => {
    const whatsapp = await extension.openWhatsApp();
    const options = await extension.openPage();
    await enableTimedReveal(options);
    await whatsapp.bringToFront();
    const text = whatsapp.getByTestId("selectable-text");
    const preview = whatsapp.getByTestId("cell-frame-secondary");
    await text.tap();
    await expect(text).toHaveCSS("filter", "none");
    await preview.tap();
    await expect(text).toHaveCSS("filter", "blur(6px)");
    await expect(preview).toHaveCSS("filter", "none");
    await toggleSwitch(options, "Enable privacy blur", false);
    await expect(whatsapp.locator("[data-secchats-target]")).toHaveCount(0);
    await expect(preview).not.toHaveAttribute("tabindex");
  });
});

test("nested previews blur once and recycled list rows immediately conceal their new identity", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  await whatsapp.emulateMedia({ reducedMotion: "reduce" });
  await whatsapp.locator("#pane-side").evaluate((list) => {
    const template = list.firstElementChild!;
    const outer = template.querySelector('[data-testid="cell-frame-secondary"]')!;
    const inner = document.createElement("span");
    inner.dataset.testid = "last-msg-status";
    inner.textContent = "Nested preview";
    outer.setAttribute("tabindex", "-1");
    outer.replaceChildren(inner);
    list.replaceChildren(...Array.from({ length: 300 }, () => template.cloneNode(true)));
  });
  const options = await extension.openPage();
  await enableTimedReveal(options);
  await whatsapp.bringToFront();
  const previews = whatsapp.getByTestId("cell-frame-secondary");
  await expect(previews.last()).toHaveCSS("filter", "blur(6px)");
  const preview = previews.nth(150);
  const nested = preview.getByTestId("last-msg-status");
  await expect(preview).toHaveAttribute("tabindex", "-1");
  await expect(preview).toHaveCSS("filter", "blur(6px)");
  await expect(nested).toHaveCSS("filter", "none");
  await nested.click();
  await expect(preview).toHaveCSS("filter", "none");
  await preview.evaluate((item) => item.parentElement!.setAttribute("data-id", "recycled"));
  await expect(preview).toHaveCSS("filter", "blur(6px)", { timeout: 1500 });
  await nested.click();
  await expect(preview).toHaveCSS("filter", "none");
  await options.locator("#reveal-mode").selectOption("click");
  await expect(whatsapp.locator("html")).toHaveAttribute("data-secchats-reveal", "click");
  await expect(preview).toHaveCSS("filter", "blur(6px)", { timeout: 1500 });
  await toggleSwitch(options, "Enable privacy blur", false);
  await expect(whatsapp.locator("[data-secchats-target]")).toHaveCount(0);
  await expect(preview).toHaveAttribute("tabindex", "-1");
});

test("names and avatars toggle independently; keyboard strength changes persist", async ({
  extension,
}) => {
  const whatsapp = await extension.openWhatsApp();
  const options = await extension.openPage();
  await enablePrivacy(options);
  await toggleSwitch(options, "Contact and group names", true);
  await toggleSwitch(options, "Profile pictures", true);
  const avatar = whatsapp.locator("#pane-side img");
  const name = whatsapp.getByTestId("cell-frame-title");
  await expect(name).toHaveCSS("filter", "blur(6px)");
  await expect(whatsapp.getByTestId("conversation-info-header-chat-title")).toHaveCSS(
    "filter",
    "blur(6px)",
  );
  await expect(avatar).toHaveCSS("filter", "blur(6px)");
  await toggleSwitch(options, "Profile pictures", false);
  await expect(avatar).toHaveCSS("filter", "none");
  const strength = options.getByRole("slider", { name: "Blur strength" });
  await strength.focus();
  await options.keyboard.press("ArrowRight");
  await options.keyboard.press("ArrowRight");
  await expect(strength).toBeFocused();
  await expect(name).toHaveCSS("filter", "blur(8px)");
  await options.reload();
  await expect(strength).toHaveValue("8");
});
