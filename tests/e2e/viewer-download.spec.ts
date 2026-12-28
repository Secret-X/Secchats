import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function openPhoto(chat: Page, kind: "status" | "profile") {
  await chat.evaluate(async (kind) => {
    const viewer = document.createElement("div");
    viewer.dataset.testid = kind === "status" ? "status-viewer" : "profile-photo-viewer";
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "teal";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const photo = new Image();
    photo.src = canvas.toDataURL();
    viewer.append(photo);
    document.querySelector("#app")!.prepend(viewer);
    await photo.decode();
  }, kind);
}

async function download(chat: Page, popup: Page, name: string, filename: string) {
  const pending = chat.waitForEvent("download");
  await popup.getByRole("button", { name, exact: true }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe(filename);
  return readFile(await file.path());
}

for (const kind of ["status", "profile"] as const) {
  test(`the open ${kind} photo downloads as a PNG without contact metadata`, async ({
    extension,
  }) => {
    const popup = await extension.context.newPage();
    const chat = await extension.openWhatsApp();
    await openPhoto(chat, kind);
    await popup.goto(extension.origin + "/popup.html");
    const bytes = await download(chat, popup, `Download ${kind} photo`, `secchats-${kind}.png`);
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([320, 320]);
    expect(bytes.includes("Fixture contact")).toBe(false);
  });
}

// One second of solid teal, no audio. FFmpeg color=c=teal:s=192x192:r=5:d=1, VP8 WebM / VP9 MP4.
for (const format of ["webm", "mp4"]) {
  test(`a loaded local ${format} status downloads without transcoding`, async ({ extension }) => {
    const popup = await extension.context.newPage();
    const chat = await extension.openWhatsApp();
    const bytes = await readFile("tests/fixtures/status." + format);
    await chat.evaluate(
      ({ source, format }) => {
        const blob = new Blob([new Uint8Array(source)], { type: "video/" + format });
        const viewer = document.createElement("div");
        viewer.setAttribute("data-animate-status-viewer", "");
        const video = document.createElement("video");
        video.dataset.testid = "status-video";
        video.preload = "auto";
        video.src = URL.createObjectURL(blob);
        viewer.append(video);
        document.querySelector("#app")!.prepend(viewer);
      },
      { source: Array.from(bytes), format },
    );
    await expect
      .poll(() => chat.locator("video").evaluate((node: HTMLVideoElement) => node.readyState))
      .toBeGreaterThanOrEqual(2);
    await popup.goto(extension.origin + "/popup.html");
    const file = await download(chat, popup, "Download status video", "secchats-status." + format);
    expect(file).toEqual(bytes);
  });
}

test("ordinary, protected and ambiguous media never offer a viewer download", async ({
  extension,
}) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  const checkUnavailable = async () => {
    await popup.goto(extension.origin + "/popup.html");
    await expect(popup.getByRole("button", { name: "Hide chats now" })).toBeVisible();
    await expect(popup.getByRole("button", { name: /^Download (status|profile)/ })).toHaveCount(0);
  };
  await checkUnavailable();
  await openPhoto(chat, "status");
  const viewer = chat.getByTestId("status-viewer");
  await viewer.evaluate((node) => node.setAttribute("data-view-once", "true"));
  await checkUnavailable();
  await viewer.evaluate(async (node) => {
    node.removeAttribute("data-view-once");
    const duplicate = node.querySelector("img")!.cloneNode(true) as HTMLImageElement;
    node.append(duplicate);
    await duplicate.decode();
  });
  await checkUnavailable();
});

test("a stale popup cannot download the next status after auto-advance", async ({ extension }) => {
  const popup = await extension.context.newPage();
  const chat = await extension.openWhatsApp();
  await openPhoto(chat, "status");
  await popup.goto(extension.origin + "/popup.html");
  const button = popup.getByRole("button", { name: "Download status photo" });
  await expect(button).toBeVisible();
  let downloaded = false;
  chat.on("download", () => {
    downloaded = true;
  });
  await chat
    .getByTestId("status-viewer")
    .locator("img")
    .evaluate(async (photo: HTMLImageElement) => {
      const replacement = document.createElement("canvas");
      replacement.width = replacement.height = 320;
      photo.src = replacement.toDataURL();
      await photo.decode();
    });
  await button.click();
  await expect(popup.getByRole("alert")).toBeVisible();
  expect(downloaded).toBe(false);
});
