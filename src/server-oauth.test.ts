import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadConfig } from "./config.js";
import { SqliteOAuthStore } from "./oauth-store.js";
import { createServer } from "./server.js";
import { writeTestDevspaceConfig } from "./test-support/config.test.js";

test("HTTP MCP enforces the canonical bearer resource", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "devspace-http-oauth-"));
  const canonical = "https://agent.example.com/mcp";
  const config = loadConfig(writeTestDevspaceConfig(join(root, "config"), {
    server: { publicBaseUrl: "https://agent.example.com" },
    storage: { stateDir: join(root, "state") },
    workspaces: { allowedRoots: [root] },
    logging: { level: "silent" },
  }));
  assert.ok(config.oauth);
  const store = new SqliteOAuthStore(config.stateDir);
  const client = store.registerClient({
    redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"],
  }, config.oauth.allowedRedirectHosts, config.oauth.clientRegistrationKey);
  const cases = [
    { resource: canonical, accepted: true },
    { resource: "https://tunnel.example.com/v1/mcp/tunnel_123", accepted: false },
    { resource: "https://tunnel.example.com/v1/mcp/other", accepted: false },
  ];
  for (const { resource } of cases) {
    store.saveAccessToken(createHash("sha256").update(resource).digest("base64url"), {
      clientId: client.client_id, scopes: ["devspace"],
      expiresAt: Math.floor(Date.now() / 1000) + 3600, resource,
    });
  }
  store.close();
  const running = createServer(config);
  const listener = running.app.listen(0, "127.0.0.1");
  t.after(async () => {
    await running.close();
    listener.closeAllConnections();
    await new Promise<void>((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
    await rm(root, { recursive: true, force: true });
  });
  await once(listener, "listening");
  const address = listener.address();
  assert.ok(address && typeof address !== "string");
  for (const { resource, accepted } of cases) {
    const response: Response = await fetch(`http://127.0.0.1:${address.port}/mcp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resource}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "resource-test", version: "1.0.0" } },
      }),
      signal: AbortSignal.timeout(5000),
    });
    const body = await response.text();
    assert.equal(response.status, accepted ? 200 : 401, `${resource}: ${body}`);
    if (accepted) assert.match(body, /"serverInfo"/);
  }
});

test("local OAuth introspection reports active and inactive bearer tokens", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "devspace-oauth-introspection-"));
  const canonical = "https://agent.example.com/mcp";
  const config = loadConfig(writeTestDevspaceConfig(join(root, "config"), {
    server: { publicBaseUrl: "https://agent.example.com" },
    storage: { stateDir: join(root, "state") },
    workspaces: { allowedRoots: [root] },
    logging: { level: "silent" },
  }));
  assert.ok(config.oauth);

  const token = "opaque-test-access-token";
  const store = new SqliteOAuthStore(config.stateDir);
  const client = store.registerClient({
    redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"],
  }, config.oauth.allowedRedirectHosts, config.oauth.clientRegistrationKey);
  store.saveAccessToken(createHash("sha256").update(token).digest("base64url"), {
    clientId: client.client_id,
    scopes: ["devspace"],
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    resource: canonical,
  });
  store.close();

  const running = createServer(config);
  const listener = running.monitorApp.listen(0, "127.0.0.1");
  t.after(async () => {
    await running.close();
    listener.closeAllConnections();
    await new Promise<void>((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
    await rm(root, { recursive: true, force: true });
  });
  await once(listener, "listening");
  const address = listener.address();
  assert.ok(address && typeof address !== "string");

  const introspect = async (candidate: string) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/oauth/introspect`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: candidate }),
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    return response.json() as Promise<Record<string, unknown>>;
  };

  const active = await introspect(token);
  assert.equal(active.active, true);
  assert.equal(active.client_id, client.client_id);
  assert.equal(active.scope, "devspace");
  assert.equal(active.aud, canonical);
  assert.equal(typeof active.exp, "number");

  assert.deepEqual(await introspect("invalid-token"), { active: false });
});

test("secure tunnel mode exposes OAuth authority only on the loopback monitor app", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "devspace-tunnel-oauth-authority-"));
  const config = loadConfig(writeTestDevspaceConfig(join(root, "config"), {
    server: {
      publicBaseUrl: "https://auth.example.com",
      mcpConnectionMode: "openai-secure-mcp-tunnel",
    },
    storage: { stateDir: join(root, "state") },
    workspaces: { allowedRoots: [root] },
    logging: { level: "silent" },
  }));
  assert.equal(config.oauth, undefined);
  assert.ok(config.oauthAuthority);

  const running = createServer(config);
  const main = running.app.listen(0, "127.0.0.1");
  const monitor = running.monitorApp.listen(0, "127.0.0.1");
  t.after(async () => {
    await running.close();
    main.closeAllConnections();
    monitor.closeAllConnections();
    await Promise.all([
      new Promise<void>((resolve, reject) => main.close((error) => error ? reject(error) : resolve())),
      new Promise<void>((resolve, reject) => monitor.close((error) => error ? reject(error) : resolve())),
    ]);
    await rm(root, { recursive: true, force: true });
  });
  await Promise.all([once(main, "listening"), once(monitor, "listening")]);
  const mainAddress = main.address();
  const monitorAddress = monitor.address();
  assert.ok(mainAddress && typeof mainAddress !== "string");
  assert.ok(monitorAddress && typeof monitorAddress !== "string");

  const metadataPath = "/.well-known/oauth-authorization-server";
  const mainMetadata = await fetch(`http://127.0.0.1:${mainAddress.port}${metadataPath}`);
  assert.equal(mainMetadata.status, 404);

  const monitorMetadata = await fetch(`http://127.0.0.1:${monitorAddress.port}${metadataPath}`);
  assert.equal(monitorMetadata.status, 200, await monitorMetadata.clone().text());
  const metadata = await monitorMetadata.json() as { issuer?: string; authorization_endpoint?: string };
  assert.equal(metadata.issuer, "https://auth.example.com/");
  assert.equal(metadata.authorization_endpoint, "https://auth.example.com/authorize");
});
