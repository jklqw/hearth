import { describe, expect, it } from "vitest";
import { getHealth, loadConfig } from "./index.js";

describe("@hearth/sync-worker skeleton", () => {
  it("loads defaults with symlink following disabled", () => {
    const cfg = loadConfig({});
    expect(cfg.strataBaseUrl).toBe("http://127.0.0.1:8080");
    expect(cfg.driveApiUrl).toBe("http://127.0.0.1:8000");
    expect(cfg.followSymlinks).toBe(false);
  });

  it("reports skeleton health status", () => {
    expect(getHealth()).toEqual({
      service: "@hearth/sync-worker",
      status: "not_configured",
      mode: "skeleton",
    });
  });
});
