import { DOWNLOAD_SELECTORS as selectors, EXPORT_SELECTORS } from "../compatibility/selectors";
import type { DownloadOffer } from "../messaging/protocol";
import { activeModals, visible } from "./chat-tools";

const VIDEO_URL =
  /^blob:https:\/\/web\.whatsapp\.com\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/;
const VIDEO_LIMIT = 32 * 1024 * 1024;
const VIEWER = `:is(${selectors.status}, ${selectors.profile})`;
type Media = HTMLImageElement | HTMLVideoElement;

function currentMedia() {
  if (document.hidden) return null;
  const modals = activeModals();
  let current: { media: Media; kind: DownloadOffer["kind"] } | null = null;
  for (const media of document.querySelectorAll<Media>(
    `${VIEWER} :is(img, video), :is(img, video)${VIEWER}`,
  )) {
    if (media.closest(selectors.excluded) || !visible(media)) continue;
    const box = media.getBoundingClientRect();
    if (box.width < 96 || box.height < 96) continue;
    const profile = media.closest(selectors.profile);
    const status =
      media.parentElement?.closest(selectors.status) ?? media.closest(selectors.status);
    const viewer = profile ?? status;
    if (
      current ||
      !viewer ||
      (profile && status) ||
      !media.currentSrc ||
      modals.some((modal) => !modal.contains(media)) ||
      media.closest(EXPORT_SELECTORS.protected) ||
      viewer.querySelector(EXPORT_SELECTORS.protected)
    )
      return null;

    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (!top || !viewer.contains(top)) return null;
    if (media instanceof HTMLImageElement) {
      const pixels = media.naturalWidth * media.naturalHeight;
      if (!media.complete || !pixels || pixels > 16_000_000) return null;
      current = { media, kind: profile ? "profile-photo" : "status-photo" };
    } else {
      if (!status || media.readyState < 2 || !media.videoWidth || !VIDEO_URL.test(media.currentSrc))
        return null;
      current = { media, kind: "status-video" };
    }
  }
  return current;
}

function photo(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(image, 0, 0);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
}

async function video(source: string) {
  const id = VIDEO_URL.exec(source)?.[1];
  if (!id) return null;
  // Only read a local WhatsApp Blob. Never fetch a URL supplied by the viewer.
  const response = await fetch("blob:https://web.whatsapp.com/" + id, { redirect: "error" });
  const size = Number(response.headers.get("content-length"));
  if (!response.ok || !size || size > VIDEO_LIMIT) return null;
  const blob = await response.blob();
  if (blob.size !== size || blob.size < 12) return null;
  const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const type = blob.type.split(";")[0];
  if (type === "video/mp4" && String.fromCharCode(...head.slice(4, 8)) === "ftyp") return blob;
  if (type === "video/webm" && new DataView(head.buffer).getUint32(0) === 0x1a45dfa3) return blob;
  return null;
}

export class ViewerDownload {
  private candidate?: { media: WeakRef<Media>; source: string; offer: DownloadOffer };

  probe(): DownloadOffer | null {
    const current = currentMedia();
    if (!current) {
      this.stop();
      return null;
    }
    const { media, kind } = current;
    if (
      this.candidate?.media.deref() !== media ||
      this.candidate.source !== media.currentSrc ||
      this.candidate.offer.kind !== kind
    ) {
      this.candidate = {
        media: new WeakRef(media),
        source: media.currentSrc,
        offer: { kind, token: crypto.randomUUID() },
      };
    }
    return this.candidate.offer;
  }

  async save(token: string): Promise<boolean> {
    try {
      if (this.probe()?.token !== token) return false;
      const media = this.candidate?.media.deref();
      if (!media) return false;
      const file = await (media instanceof HTMLImageElement
        ? photo(media)
        : video(media.currentSrc));
      // The status may have advanced or the curtain may have closed over the tab.
      if (!file || this.candidate?.offer.token !== token || this.probe()?.token !== token)
        return false;
      const stem =
        this.candidate.offer.kind === "profile-photo" ? "secchats-profile" : "secchats-status";
      const extension = file.type.startsWith("video/") ? file.type.split(";")[0]!.slice(6) : "png";
      const link = document.createElement("a");
      link.download = stem + "." + extension;
      const url = URL.createObjectURL(file);
      link.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      link.click();
      return true;
    } catch {
      // An origin-tainted canvas or a revoked/streaming Blob is not downloadable.
      return false;
    }
  }

  stop() {
    this.candidate = undefined;
  }
}
