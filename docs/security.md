# Security Model

DevSpace exposes local coding capabilities over MCP. Treat it as remote access
to your development machine.

The security model is simple:

- you choose a narrow filesystem allowlist
- the MCP endpoint requires OAuth approval with your Owner password
- Host headers are allowlisted from the configured public URL
- every coding action happens through explicit MCP tool calls

## Filesystem Allowlist

DevSpace only opens workspaces under configured roots.

Good examples:

```text
~/work
~/personal/open-source
```

Avoid broad roots:

```text
~
/
C:\
```

The narrower the root, the easier it is to reason about what the MCP client can
reach.

## Owner Password

`devspace init` generates an Owner password and stores it in:

```text
~/.devspace/auth.json
```

When an MCP client connects, DevSpace shows an approval page. Enter the Owner
password only when you intentionally want that client to access this server.

For env-driven deployments, set a long random value:

```bash
DEVSPACE_OAUTH_OWNER_TOKEN="$(openssl rand -base64 32)"
```

## Public URL And Host Allowlist

DevSpace needs `server.publicBaseUrl` in `config.jsonc` so MCP clients can
discover OAuth metadata and connect to the correct resource.

The value should be the origin only:

```text
https://your-tunnel-host.example.com
```

Do not include `/mcp` in `server.publicBaseUrl`.

By default, DevSpace derives allowed Host headers from the local host and public
URL. Put `"*"` in `server.allowedHosts` only for intentional local debugging.

## Tunnels

DevSpace does not manage tunnels. Your tunnel or reverse proxy should point to:

```text
http://127.0.0.1:7676
```

Prefer adding Cloudflare Access, Tailscale identity controls, or equivalent
protection in front of public tunnels. DevSpace OAuth still protects the MCP
endpoint, but the tunnel URL should not be treated as a secret.

## Shell Access

The shell tool is powerful by design. It is meant for tests, builds, git, and
package scripts.

Filesystem path containment applies to DevSpace file tools. Shell commands run
as local commands and can do what your user account can do. This is why the MCP
client must be trusted and the Owner password must stay private.

## Worktrees

Managed worktrees reduce accidental edits to your active checkout, but they are
not a security boundary. They are a workflow boundary for isolated coding
sessions.

## Native File Download

Native file download is an opt-in, one-shot transfer into an already-open
workspace. `download_artifact` accepts the MCP host's native file value, the
`workspaceId` returned by `open_workspace`, and an unused relative destination
path. It returns only the workspace-relative path and does not create a
persistent artifact service or reusable artifact ID.

DevSpace accepts only the documented native-file object and trusted OpenAI
download hosts and redirects. Arbitrary URL strings, local source paths,
credentials, malformed references, and unknown object fields are rejected.

Absolute paths, traversal, symlinked parents, and existing destinations also
fail closed. Windows additionally rejects drive-relative paths, UNC/device
namespaces, alternate data streams, DOS reserved names, invalid filename
characters, and trailing dots/spaces. Downloads stream under the configured
per-file limit and are published without overwrite. Linux stages with POSIX
owner-only permissions; Windows inherits the validated destination directory's
ACL rather than claiming POSIX `0600` semantics. DevSpace does not extract or
execute transferred content.

Linux uses descriptor-anchored directory operations. The Node-only Windows
implementation repeatedly checks directory identity and canonical containment
and rejects links/junctions visible through Node's filesystem metadata, but it
does not claim Linux-equivalent elimination of filesystem races or complete
visibility into every possible Windows reparse tag.

## Workspace File Publication

`run_workspace_action` can publish an existing small workspace file through the
`publish_artifact` action. `embedded_file` uses the same workspace-containment,
symlink rejection, bounded read, file-identity, and SHA-256 checks as the
existing `embedded_zip` path. `embedded_zip` keeps its additional ZIP extension
and signature validation.

The publication action is read-only with respect to the workspace and is capped
at 10 MiB. The Base64 representation exists only inside the MCP embedded
resource payload; Workbridge does not print it to shell output or logs. Large
ResourceLink-style publication is intentionally not enabled by this path.

## Logs

By default, DevSpace logs requests and tool calls. Shell command previews are
disabled unless `logging.shellCommands` is `true`.

Do not enable shell command logging if commands may contain secrets.

Artifact tool logs contain bounded workspace ID, validated hostname,
workspace-relative output path, byte count, hash, duration, and status metadata.
`download_artifact` does not log the opaque file value. Raw content, connector
references, native file IDs, bearer credentials, presigned URLs, host paths,
temporary paths, and base64 chunks are never included in tool logs or tool
results.
