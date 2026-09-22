# Setup Guide

This guide covers ChatGPT and Coding Agents using DevSpace with local projects.

## Requirements

- Node `>=22.19 <27`
- npm
- Git
- Bash, including Git Bash or WSL on Windows
- a public HTTPS URL that forwards to the local DevSpace server, only when
  ChatGPT will connect

DevSpace does not create the public tunnel for you. ChatGPT users can use
Cloudflare Tunnel, ngrok, Pinggy, Tailscale Funnel, or their own HTTPS reverse
proxy.

## Install And Configure

Run:

```bash
npx @waishnav/devspace init
```

The setup flow asks one question at a time.

First choose where you will use DevSpace: ChatGPT, Coding Agents, or both.
DevSpace uses that answer to skip setup that does not apply to you.
This selects where you invoke DevSpace from. It does not control which agents
DevSpace may run for delegated work.

### Project roots

If you selected ChatGPT, choose the project folders it may open through
DevSpace. Keep this narrow.

Examples:

```text
~/personal,~/work
```

```text
/Users/alice/dev,/Users/alice/work
```

```text
C:\Users\alice\dev,C:\Users\alice\work
```

A Coding Agents-only setup skips this question. Direct `devspace agents`
commands use the current Git project, or the current directory outside a
repository, with the authority of your local shell. MCP workspace operations
remain limited to the roots configured for ChatGPT.

### Subagents

Setup detects supported agents and asks which ones DevSpace may use as
subagents. ChatGPT or another coding agent can delegate work through DevSpace
to the agents selected here.
These choices are stored as provider objects under `subagents` in
`~/.devspace/config.jsonc`.

### Coding Agents

If you selected Coding Agents, setup prints:

```bash
npx skills add Waishnav/devspace --skill subagents --global
```

The Skills CLI asks which installed Coding Agents should receive the skill.
The skill uses `devspace agents targets`, `run`, `continue`, `show`, `wait`, and `ls`.
These commands do not require `devspace serve`.

This Coding Agent installation is separate from ChatGPT MCP usage. For MCP
workspaces with Subagents enabled, DevSpace manages its own copy at
`~/.devspace/skills/subagents/SKILL.md`; users do not install that copy
manually.

### Connect ChatGPT

Setup only asks for a public URL if you selected ChatGPT. Start your tunnel or
reverse proxy first and point it at:

```text
http://127.0.0.1:7676
```

For Tailscale Funnel, proxy the whole DevSpace server from the root path:

```bash
tailscale funnel --bg 7676
```

Do not mount Funnel only at `/mcp` with `--set-path=/mcp`. DevSpace also serves
OAuth discovery and authorization routes outside `/mcp`, and a path mount can
strip `/mcp` before the request reaches DevSpace.

Enter the public origin without `/mcp`:

```text
https://your-tunnel-host.example.com
```

Configure the MCP client with the full MCP endpoint:

```text
https://your-tunnel-host.example.com/mcp
```

Protocol compatibility is automatic. DevSpace serves MCP 2026-07-28 requests
directly and handles older 2025-era clients statelessly on the same endpoint;
there is no client-protocol setting to maintain.

A Coding Agents-only setup skips this section.

## Start The Server

Run:

```bash
npx @waishnav/devspace serve
```

### Workbridge checkout on macOS

The Workbridge downstream checkout keeps the server core cross-platform. On a
Mac development checkout, the same Node server, workspace, Git/worktree,
process-session, Serena, and Graft paths can be exercised with the normal
commands above after the repository dependencies are installed. The currently
provisioned Codebase Memory pilot remains Windows x64-only and is not part of
this macOS readiness slice.

The downstream Tauri Monitor also has a local macOS launch path:

```bash
pnpm monitor:launch
```

On macOS this builds the Tauri host binary on first launch and starts it
detached. The Windows path continues to use the existing PowerShell launcher.
The first Mac run still requires the normal Rust/Tauri system prerequisites and
must be validated on the Mac before the Monitor is treated as production-ready
there. Desktop-process memory sampling is intentionally reported as unavailable
on non-Windows hosts rather than making Monitor status fail.

The Workbridge Secure Tunnel helper now uses the same package commands on both
Windows and macOS:

```bash
pnpm tunnel:status
pnpm tunnel:ensure
pnpm tunnel:launch -- --tunnel-id tunnel_0123456789abcdef0123456789abcdef
```

On Windows the portable entrypoint delegates to the existing PowerShell
implementation. The legacy `-TunnelId` / `-Alias` argument spellings remain
accepted. On macOS the helper uses `WORKBRIDGE_TUNNEL_CLIENT_PATH` when set, or
`~/Documents/Intelligence Works/tools/openai-tunnel-client/tunnel-client` by
default, and reads `CONTROL_PLANE_API_KEY` from the process environment or the
existing `~/.config/sops/secrets/global.sops.json` via `sops`. The secret is
passed to the tunnel client through its environment, not as a command-line
value.

Native `download_artifact` is supported on Linux, macOS, and Windows. macOS
uses the upstream Darwin destination adapter with descriptor-relative `*at`
filesystem operations so destination traversal never falls back to an unpinned
path. Treat the overall Mac desktop stack as production-ready only after the
live Mac validation gates below have also passed.

If your tunnel URL changes, update the persisted value before starting:

```bash
npx @waishnav/devspace config set publicBaseUrl https://devspace.example.com
npx @waishnav/devspace serve
```

## Approve The Client

When ChatGPT, Claude, or another MCP client connects, DevSpace shows an Owner
password approval page. Enter the Owner password printed during setup.

The default config files are:

```text
~/.devspace/config.jsonc
~/.devspace/auth.json
```

Keep `auth.json` private.

## Check Your Setup

Run:

```bash
npx @waishnav/devspace doctor
```

The doctor command reports the resolved config, Node version, Node ABI, platform,
Git, Bash, public URL, allowed hosts, and SQLite native dependency status.

## Running From A Local Checkout

If you are developing DevSpace itself instead of using the published package:

Local checkout development additionally requires pnpm 11.25.0, the version
pinned in `package.json`. Install it with `npm install --global pnpm@11.25.0`.

```bash
pnpm install --frozen-lockfile
pnpm dev:seed
pnpm dev
```

The source server uses an ignored checkout-local fork of your normal DevSpace
configuration and SQLite state. See [Development and Manual QA](development.md)
for worktree switching, ChatGPT testing, and database migration workflows.
