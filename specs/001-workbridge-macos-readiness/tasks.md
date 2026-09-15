# Tasks: Workbridge macOS Readiness

- [x] T001 Add platform-resolution regression tests for monitor supervisor state paths.
- [x] T002 Add a portable Secure Tunnel entrypoint that delegates to the current Windows implementation and provides a native macOS path without exposing secrets.
- [x] T003 Route Monitor Secure Tunnel ensure through the portable entrypoint.
- [x] T004 Add a portable Tauri Monitor launcher while preserving the current Windows launcher.
- [x] T005 Make Tauri status degrade gracefully when desktop memory sampling is unavailable on macOS.
- [x] T006 Document the prepared macOS path and explicit device-gated limitations.
- [x] T007 Run focused Node/Rust tests, repository gates, final diff review, and converge remaining Mac-device gates.

## Verification evidence

- Portable Secure Tunnel tests: PASS, including Windows-compatible argument spellings.
- Tauri control helper tests: PASS.
- Tauri Rust tests: 16 PASS / 0 FAIL on the current Windows host.
- Desktop supervisor tests: PASS.
- Repository `verify:rebase`: typecheck, lint, tool-schema baseline, 193 source tests (186 PASS / 7 platform SKIP), PowerShell tests, build, serve lifecycle, and `git diff --check` all PASS.
- The final hygiene sub-step reports one pre-existing integrated `feat/lomway-oauth-introspection` managed worktree outside this feature. It was not removed because that belongs to another task; this feature worktree is correctly reported as `keep-dirty` while under development.

## Device-gated follow-up

The offline preparation requested here is complete. The following are not claimed as complete until the Mac is available:

- build and launch the Tauri host on the Apple Silicon Mac and inspect the rendered Monitor;
- exercise start/stop/restart/build-restart against the Mac Workbridge server;
- verify the macOS Secure Tunnel client/profile/SOPS path end to end;
- verify ChatGPT connectivity through the chosen HTTPS exposure path;
- implement and validate macOS native `download_artifact` filesystem safety before enabling it;
- decide whether macOS residual-process recovery and desktop-process memory sampling need native implementations after live validation.
