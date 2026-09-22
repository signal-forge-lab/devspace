# Implementation Plan: Workbridge macOS Readiness

**Branch**: `feat/workbridge-macos-readiness` | **Date**: 2026-09-16 | **Spec**: `spec.md`

## Summary

Keep the server core unchanged and remove only the Windows assumptions that block first macOS use of the existing Monitor control path and Secure Tunnel helper. Preserve Windows by delegating to the accepted PowerShell launch/tunnel implementations. Adopt upstream's descriptor-relative Darwin artifact destination implementation rather than maintaining a downstream macOS fail-closed fork.

## Technical Context

**Language/Version**: Node.js 22.19–26, CommonJS/ESM JavaScript, Rust/Tauri 2.11.x

**Primary Dependencies**: Existing Node standard library, existing Tauri/Rust stack, existing tunnel-client; no new dependency

**Storage**: Existing `~/.devspace`, `~/.workbridge-state`, and monitor supervisor-state files

**Testing**: Node assertion tests, existing monitor tests, Cargo tests, repository verification gates

**Target Platform**: Windows 11 unchanged; macOS first-run readiness for Apple Silicon Mac

**Project Type**: MCP server + desktop monitor

**Constraints**: Do not broaden filesystem trust, do not expose credentials, do not regress Windows runtime, do not claim production-ready Mac behavior before live validation

## Constitution Check

- Explicit authority: this spec defines the offline macOS-readiness contract.
- Minimal correct change: reuse server core, current Windows scripts, Node stdlib, and Tauri host; no new framework/dependency.
- Verification: new platform-resolution tests plus existing full gates.
- Security: macOS artifact download uses upstream descriptor-relative filesystem operations and existing integrity/overwrite/traversal limits; tunnel secret remains environment-only at the child-process boundary.

## Project Structure

```text
specs/001-workbridge-macos-readiness/
├── spec.md
├── plan.md
└── tasks.md

scripts/
├── launch-monitor-tauri.mjs
├── workbridge-secure-tunnel-runtime.mjs
└── *.test.mjs

desktop/monitor-tauri/
├── tauri-control.cjs
└── src-tauri/src/monitor_host.rs

desktop/monitor/
└── supervisor.cjs
```

**Structure Decision**: Platform dispatch lives at existing launch/control boundaries. Shared server and UI code stay shared. Windows-native implementation files remain intact.

## Complexity Tracking

No constitution exception is required.
