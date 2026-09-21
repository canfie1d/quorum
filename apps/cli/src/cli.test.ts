import { describe, expect, it } from "vitest";
import { emptyHarness } from "@table/schema";
import { createApp } from "./server.js";

describe("cli app", () => {
  it("exports a hono app factory", () => {
    const app = createApp({ root: "/tmp" });
    expect(typeof app.fetch).toBe("function");
    expect(emptyHarness().version).toBe(1);
  });
});
