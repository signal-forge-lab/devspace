import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { InvalidTokenError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { SingleUserOAuthProvider } from "./oauth-provider.js";
import type { OAuthConfig } from "./oauth-provider.js";

const staticToken = "static-token-for-tests-0123456789abcdef";

const baseConfig: OAuthConfig = {
  ownerToken: "test-owner-token-that-is-long-enough",
  accessTokenTtlSeconds: 3600,
  refreshTokenTtlSeconds: 2592000,
  scopes: ["devspace"],
  allowedResourceUrls: [],
  allowedRedirectHosts: ["chatgpt.com"],
};

const serverUrl = new URL("https://agent.example.com/mcp");

async function fixture(t: TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "devspace-oauth-static-test-"));
  t.after(async () => {
    await rm(root, { recursive: true, force: true });
  });

  return root;
}

test("a configured static API token is accepted without an OAuth flow", async (t) => {
  const stateDir = join(await fixture(t), "state");
  const provider = new SingleUserOAuthProvider(
    { ...baseConfig, staticApiToken: staticToken },
    serverUrl,
    stateDir,
  );

  try {
    const info = await provider.verifyAccessToken(staticToken);
    assert.equal(info.clientId, "static-api-token");
    assert.deepEqual(info.scopes, ["devspace"]);
    assert.ok(info.expiresAt && info.expiresAt > Math.floor(Date.now() / 1000));
    assert.equal(info.resource?.href, serverUrl.href);
  } finally {
    provider.close();
  }
});

test("other tokens are still rejected when a static API token is configured", async (t) => {
  const stateDir = join(await fixture(t), "state");
  const provider = new SingleUserOAuthProvider(
    { ...baseConfig, staticApiToken: staticToken },
    serverUrl,
    stateDir,
  );

  try {
    await assert.rejects(provider.verifyAccessToken("some-other-token"), InvalidTokenError);
  } finally {
    provider.close();
  }
});

test("the static value is not accepted when no static API token is configured", async (t) => {
  const stateDir = join(await fixture(t), "state");
  const provider = new SingleUserOAuthProvider(baseConfig, serverUrl, stateDir);

  try {
    await assert.rejects(provider.verifyAccessToken(staticToken), InvalidTokenError);
  } finally {
    provider.close();
  }
});

