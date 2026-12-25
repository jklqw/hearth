export * from "./security.js";
export * from "./server.js";

export interface PortProxyConfig {
  host: string;
  port: number;
  apiBaseUrl: string;
  previewDomain: string;
  defaultPublic: false;
}

export interface ServiceHealth {
  service: "@hearth/port-proxy";
  status: "ready" | "not_configured";
  mode: "skeleton";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): PortProxyConfig {
  const port = Number(env.PORT_PROXY_PORT ?? "3003");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT_PROXY_PORT: ${env.PORT_PROXY_PORT ?? ""}`);
  }
  return {
    host: env.PORT_PROXY_HOST ?? "127.0.0.1",
    port,
    apiBaseUrl: env.API_PUBLIC_URL ?? "http://127.0.0.1:3001",
    previewDomain: env.PREVIEW_DOMAIN ?? "preview.localhost",
    defaultPublic: false,
  };
}

export function getHealth(): ServiceHealth {
  return {
    service: "@hearth/port-proxy",
    status: "not_configured",
    mode: "skeleton",
  };
}
