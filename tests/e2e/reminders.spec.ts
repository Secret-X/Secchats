import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import type { browser } from "wxt/browser";
import { expect, test, launchExtension } from "./fixtures";

declare const chrome: typeof browser;

async function setTime(options: Page, minutesFromNow: number) {
  const { value, epoch } = await options.evaluate((minutes) => {
    const date = new Date(Date.now() + minutes * 60_000);
    date.setSeconds(0, 0);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return { value: local.toISOString().slice(0, 16), epoch: date.getTime() };
  }, minutesFromNow);
  await options.locator("#reminder-time").fill(value);
  return epoch;
}

function nextAlarm(options: Page) {
  return options.evaluate(
    async () => (await chrome.alarms.get("chatshade.reminders.next"))?.scheduledTime ?? null,
  );
}

test("reminders keep the original draft, reschedule after an edit and cancel cleanly", async ({
  extension,
}) => {
  const chat = await extension.openWhatsApp();
  const options = await extension.openPage();
  const reminders = options.getByRole("region", { name: "Reminders", exact: true });
  const action = (name: string) => reminders.getByRole("button", { name, exact: true });
  const label = "Fixture appointment";
  const draft = "Sample draft for review";
  const open = () => options.getByRole("button", { name: "Tools", exact: true }).click();
  await open();
  await options.locator("#reminder-label").fill(label);
  await options.locator("#reminder-draft").fill(draft);
  const initial = await setTime(options, 60);
  await action("Save reminder").click();
  await expect.poll(() => nextAlarm(options)).toBe(initial);
  expect(await options.evaluate(() => chrome.action.getBadgeText({}))).toBe("");

  await options.reload();
  await action("Pause").click();
  await expect.poll(() => nextAlarm(options)).toBeNull();
  await options.reload();
  await action("Resume").click();
  await expect.poll(() => nextAlarm(options)).toBe(initial);
  await action("Edit").click();
  await expect(options.locator("#reminder-label")).toHaveValue(label);
  await expect(options.locator("#reminder-draft")).toHaveValue(draft);
  const updated = await setTime(options, 90);
  await action("Save reminder").click();
  await expect.poll(() => nextAlarm(options)).toBe(updated);

  await options.getByRole("button", { name: "Settings", exact: true }).click();
  const downloading = options.waitForEvent("download");
  await options.getByRole("button", { name: "Export", exact: true }).click();
  const backup = await readFile(await (await downloading).path(), "utf8");
  expect(backup).not.toContain(label);
  expect(backup).not.toContain(draft);
  await open();
  await action("Delete reminder").click();
  await options.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(() => nextAlarm(options)).toBeNull();
  await options.reload();
  await expect(options.locator("#reminder-label")).toBeEnabled();
  await expect(reminders.getByText(label, { exact: true })).toHaveCount(0);
  await expect(chat.locator("#main footer [contenteditable]")).toHaveText("Synthetic draft");
});

test("browser restart rebuilds a missing alarm and restores the due count without opening Tools", async () => {
  const project = test.info().project.name;
  const profile = test.info().outputPath("synthetic-profile");
  const first = await launchExtension(project, false, profile);
  const future = Date.now() + 3600000;
  try {
    const page = await first.openPage();
    await page.getByRole("button", { name: "Tools", exact: true }).click();
    await expect(page.locator("#reminder-label")).toBeEnabled();
    await page.locator("#reminder-label").fill("Future");
    await setTime(page, 60);
    await page.getByRole("button", { name: "Save reminder" }).click();
    await expect.poll(() => nextAlarm(page)).not.toBeNull();
    // Simulate a missed deadline during shutdown, including a paused item.
    await page.evaluate(async (dueAt) => {
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("chatshade.reminders", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("reminders", "readwrite");
          const store = tx.objectStore("reminders");
          store.clear();
          for (const item of [
            {
              label: "Overdue",
              draft: "Review privately",
              dueAt: Date.now() - 60000,
              paused: false,
            },
            { label: "Paused", draft: "", dueAt: Date.now() - 60000, paused: true },
            { label: "Later", draft: "", dueAt, paused: false },
          ])
            store.put({ ...item, id: crypto.randomUUID() });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      });
      await chrome.alarms.clear("chatshade.reminders.next");
    }, future);
  } finally {
    await first.context.close();
  }
  const second = await launchExtension(project, false, profile);
  try {
    const page = await second.openPage();
    const badge = () => page.evaluate(() => chrome.action.getBadgeText({}));
    await expect.poll(() => nextAlarm(page)).toBe(future);
    await expect.poll(badge).toBe("1");
    await page.getByRole("button", { name: "Tools", exact: true }).click();
    await page.getByRole("button", { name: "Mark done" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
    await expect.poll(badge).toBe("");
    expect(await nextAlarm(page)).toBe(future);
  } finally {
    await second.context.close();
  }
});
