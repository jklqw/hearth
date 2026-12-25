import { describe, expect, it } from "vitest";
import { API_PATHS, OPENAPI_VERSION, StrataClient, StrataError } from "./index.js";

describe("@hearth/strata-client", () => {
  it("exports OpenAPI v1.0.0 metadata and core paths", () => {
    expect(OPENAPI_VERSION).toBe("1.0.0");
    expect("/v1/sandboxes" in API_PATHS).toBe(true);
    expect("/v1/sandboxes/{id}/oom" in API_PATHS).toBe(true);
    expect("/v1/owners/{owner}/usage" in API_PATHS).toBe(true);
    expect("/v1/sandboxes/{id}/home/events" in API_PATHS).toBe(true);
  });

  it("requires baseUrl", () => {
    expect(() => new StrataClient({ baseUrl: "" })).toThrow("StrataClient requires baseUrl");
  });

  it("sends Idempotency-Key and decodes StrataError", async () => {
    let seenIdem = "";
    let seenAuth = "";
    const mockFetch: typeof globalThis.fetch = async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      seenAuth = headers.Authorization ?? "";
      if (String(url).endsWith("/checkpoints")) {
        seenIdem = headers["Idempotency-Key"] ?? "";
        return new Response(JSON.stringify({ job_id: "job_42" }), {
          status: 202,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          code: "capacity_exceeded",
          message: "no memory",
          request_id: "req_ts_1",
          details: { resource: "memory_mb" },
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      );
    };

    const client = new StrataClient({
      baseUrl: "http://127.0.0.1:8080/",
      token: "tok_test",
      fetch: mockFetch,
    });

    const job = await client.createCheckpoint(
      "sbx_1",
      { scope: "both" },
      { idempotencyKey: "k-1" },
    );
    expect(job.job_id).toBe("job_42");
    expect(seenIdem).toBe("k-1");
    expect(seenAuth).toBe("Bearer tok_test");

    await expect(client.startSandbox("sbx_1")).rejects.toMatchObject({
      name: "StrataError",
      status: 409,
      code: "capacity_exceeded",
      requestId: "req_ts_1",
      details: { resource: "memory_mb" },
    });

    try {
      await client.startSandbox("sbx_1");
      expect.unreachable("expected StrataError");
    } catch (err) {
      expect(err).toBeInstanceOf(StrataError);
      expect((err as StrataError).message).toContain("[request_id=req_ts_1]");
    }

    expect(client.terminalURL("sbx_1")).toBe("ws://127.0.0.1:8080/v1/sandboxes/sbx_1/terminal");
    expect(client.portTunnelURL("sbx_1", 3000)).toBe(
      "ws://127.0.0.1:8080/v1/sandboxes/sbx_1/ports/3000/tunnel",
    );
  });
});
