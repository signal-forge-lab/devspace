# Feature Specification: Workbridge macOS Readiness

**Feature Branch**: `feat/workbridge-macos-readiness`

**Created**: 2026-09-16

**Status**: Accepted for offline preparation

**Input**: Prepare the parts of Workbridge macOS support that can be implemented and verified safely before Mac-device validation.

## User Scenarios & Testing

### User Story 1 - Run the existing Workbridge server stack on macOS (Priority: P1)

As a Workbridge user, I want the desktop control path and Secure Tunnel helper to stop assuming Windows-only state locations and PowerShell so that the existing cross-platform server can be managed from macOS.

**Independent Test**: Platform-resolution tests can prove macOS paths and command selection without changing the current Windows behavior.

**Acceptance Scenarios**:

1. **Given** macOS with a normal home directory, **When** the Tauri control helper resolves its supervisor state file, **Then** it uses `~/Library/Application Support/@workbridge/session-monitor-desktop/supervisor-state.json`.
2. **Given** Windows, **When** the same state path is resolved, **Then** the current `%APPDATA%/@workbridge/session-monitor-desktop/supervisor-state.json` location remains unchanged.
3. **Given** macOS with the managed tunnel client configured, **When** Workbridge starts through the monitor, **Then** the portable Secure Tunnel entrypoint can ensure the tunnel without PowerShell.

### User Story 2 - Start the Tauri Monitor on macOS for local validation (Priority: P2)

As a developer, I want the repository's canonical monitor launch command to have a macOS path so that the same shared UI can be validated on the Mac without replacing the Windows launcher.

**Independent Test**: A platform-resolution test proves the macOS release-binary location and build command while Windows continues to delegate to the accepted PowerShell launcher.

**Acceptance Scenarios**:

1. **Given** Windows, **When** `monitor:tauri:launch` is invoked, **Then** the existing Windows launcher remains the execution path.
2. **Given** macOS, **When** `monitor:tauri:launch` is invoked, **Then** it builds the host release binary if missing and launches that binary detached.
3. **Given** macOS where desktop memory sampling is not yet implemented, **When** the Monitor asks for status, **Then** status remains usable and desktop memory is reported as unavailable rather than failing the whole request.

### User Story 3 - Preserve security boundaries while enabling native artifact download (Priority: P1)

As a Workbridge maintainer, I want macOS native artifact download to use the upstream descriptor-relative filesystem implementation without weakening the existing filesystem boundary.

**Independent Test**: Artifact tests report macOS as supported by the Darwin destination adapter while preserving overwrite, traversal, symlink, integrity, and size-limit protections.

**Acceptance Scenarios**:

1. **Given** `process.platform === "darwin"`, **When** native artifact download support is queried, **Then** it is enabled through the upstream descriptor-relative Darwin destination adapter.
2. **Given** the portable Secure Tunnel helper, **When** credentials or tunnel identity are missing or invalid, **Then** it fails closed without printing secrets.

### Edge Cases

- A Mac has no `WORKBRIDGE_TUNNEL_CLIENT_PATH` and the tunnel client is not on PATH.
- Secure Tunnel `ensure` is requested before a profile has ever been configured.
- A macOS Tauri binary has not been built yet.
- Desktop memory sampling is unavailable, but server control/status must still work.

## Requirements

### Functional Requirements

- **FR-001**: Windows Monitor launch, state-path, and Secure Tunnel behavior MUST remain compatible with the current accepted implementation.
- **FR-002**: The Tauri control helper MUST resolve a valid macOS supervisor-state location without requiring `APPDATA`.
- **FR-003**: The Tauri host MUST use the same cross-platform supervisor-state location when checking for a control token.
- **FR-004**: Non-Windows Tauri status MUST NOT fail solely because desktop-process memory sampling is unavailable.
- **FR-005**: Secure Tunnel orchestration MUST expose one platform-neutral Node entrypoint; Windows MAY delegate to the existing PowerShell implementation.
- **FR-006**: The portable Secure Tunnel path MUST NOT print, persist, or place the resolved control-plane secret in command arguments.
- **FR-007**: The canonical Tauri launch command MUST dispatch safely for Windows and macOS.
- **FR-008**: macOS `download_artifact` MUST use the upstream descriptor-relative Darwin destination implementation and MUST preserve the same no-overwrite, no-traversal, no-symlink-following, integrity, and size-limit boundaries as the existing supported platforms.
- **FR-009**: Windows-only local-action scheduling and the provisioned Windows-only Codebase Memory pilot are out of scope for this offline preparation.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Existing Windows tests and `verify:rebase` continue to pass.
- **SC-002**: New platform-resolution tests cover Windows and macOS state, tunnel, and monitor-launch behavior.
- **SC-003**: Tauri Rust tests pass on the current host and the macOS-specific code type-checks when a macOS target/toolchain is available.
- **SC-004**: No macOS capability is reported as production-validated without an actual Mac validation run, even when its implementation is present and covered by cross-platform tests.

## Assumptions

- Node, Git, pnpm/npm, Rust/Tauri prerequisites, and the tunnel client will be installed on the Mac before device validation.
- macOS packaging/signing/notarization is not required for this preparation slice; a locally built release binary is sufficient for the first real-device gate.
- The existing Workbridge Server core remains the cross-platform execution layer.
