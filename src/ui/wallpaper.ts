import { MAX_WALLPAPER_BASE64_LENGTH } from "../settings/theme";

const prefix = "data:image/webp;base64,";
const maxBytes = 5 * 1024 * 1024;

// Read dimensions before asking the browser to allocate a full-size raster.
function dimensions(view: DataView, type: string): [number, number] {
  const word = (offset: number) => view.getUint32(offset);
  if (
    type === "image/png" &&
    word(0) === 0x89504e47 &&
    word(4) === 0x0d0a1a0a &&
    word(12) === 0x49484452
  )
    return [word(16), word(20)];
  if (type === "image/webp" && word(0) === 0x52494646 && word(8) === 0x57454250) {
    switch (word(12)) {
      case 0x56503858: // VP8X
        return [1 + (view.getUint32(24, true) & 0xffffff), 1 + (view.getUint32(26, true) >>> 8)];
      case 0x5650384c: {
        // VP8L
        const size = view.getUint32(21, true);
        return [1 + (size & 0x3fff), 1 + ((size >>> 14) & 0x3fff)];
      }
      case 0x56503820: // VP8
        return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff];
    }
  }
  if (type === "image/jpeg" && view.getUint16(0) === 0xffd8) {
    let i = 2;
    while (i < view.byteLength && view.getUint8(i++) === 0xff) {
      while (view.getUint8(i) === 0xff) i++;
      const marker = view.getUint8(i++);
      const length = view.getUint16(i);
      if (length < 2 || marker === 0xda || marker === 0xd9) break;
      if ([0xc0, 0xc1, 0xc2].includes(marker))
        return [view.getUint16(i + 5), view.getUint16(i + 3)];
      i += length;
    }
  }
  throw new Error("INVALID_WALLPAPER");
}

function checkSize(width: number, height: number) {
  if (!width || !height) throw new Error("INVALID_WALLPAPER");
  if (width > 8192 || height > 8192 || width * height > 24_000_000)
    throw new Error("WALLPAPER_TOO_LARGE");
}

export async function normalizeWallpaper(input: File | string): Promise<string> {
  let bitmap: ImageBitmap | undefined;
  try {
    let file: Blob;
    if (typeof input === "string") {
      if (!input.startsWith(prefix) || input.length > prefix.length + MAX_WALLPAPER_BASE64_LENGTH)
        throw new Error("INVALID_WALLPAPER");
      const bytes = Uint8Array.from(atob(input.slice(prefix.length)), (c) => c.charCodeAt(0));
      file = new Blob([bytes], { type: "image/webp" });
    } else file = input;
    if (file.size > maxBytes) throw new Error("WALLPAPER_TOO_LARGE");
    checkSize(...dimensions(new DataView(await file.arrayBuffer()), file.type));
    bitmap = await createImageBitmap(file);
    checkSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("INVALID_WALLPAPER");
    for (const limit of [1600, 1080, 720, 480]) {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/webp", 0.8);
      if (url.startsWith(prefix) && url.length <= prefix.length + MAX_WALLPAPER_BASE64_LENGTH)
        return url;
    }
    throw new Error("WALLPAPER_TOO_LARGE");
  } catch (error) {
    if (error instanceof Error && error.message === "WALLPAPER_TOO_LARGE") throw error;
    throw new Error("INVALID_WALLPAPER");
  } finally {
    bitmap?.close();
  }
}
