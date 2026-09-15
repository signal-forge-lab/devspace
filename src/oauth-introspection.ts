import express, { type Express } from "express";
import type { SingleUserOAuthProvider } from "./oauth-provider.js";

/**
 * Register an RFC 7662-compatible token introspection endpoint on the local
 * monitor app. The monitor listener is loopback-only; this route is for local
 * protected-resource peers such as Lomway and is never part of the public
 * OAuth surface.
 */
export function registerLocalOAuthIntrospection(
  app: Express,
  provider: SingleUserOAuthProvider | undefined,
): void {
  if (!provider) return;

  app.post(
    "/oauth/introspect",
    express.urlencoded({ extended: false, limit: "4kb" }),
    async (req, res) => {
      const token = typeof req.body?.token === "string" ? req.body.token : "";
      if (!token) {
        res.json({ active: false });
        return;
      }

      try {
        const info = await provider.verifyAccessToken(token);
        res.json({
          active: true,
          client_id: info.clientId,
          scope: info.scopes.join(" "),
          exp: info.expiresAt,
          ...(info.resource ? { aud: info.resource.href } : {}),
        });
      } catch {
        res.json({ active: false });
      }
    },
  );
}
