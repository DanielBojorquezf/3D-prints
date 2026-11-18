import { readFileSync } from "node:fs";
import { colors } from "@impresiones/shared";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8").toLowerCase();

describe("store tokens in CSS", () => {
  it("includes every spec color", () => {
    for (const hex of Object.values(colors)) {
      expect(css).toContain(hex.toLowerCase());
    }
  });
});
