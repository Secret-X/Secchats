import { expect, requestActivePage, test, toggleSwitch } from "./fixtures";

const switchName = "Chat header shortcut";

test("the optional header button covers this tab without opening contact details", async ({
  extension,
}) => {
  const options = await extension.openPage();
  const whatsapp = await extension.openWhatsApp();
  const header = whatsapp.locator("#main > header");
  const hide = header.getByRole("button", { name: "Hide chats" });
  const curtain = whatsapp.getByRole("dialog", { name: "Chats hidden" });
  await expect(options.getByRole("switch", { name: switchName })).not.toBeChecked();
  await expect(hide).toHaveCount(0);

  await toggleSwitch(options, switchName, true);
  await whatsapp.bringToFront();
  await expect(hide).toBeVisible();
  await header.evaluate((element) => {
    for (const name of ["click", "pointerdown", "keydown"]) {
      element.addEventListener(name, () => element.setAttribute("data-activated", name));
    }
  });
  await hide.evaluate((button: HTMLButtonElement) => button.click());
  await expect(curtain).toHaveCount(0);
  await hide.click();
  await expect(curtain).toBeVisible();
  expect(await requestActivePage(options)).toMatchObject({
    data: { capabilities: { curtain: "panic", privacyFeature: "off", idleFeature: "off" } },
  });
  await curtain.getByRole("button", { name: "Show chats" }).click();
  await expect(hide).toBeFocused();
  await whatsapp.keyboard.press("Enter");
  await expect(curtain).toBeVisible();
  await expect(header).not.toHaveAttribute("data-activated");
  await toggleSwitch(options, switchName, false);
  await expect(header.locator("button")).toHaveCount(0);
  await expect(curtain).toBeVisible();
  await curtain.getByRole("button", { name: "Show chats" }).click();
  await whatsapp.reload();
  await expect(hide).toHaveCount(0);
});

test("the header button survives SPA replacements and ignores unrelated headers", async ({
  extension,
}) => {
  const options = await extension.openPage();
  await toggleSwitch(options, switchName, true);
  await expect(options.getByText("Saved on this device.")).toBeVisible();
  const whatsapp = await extension.openWhatsApp();
  const hide = whatsapp.getByRole("button", { name: "Hide chats" });
  const header = whatsapp.locator("#main > header");
  await expect(hide).toHaveCount(1);
  await whatsapp.locator("#app").evaluate((app) => app.replaceWith(app.cloneNode(true)));
  await expect(hide).toHaveCount(1);
  await hide.click();
  await whatsapp.getByRole("button", { name: "Show chats" }).click();
  await header.evaluate((element) => element.remove());
  await whatsapp
    .locator("#pane-side")
    .evaluate((side) => side.prepend(document.createElement("header")));
  await expect(hide).toHaveCount(0);
  await whatsapp
    .locator("#main")
    .evaluate((chat) => chat.prepend(document.createElement("header")));
  await expect(header.getByRole("button", { name: "Hide chats" })).toBeVisible();
  await header.evaluate((element) => {
    const clone = element.cloneNode(true) as HTMLElement;
    clone.setAttribute("role", "button");
    element.replaceWith(clone);
  });
  await expect(hide).toHaveCount(0);
  await expect(header.locator("[data-secchats-hide]")).toHaveCount(0);
  await header.evaluate((element) => element.removeAttribute("role"));
  await hide.press("Space");
  await expect(whatsapp.getByRole("dialog", { name: "Chats hidden" })).toBeVisible();
});
