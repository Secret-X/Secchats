import { test, expect, enableTimedReveal, requestActivePage, toggleSwitch } from "./fixtures";

test("idle protection counts time away and only trusted activity restarts the deadline", async ({
  extension,
}) => {
  const options = await extension.openPage();
  await options.getByRole("button", { name: "Privacy", exact: true }).click();
  await expect(options.getByRole("switch", { name: "Idle protection" })).not.toBeChecked();
  await toggleSwitch(options, "Idle protection", true);
  const minutes = options.locator("#idle-minutes");
  await expect(minutes).toHaveValue("5");
  await minutes.press("Home");
  await expect(minutes).toHaveValue("1");
  await expect(options.getByText("Saved on this device.")).toBeVisible();
  await options.reload();
  await expect(options.getByRole("switch", { name: "Idle protection" })).toBeChecked();
  await expect(minutes).toHaveValue("1");

  const whatsapp = await extension.openWhatsApp();
  await whatsapp.bringToFront();
  await expect
    .poll(() => requestActivePage(options))
    .toMatchObject({
      data: {
        capabilities: {
          settingsReady: true,
          privacyFeature: "off",
          idleFeature: "active",
          curtain: "off",
        },
      },
    });
  // Advance Chromium's renderer clock, including the isolated extension world.
  const session = await extension.context.newCDPSession(whatsapp);
  async function advance(budget: number) {
    const elapsed = new Promise<void>((resolve) =>
      session.once("Emulation.virtualTimeBudgetExpired", () => resolve()),
    );
    await session.send("Emulation.setVirtualTimePolicy", { policy: "advance", budget });
    await elapsed;
  }

  const curtain = whatsapp.locator("dialog[data-secchats-curtain]");
  await advance(40_000);
  await whatsapp.keyboard.press("a");
  await advance(30_000);
  await expect(curtain).not.toBeVisible();
  await whatsapp.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true })),
  );
  await options.bringToFront();
  await advance(31_000);
  await whatsapp.bringToFront();
  await expect(curtain).toBeVisible();
  expect(await requestActivePage(options)).toMatchObject({
    data: { capabilities: { curtain: "idle" } },
  });
  await whatsapp.keyboard.press("Tab");
  await expect(curtain.getByRole("button", { name: "Show chats" })).toBeFocused();
  await whatsapp.keyboard.press("Enter");
  await expect(curtain).not.toBeVisible();
  await advance(61_000);
  await expect(curtain).toBeVisible();

  // A page may remove the modal without calling close(). Idle monitoring must resume.
  await curtain.evaluate((dialog) => dialog.remove());
  await expect(curtain).toHaveCount(0);
  await advance(61_000);
  await expect(curtain).toBeVisible();
  await toggleSwitch(options, "Idle protection", false);
  await expect(curtain).toHaveCount(0);
  await advance(61_000);
  await expect(curtain).toHaveCount(0);
  await session.detach();
});

test("the popup covers a loading tab with both automatic features off", async ({ extension }) => {
  const options = await extension.openPage();
  // Load the popup in a background page so the fixture stays the active tab.
  const popup = await extension.context.newPage();
  const whatsapp = await extension.context.newPage();
  await whatsapp.route("https://web.whatsapp.com/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }),
  );
  await whatsapp.goto("https://web.whatsapp.com/");
  await whatsapp.bringToFront();
  await expect
    .poll(() => requestActivePage(options))
    .toMatchObject({
      data: {
        kind: "ready",
        phase: "loading",
        capabilities: { settingsReady: true, privacyFeature: "off", idleFeature: "off" },
      },
    });
  await popup.goto(extension.origin + "/popup.html");
  await popup.getByRole("button", { name: "Hide chats now" }).click();
  const dialog = whatsapp.getByRole("dialog", { name: "Chats hidden" });
  await expect(dialog).toBeVisible();
  await expect(popup.getByText(/Chats are hidden/)).toBeVisible();
  expect(await dialog.boundingBox()).toEqual({ x: 0, y: 0, ...whatsapp.viewportSize() });
  await whatsapp.evaluate(() => {
    const app = document.createElement("main");
    app.id = "app";
    document.body.replaceChildren(app);
  });
  await whatsapp.keyboard.press("Enter");
  await whatsapp.keyboard.press("Space");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Show chats" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(whatsapp.locator("[data-secchats-enabled]")).toHaveCount(0);
});

test("panic covers only the active chat, cancels reveals and requires an explicit resume", async ({
  extension,
}) => {
  const options = await extension.openPage();
  await enableTimedReveal(options);
  const other = await extension.openWhatsApp();
  const whatsapp = await extension.openWhatsApp();
  await whatsapp.bringToFront();
  const text = whatsapp.getByTestId("selectable-text");
  await expect(text).toHaveCSS("filter", "blur(6px)");
  await text.click();
  await expect(text).toHaveCSS("filter", "none");
  const panic = () => requestActivePage(options, "curtain.show");
  expect(await panic()).toMatchObject({
    ok: true,
    data: { kind: "ready", capabilities: { curtain: "panic" } },
  });
  const curtain = whatsapp.locator("dialog[data-secchats-curtain]:modal");
  await expect(curtain).toBeVisible();
  await expect(text).toHaveCSS("filter", "blur(6px)", { timeout: 1500 });
  await expect(other.locator("[data-secchats-curtain]")).not.toBeVisible();
  await whatsapp.keyboard.press("Escape");
  await whatsapp.keyboard.press("x");
  await expect(curtain).toBeVisible();
  await curtain.evaluate((dialog) => dialog.dispatchEvent(new Event("close")));
  await expect(curtain).toBeVisible();
  expect(await panic()).toMatchObject({ data: { capabilities: { curtain: "panic" } } });
  await toggleSwitch(options, "Idle protection", true);
  await toggleSwitch(options, "Idle protection", false);
  await expect(options.getByText("Saved on this device.")).toBeVisible();
  await whatsapp.bringToFront();
  await expect(curtain).toHaveCount(1);
  const resume = curtain.getByRole("button", { name: "Show chats" });
  await resume.evaluate((button: HTMLButtonElement) => button.click());
  await expect(curtain).toBeVisible();
  await resume.click();
  await expect(curtain).toHaveCount(0);
  expect(await requestActivePage(options)).toMatchObject({
    data: { capabilities: { curtain: "off" } },
  });
});
