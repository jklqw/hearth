export * from "./security.js";
export * from "./server.js";

export interface SshGatewayConfig {
  host: string;
  port: number;
  apiBaseUrl: string;
  allowPasswordAuth: false;
  allowPortForwarding: false;
  allowAgentForwarding: false;
  allowX11Forwarding: false;
}

export interface ServiceHealth {
  service: "@hearth/ssh-gateway";
  status: "ready" | "not_configured";
  mode: "skeleton";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): SshGatewayConfig {
  const port = Number(env.SSH_GATEWAY_PORT ?? "2222");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid SSH_GATEWAY_PORT: ${env.SSH_GATEWAY_PORT ?? ""}`);
  }
  return {
    host: env.SSH_GATEWAY_HOST ?? "127.0.0.1",
    port,
    apiBaseUrl: env.API_PUBLIC_URL ?? "http://127.0.0.1:3001",
    allowPasswordAuth: false,
    allowPortForwarding: false,
    allowAgentForwarding: false,
    allowX11Forwarding: false,
  };
}

export function getHealth(): ServiceHealth {
  return {
    service: "@hearth/ssh-gateway",
    status: "not_configured",
    mode: "skeleton",
  };
}
