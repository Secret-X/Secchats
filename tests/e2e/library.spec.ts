import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

async function openTools(page: Page) {
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await expect(page.locator("#reply-label")).toBeEnabled();
}

async function save(page: Page, kind: "note" | "reply", label: string, text: string) {
  await page.locator("#" + kind + "-label").fill(label);
  await page.locator("#" + kind + "-text").fill(text);
  await page.getByRole("button", { name: "Save " + kind, exact: true }).click();
}

test("notes and replies persist as plain text and clear independently after confirmation", async ({
  extension,
}) => {
  const page = await extension.openPage();
  await openTools(page);
  const notes = page.getByRole("region", { name: "Local notes" });
  const replies = page.getByRole("region", { name: "Quick replies" });
  await save(page, "note", "Weekend hikers", "<em>Bring maps</em>");
  await expect(notes.getByText("<em>Bring maps</em>")).toBeVisible();
  await expect(notes.locator("em")).toHaveCount(0);
  await save(page, "reply", "Arrival", "Almost there!");
  await expect(replies.getByText("Almost there!")).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const data = await readFile(await (await downloading).path(), "utf8");
  expect(data).not.toMatch(/Weekend hikers|Bring maps|Almost there!|Arrival/);
  await openTools(page);
  await page.reload();
  await notes.getByRole("button", { name: "Edit" }).click();
  await expect(page.locator("#note-label")).toHaveValue("Weekend hikers");
  await page.locator("#note-text").fill("Updated maps");
  await notes.getByRole("button", { name: "Save note" }).click();
  await expect(notes.getByText("Updated maps")).toBeVisible();
  await notes.getByRole("button", { name: "Clear notes" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(notes.getByText("Updated maps")).toBeVisible();
  await notes.getByRole("button", { name: "Clear notes" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Clear all" }).click();
  await expect(notes.getByRole("listitem")).toHaveCount(0);
  await expect(replies.getByText("Almost there!")).toBeVisible();
  await replies.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(replies.getByRole("listitem")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#reply-label")).toBeEnabled();
  await expect(page.getByRole("listitem")).toHaveCount(0);
});

test("conflicting edits in another dashboard do not overwrite a saved reply", async ({
  extension,
}) => {
  const first = await extension.openPage();
  await openTools(first);
  const second = await extension.openPage();
  await openTools(second);
  await save(first, "reply", "Pickup", "Meet at the station");
  await expect(first.getByText("Reply saved.")).toBeVisible();
  await save(second, "reply", "Pickup", "Next stop");
  await expect(second.getByRole("alert")).toContainText("another tab");
  await expect(second.locator("#reply-text")).toHaveValue("Next stop");
  await second.reload();
  await expect(second.getByText("Meet at the station")).toBeVisible();
  await expect(second.getByRole("listitem")).toHaveCount(1);
});
