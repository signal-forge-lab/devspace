import assert from "node:assert/strict";
import path from "node:path";
import {
  parseArguments,
  resolveProfileDirectory,
  resolveTunnelClient,
} from "./workbridge-secure-tunnel-runtime.mjs";

assert.deepEqual(parseArguments(["ensure"]), {
  action: "ensure",
  alias: "workbridge-mcp",
  tunnelId: undefined,
});
assert.deepEqual(parseArguments([
  "connect",
  "--alias",
  "mac-workbridge",
  "--tunnel-id",
  "tunnel_0123456789abcdef0123456789abcdef",
]), {
  action: "connect",
  alias: "mac-workbridge",
  tunnelId: "tunnel_0123456789abcdef0123456789abcdef",
});
assert.deepEqual(parseArguments([
  "connect",
  "-Alias",
  "windows-compatible",
  "-TunnelId",
  "tunnel_0123456789abcdef0123456789abcdef",
]), {
  action: "connect",
  alias: "windows-compatible",
  tunnelId: "tunnel_0123456789abcdef0123456789abcdef",
});
assert.throws(() => parseArguments(["delete"]), /Unsupported Secure Tunnel action/);
assert.throws(() => parseArguments(["connect", "--alias", "../bad"]), /alias/);
assert.throws(() => parseArguments(["connect", "--alias"]), /alias value/);
assert.throws(() => parseArguments(["connect", "--tunnel-id"]), /tunnel ID value/);

assert.equal(
  resolveProfileDirectory({ APPDATA: "C:\\Users\\test\\AppData\\Roaming" }, "win32", "C:\\Users\\test"),
  path.join("C:\\Users\\test\\AppData\\Roaming", "@workbridge", "secure-tunnel", "profiles"),
);
assert.equal(
  resolveProfileDirectory({ XDG_CONFIG_HOME: "/tmp/config" }, "darwin", "/Users/test"),
  path.join("/tmp/config", "@workbridge", "secure-tunnel", "profiles"),
);
assert.equal(
  resolveProfileDirectory({}, "darwin", "/Users/test"),
  path.join("/Users/test", ".config", "@workbridge", "secure-tunnel", "profiles"),
);

assert.equal(
  resolveTunnelClient({ WORKBRIDGE_TUNNEL_CLIENT_PATH: "/opt/workbridge/tunnel-client" }, "darwin", "/Users/test"),
  "/opt/workbridge/tunnel-client",
);
assert.equal(
  resolveTunnelClient({}, "darwin", "/Users/test"),
  path.join("/Users/test", "Documents", "Intelligence Works", "tools", "openai-tunnel-client", "tunnel-client"),
);

console.log("portable secure tunnel runtime tests passed");
