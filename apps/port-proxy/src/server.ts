import {
  createServer,
  request as httpRequest,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { Duplex } from "node:stream";
import WebSocket from "ws";

const WS_OPEN = 1;

export interface ResolvedPortRoute {
  routeId: string;
  sandboxId: string;
  strataSandboxId: string;
  ownerId: string;
  port: number;
  subdomain: string;
  isPublic: boolean;
  sandboxState?: string | undefined;
}

export interface TunnelEndpoint {
  url: string;
  headers?: Record<string, string> | undefined;
}

export interface AuthenticatedCaller {
  userId: string;
}

export interface PortProxyDeps {
  previewDomain: string;
  resolveRoute(subdomain: string): Promise<ResolvedPortRoute | null>;
  authenticateRequest(req: IncomingMessage): Promise<AuthenticatedCaller | null>;
  buildTunnelEndpoint(strataSandboxId: string, port: number): TunnelEndpoint;
  wakeSandbox?(ownerId: string, sandboxId: string): Promise<void>;
  upstreamTimeoutMs?: number | undefined;
  /** Optional raw-header sanitizer hooks (hardened in H039 security.ts). */
  sanitizeRequestHeaders?(headers: IncomingHttpHeaders, route: ResolvedPortRoute): Record<string, string | string[]>;
  sanitizeResponseHeaders?(headers: IncomingHttpHeaders, route: ResolvedPortRoute): Record<string, string | string[]>;
}

/**
 * Extracts the single subdomain label from a Host header matching `<label>.<previewDomain>`.
 */
export function extractPreviewSubdomain(
  hostHeader: string | undefined,
  previewDomain: string,
): string | null {
  if (!hostHeader) return null;
  const hostNoPort = hostHeader.split(":")[0]?.trim().toLowerCase() ?? "";
  const base = previewDomain.trim().toLowerCase().replace(/^\.+|\.+$/g, "");
  const suffix = `.${base}`;
  if (!hostNoPort.endsWith(suffix)) return null;
  const label = hostNoPort.slice(0, -suffix.length);
  if (!label || label.includes(".")) return null;
  return label;
}

/**
 * Wraps a Strata binary TCP-over-WebSocket tunnel as a Node `Duplex` stream so
 * Node's standard `http.request` can speak RFC-compliant HTTP/1.1 through it.
 */
function openTunnelDuplex(endpoint: TunnelEndpoint, timeoutMs: number): Promise<Duplex> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(endpoint.url, {
      ...(endpoint.headers ? { headers: endpoint.headers } : {}),
      handshakeTimeout: timeoutMs,
    });
    let settled = false;

    const duplex = new Duplex({
      read() {
        // Data is pushed directly by ws "message" events.
      },
      write(chunk: Buffer | string, encoding, callback) {
        if (ws.readyState !== WS_OPEN) {
          callback(new Error("Tunnel WebSocket is not open"));
          return;
        }
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding);
        ws.send(buf, { binary: true }, (err) => callback(err ?? undefined));
      },
      final(callback) {
        if (ws.readyState === WS_OPEN || ws.readyState === 0) {
          try {
            ws.close(1000, "done");
          } catch {
            // Ignore close errors.
          }
        }
        callback();
      },
      destroy(err, callback) {
        if (ws.readyState === WS_OPEN || ws.readyState === 0) {
          try {
            ws.terminate();
          } catch {
            // Ignore terminate errors.
          }
        }
        callback(err);
      },
    });

    ws.on("open", () => {
      if (!settled) {
        settled = true;
        resolve(duplex);
      }
    });

    ws.on("message", (data: Buffer | string) => {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
      duplex.push(buf);
    });

    ws.on("close", () => {
      if (!settled) {
        settled = true;
        reject(new Error("Tunnel closed before open"));
        return;
      }
      duplex.push(null);
      if (!duplex.destroyed) duplex.destroy();
    });

    ws.on("error", (err: Error) => {
      if (!settled) {
        settled = true;
        reject(err);
        return;
      }
      duplex.destroy(err);
    });
  });
}

function sendJson(res: ServerResponse, status: number, code: string, message: string): void {
  const body = Buffer.from(JSON.stringify({ error: { code, message } }));
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": String(body.length),
  });
  res.end(body);
}

function sendRawHttpError(socket: Duplex, status: number, reason: string): void {
  if (socket.destroyed) return;
  socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

function defaultCopyHeaders(headers: IncomingHttpHeaders): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/**
 * Creates Hearth's HTTP + WebSocket preview port proxy routing requests over
 * Strata's binary TCP-over-WebSocket tunnel (`/v1/sandboxes/{id}/ports/{port}/tunnel`).
 * Routes are private by default unless `route.isPublic === true`.
 */
export function createPortProxyServer(deps: PortProxyDeps): Server {
  const timeoutMs = deps.upstreamTimeoutMs ?? 15_000;
  const sanitizeReq = deps.sanitizeRequestHeaders ?? ((h) => defaultCopyHeaders(h));
  const sanitizeRes = deps.sanitizeResponseHeaders ?? ((h) => defaultCopyHeaders(h));

  async function authorize(
    req: IncomingMessage,
    subdomain: string,
  ): Promise<{ ok: true; route: ResolvedPortRoute } | { ok: false; status: number; code: string; message: string }> {
    const route = await deps.resolveRoute(subdomain);
    if (!route) {
      return { ok: false, status: 404, code: "route_not_found", message: "Preview route not found" };
    }
    if (!route.isPublic) {
      const caller = await deps.authenticateRequest(req);
      if (!caller) {
        return { ok: false, status: 401, code: "unauthenticated", message: "Authentication required" };
      }
      if (caller.userId !== route.ownerId) {
        return { ok: false, status: 403, code: "forbidden", message: "Access denied" };
      }
    }
    if (deps.wakeSandbox && route.sandboxState && route.sandboxState !== "running") {
      await deps.wakeSandbox(route.ownerId, route.sandboxId);
    }
    return { ok: true, route };
  }

  const server = createServer(async (req, res) => {
    const subdomain = extractPreviewSubdomain(req.headers.host, deps.previewDomain);
    if (!subdomain) {
      sendJson(res, 404, "route_not_found", "Unknown preview host");
      return;
    }

    let auth: Awaited<ReturnType<typeof authorize>>;
    try {
      auth = await authorize(req, subdomain);
    } catch {
      sendJson(res, 502, "upstream_error", "Failed to authorize or wake sandbox");
      return;
    }
    if (!auth.ok) {
      sendJson(res, auth.status, auth.code, auth.message);
      return;
    }

    const { route } = auth;
    let tunnel: Duplex;
    try {
      tunnel = await openTunnelDuplex(
        deps.buildTunnelEndpoint(route.strataSandboxId, route.port),
        timeoutMs,
      );
    } catch {
      sendJson(res, 502, "tunnel_unavailable", "Failed to connect to sandbox port tunnel");
      return;
    }

    const outHeaders = sanitizeReq(req.headers, route);
    outHeaders.connection = "close";
    outHeaders.host = `127.0.0.1:${route.port}`;

    const proxyReq = httpRequest(
      {
        host: "127.0.0.1",
        port: route.port,
        path: req.url ?? "/",
        method: req.method ?? "GET",
        headers: outHeaders,
        createConnection: () => tunnel as unknown as ReturnType<typeof import("node:net").createConnection>,
        timeout: timeoutMs,
      },
      (proxyRes) => {
        const resHeaders = sanitizeRes(proxyRes.headers, route);
        res.writeHead(proxyRes.statusCode ?? 502, resHeaders);
        proxyRes.pipe(res);
      },
    );

    proxyReq.on("error", () => {
      if (!res.headersSent) {
        sendJson(res, 502, "upstream_error", "Upstream sandbox response failed");
      } else if (!res.writableEnded) {
        res.end();
      }
      tunnel.destroy();
    });

    req.on("aborted", () => {
      proxyReq.destroy();
      tunnel.destroy();
    });

    req.pipe(proxyReq);
  });

  server.on("upgrade", async (req, clientSocket, head) => {
    const subdomain = extractPreviewSubdomain(req.headers.host, deps.previewDomain);
    if (!subdomain) {
      sendRawHttpError(clientSocket, 404, "Not Found");
      return;
    }

    let auth: Awaited<ReturnType<typeof authorize>>;
    try {
      auth = await authorize(req, subdomain);
    } catch {
      sendRawHttpError(clientSocket, 502, "Bad Gateway");
      return;
    }
    if (!auth.ok) {
      sendRawHttpError(
        clientSocket,
        auth.status,
        auth.status === 401 ? "Unauthorized" : auth.status === 403 ? "Forbidden" : "Not Found",
      );
      return;
    }

    const { route } = auth;
    let tunnel: Duplex;
    try {
      tunnel = await openTunnelDuplex(
        deps.buildTunnelEndpoint(route.strataSandboxId, route.port),
        timeoutMs,
      );
    } catch {
      sendRawHttpError(clientSocket, 502, "Bad Gateway");
      return;
    }

    // Re-serialize HTTP Upgrade request with sanitized headers over raw TCP tunnel.
    const outHeaders = sanitizeReq(req.headers, route);
    outHeaders.host = `127.0.0.1:${route.port}`;
    const lines = [`${req.method ?? "GET"} ${req.url ?? "/"} HTTP/1.1`];
    for (const [k, v] of Object.entries(outHeaders)) {
      if (Array.isArray(v)) {
        for (const item of v) lines.push(`${k}: ${item}`);
      } else {
        lines.push(`${k}: ${v}`);
      }
    }
    lines.push("", "");
    tunnel.write(Buffer.from(lines.join("\r\n"), "latin1"));
    if (head && head.length > 0) {
      tunnel.write(head);
    }

    const cleanup = () => {
      if (!tunnel.destroyed) tunnel.destroy();
      if (!clientSocket.destroyed) clientSocket.destroy();
    };
    tunnel.on("error", cleanup);
    clientSocket.on("error", cleanup);
    tunnel.on("close", cleanup);
    clientSocket.on("close", cleanup);

    clientSocket.pipe(tunnel);
    tunnel.pipe(clientSocket);
  });

  return server;
}
