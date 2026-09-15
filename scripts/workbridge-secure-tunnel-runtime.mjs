import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import powerShellRunner from "../desktop/monitor/powershell.cjs";

const ACTIONS = new Set(["connect", "ensure", "status", "stop"]);
const TUNNEL_ID = /^tunnel_[0-9a-f]{32}$/;
const ALIAS = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function parseArguments(argv) {
  const [action, ...rest] = argv;
  if (!ACTIONS.has(action)) {
    throw new Error(`Unsupported Secure Tunnel action: ${action || "(missing)"}.`);
  }
  let alias = "workbridge-mcp";
  let tunnelId;
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (token === "--alias" || token === "-Alias") {
      alias = rest[++index];
      if (alias === undefined) throw new Error("Secure Tunnel alias value is required.");
    } else if (token === "--tunnel-id" || token === "-TunnelId") {
      tunnelId = rest[++index];
      if (tunnelId === undefined) throw new Error("Secure Tunnel tunnel ID value is required.");
    }
    else throw new Error(`Unsupported Secure Tunnel argument: ${token}.`);
  }
  if (typeof alias !== "string" || !ALIAS.test(alias)) {
    throw new Error("Secure Tunnel alias must be a short path-free identifier.");
  }
  if (tunnelId !== undefined && !TUNNEL_ID.test(tunnelId)) {
    throw new Error("Invalid tunnel ID. Expected tunnel_ followed by 32 lowercase hexadecimal characters.");
  }
  return { action, alias, tunnelId };
}

export function resolveProfileDirectory(environment = process.env, platform = process.platform, home = homedir()) {
  if (environment.WORKBRIDGE_TUNNEL_PROFILE_DIR?.trim()) {
    return path.resolve(environment.WORKBRIDGE_TUNNEL_PROFILE_DIR.trim());
  }
  if (platform === "win32") {
    const appData = environment.APPDATA?.trim();
    if (!appData) throw new Error("APPDATA is required for the Windows Secure Tunnel profile directory.");
    return path.join(appData, "@workbridge", "secure-tunnel", "profiles");
  }
  const configRoot = environment.XDG_CONFIG_HOME?.trim() || path.join(home, ".config");
  return path.join(configRoot, "@workbridge", "secure-tunnel", "profiles");
}

export function resolveTunnelClient(environment = process.env, platform = process.platform, home = homedir()) {
  const configured = environment.WORKBRIDGE_TUNNEL_CLIENT_PATH?.trim();
  if (configured) return configured;
  return path.join(
    home,
    "Documents",
    "Intelligence Works",
    "tools",
    "openai-tunnel-client",
    platform === "win32" ? "tunnel-client.exe" : "tunnel-client",
  );
}

function runProcess(command, args, { environment = process.env, allowFailure = false, inherit = false } = {}) {
  const result = spawnSync(command, args, {
    env: environment,
    encoding: "utf8",
    stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (!allowFailure && result.status !== 0) {
    const message = String(result.stderr || "").trim();
    throw new Error(message || `${path.basename(command)} exited with ${result.status ?? "unknown"}.`);
  }
  return result;
}

function parseStatus(result) {
  if (result.status !== 0 || !String(result.stdout || "").trim()) return undefined;
  try {
    return JSON.parse(String(result.stdout));
  } catch {
    return undefined;
  }
}

function readProfileTunnelId(profilePath) {
  if (!existsSync(profilePath)) return undefined;
  const match = readFileSync(profilePath, "utf8").match(/tunnel_[0-9a-f]{32}/);
  return match?.[0];
}

function loadControlPlaneKey(environment, home) {
  const existing = environment.CONTROL_PLANE_API_KEY?.trim();
  if (existing) return existing;
  const secretFile = environment.WORKBRIDGE_SOPS_SECRET_FILE?.trim()
    || path.join(home, ".config", "sops", "secrets", "global.sops.json");
  if (!existsSync(secretFile)) return undefined;
  const sops = environment.SOPS_BINARY?.trim() || "sops";
  let result;
  try {
    result = runProcess(sops, ["decrypt", secretFile], { environment, allowFailure: true });
  } catch {
    return undefined;
  }
  if (result.status !== 0) return undefined;
  try {
    const value = JSON.parse(String(result.stdout || ""));
    const key = value?.CONTROL_PLANE_API_KEY;
    return typeof key === "string" && key.trim() ? key.trim() : undefined;
  } catch {
    return undefined;
  }
}

function runWindows(parsed, environment, projectRoot) {
  const script = path.join(projectRoot, "scripts", "workbridge-secure-tunnel-runtime-windows.ps1");
  const args = [
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    script,
    "-Action",
    parsed.action,
    "-Alias",
    parsed.alias,
  ];
  if (parsed.tunnelId) args.push("-TunnelId", parsed.tunnelId);
  const result = runProcess(powerShellRunner.resolvePowerShellExecutable(), args, {
    environment,
    inherit: true,
    allowFailure: true,
  });
  return result.status ?? 1;
}

function runPortable(parsed, environment, platform, home) {
  if (platform !== "darwin" && platform !== "linux") {
    throw new Error(`Secure Tunnel runtime is not supported on ${platform}.`);
  }
  const profileDir = resolveProfileDirectory(environment, platform, home);
  const profilePath = path.join(profileDir, `${parsed.alias}.yaml`);
  let tunnelId = parsed.tunnelId;

  if (parsed.action === "ensure" && !tunnelId && !existsSync(profilePath)) {
    process.stdout.write(`${JSON.stringify({ configured: false, ready: false, skipped: true })}\n`);
    return 0;
  }

  const client = resolveTunnelClient(environment, platform, home);
  if (!existsSync(client)) {
    throw new Error(`tunnel-client was not found at ${client}. Set WORKBRIDGE_TUNNEL_CLIENT_PATH to override it.`);
  }

  if (parsed.action === "status" || parsed.action === "stop") {
    const result = runProcess(client, ["runtimes", parsed.action, parsed.alias, "--json"], {
      environment,
      inherit: true,
      allowFailure: true,
    });
    return result.status ?? 1;
  }

  if (parsed.action === "ensure") {
    const statusResult = runProcess(client, ["runtimes", "status", parsed.alias, "--json"], {
      environment,
      allowFailure: true,
    });
    const status = parseStatus(statusResult);
    if (status?.ready === true) {
      process.stdout.write(String(statusResult.stdout));
      return 0;
    }
    if (!tunnelId && typeof status?.tunnel_id === "string" && TUNNEL_ID.test(status.tunnel_id)) {
      tunnelId = status.tunnel_id;
    }
    tunnelId ||= readProfileTunnelId(profilePath);
  }

  const key = loadControlPlaneKey(environment, home);
  if (!key) {
    throw new Error("CONTROL_PLANE_API_KEY is required to start Secure Tunnel. Configure it in the shared SOPS secrets file or provide a process-level override.");
  }
  if (!tunnelId) {
    throw new Error("TunnelId is required. Run tunnel:launch once with --tunnel-id to configure the managed Secure Tunnel.");
  }
  if (!TUNNEL_ID.test(tunnelId)) {
    throw new Error("Invalid tunnel ID. Expected tunnel_ followed by 32 lowercase hexadecimal characters.");
  }

  const childEnvironment = { ...environment, CONTROL_PLANE_API_KEY: key };
  runProcess(client, [
    "runtimes",
    "connect",
    "--alias",
    parsed.alias,
    "--profile",
    parsed.alias,
    "--profile-dir",
    profileDir,
    "--mcp-server-url",
    environment.WORKBRIDGE_MCP_SERVER_URL?.trim() || "http://127.0.0.1:7676/mcp",
    "--runtime-api-key",
    "env:CONTROL_PLANE_API_KEY",
    "--tunnel-client-bin",
    client,
    "--json",
    "--tunnel-id",
    tunnelId,
  ], { environment: childEnvironment });

  const finalStatus = runProcess(client, ["runtimes", "status", parsed.alias, "--json"], {
    environment: childEnvironment,
  });
  if (parsed.action === "ensure" && parseStatus(finalStatus)?.ready !== true) {
    throw new Error("Secure Tunnel runtime did not become ready after reconnect.");
  }
  process.stdout.write(String(finalStatus.stdout));
  return 0;
}

export function runSecureTunnelRuntime(argv = process.argv.slice(2), {
  environment = process.env,
  platform = process.platform,
  home = homedir(),
  projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
} = {}) {
  const parsed = parseArguments(argv);
  return platform === "win32"
    ? runWindows(parsed, environment, projectRoot)
    : runPortable(parsed, environment, platform, home);
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = runSecureTunnelRuntime();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
