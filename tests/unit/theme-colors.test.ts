import { expect, it } from "vitest";
import { accentInk } from "../../src/features/theme-colors";

it("chooses the higher-contrast foreground, including either side of the mid-gray cutoff", () => {
  for (const background of ["#000000", "#123456", "#0000ff", "#757575"]) {
    expect(accentInk(background)).toBe("#ffffff");
  }
  for (const background of ["#ffffff", "#FF0000", "#00ff00", "#767676"]) {
    expect(accentInk(background)).toBe("#000000");
  }
});
