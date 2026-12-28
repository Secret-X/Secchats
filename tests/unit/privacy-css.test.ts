import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("privacy content stylesheet", () => {
  it("uses only namespaced markers and reveal states", async () => {
    const css = await readFile(path.resolve("src/features/privacy.css"), "utf8");
    expect(css).toContain('data-secchats-enabled="true"');
    expect(css).toContain('data-secchats-reveal="hover"');
    expect(css).not.toContain("https://");
    expect(css).not.toContain("<all_urls>");
  });
});
