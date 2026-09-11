import { constants as fsConstants } from "node:fs";
import { lstat, mkdir, open, realpath, type FileHandle } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, win32 } from "node:path";
import { ArtifactError } from "./artifact-error.js";
import { parseSafeWindowsArtifactRelativePath } from "./artifact-path-windows.js";

export interface WindowsArtifactDestination {
  path: string;
  parentParts: string[];
  name: string;
}

export interface WindowsArtifactDestinationDirectory {
  handle: FileHandle;
  anchorPath: string;
  validate(): Promise<void>;
  close(): Promise<void>;
}

interface DirectoryIdentity {
  path: string;
  dev: number | bigint;
  ino: number | bigint;
}

export function normalizeWindowsArtifactDestination(value: string): WindowsArtifactDestination {
  const parsed = parseSafeWindowsArtifactRelativePath(value);
  if (!parsed) throw invalidDestination();
  return {
    path: parsed.path,
    parentParts: parsed.parts.slice(0, -1),
    name: parsed.name,
  };
}

export async function prepareWindowsArtifactDestinationDirectory(
  workspaceRoot: string,
  parentParts: readonly string[],
): Promise<WindowsArtifactDestinationDirectory> {
  const suppliedRoot = await lstatDirectory(
    workspaceRoot,
    "artifact_workspace_unsafe",
    "Selected workspace root is not a real directory.",
  );
  if (suppliedRoot.isSymbolicLink()) {
    throw new ArtifactError(
      "artifact_workspace_unsafe",
      "Selected workspace root is not a real directory.",
    );
  }

  const canonicalRoot = await realpath(workspaceRoot);
  let current = canonicalRoot;
  const identities: DirectoryIdentity[] = [];
  identities.push(await captureDirectoryIdentity(current, canonicalRoot));

  for (const part of parentParts) {
    const candidate = join(current, part);
    try {
      await mkdir(candidate, { mode: 0o755 });
    } catch (error) {
      if (!isNodeError(error) || error.code !== "EEXIST") throw error;
    }
    const canonical = await realpath(candidate).catch(() => {
      throw new ArtifactError(
        "artifact_destination_parent_unsafe",
        "Artifact destination parent must be a real directory inside the workspace.",
      );
    });
    if (!sameWindowsPath(candidate, canonical) || !isPathInsideWindowsRoot(canonical, canonicalRoot)) {
      throw new ArtifactError(
        "artifact_destination_parent_unsafe",
        "Artifact destination parent must be a real directory inside the workspace.",
      );
    }
    identities.push(await captureDirectoryIdentity(canonical, canonicalRoot));
    current = canonical;
  }

  const handle = await open(current, fsConstants.O_RDONLY);
  const expected = identities.at(-1);
  if (!expected) {
    await handle.close().catch(() => undefined);
    throw new ArtifactError(
      "artifact_destination_parent_unsafe",
      "Artifact destination parent must be a real directory inside the workspace.",
    );
  }
  try {
    assertIdentity(await handle.stat(), expected, "artifact_destination_parent_unsafe");
  } catch (error) {
    await handle.close().catch(() => undefined);
    throw error;
  }

  return {
    handle,
    anchorPath: current,
    async validate() {
      for (const identity of identities) {
        const entry = await lstatDirectory(
          identity.path,
          "artifact_destination_parent_unsafe",
          "Artifact destination parent must remain a real directory inside the workspace.",
        );
        if (entry.isSymbolicLink()) {
          throw new ArtifactError(
            "artifact_destination_parent_unsafe",
            "Artifact destination parent must remain a real directory inside the workspace.",
          );
        }
        const canonical = await realpath(identity.path).catch(() => "");
        if (
          !sameWindowsPath(identity.path, canonical)
          || !isPathInsideWindowsRoot(canonical, canonicalRoot)
        ) {
          throw new ArtifactError(
            "artifact_destination_parent_unsafe",
            "Artifact destination parent must remain a real directory inside the workspace.",
          );
        }
        assertIdentity(entry, identity, "artifact_destination_parent_unsafe");
      }
      assertIdentity(await handle.stat(), expected, "artifact_destination_parent_unsafe");
    },
    async close() {
      await handle.close();
    },
  };
}

async function captureDirectoryIdentity(
  path: string,
  canonicalRoot: string,
): Promise<DirectoryIdentity> {
  const entry = await lstatDirectory(
    path,
    "artifact_destination_parent_unsafe",
    "Artifact destination parent must be a real directory inside the workspace.",
  );
  if (entry.isSymbolicLink()) {
    throw new ArtifactError(
      "artifact_destination_parent_unsafe",
      "Artifact destination parent must be a real directory inside the workspace.",
    );
  }
  const canonical = await realpath(path);
  if (!sameWindowsPath(path, canonical) || !isPathInsideWindowsRoot(canonical, canonicalRoot)) {
    throw new ArtifactError(
      "artifact_destination_parent_unsafe",
      "Artifact destination parent must be a real directory inside the workspace.",
    );
  }
  return { path: canonical, dev: entry.dev, ino: entry.ino };
}

async function lstatDirectory(path: string, code: string, message: string) {
  try {
    const entry = await lstat(path);
    if (!entry.isDirectory() && !entry.isSymbolicLink()) {
      throw new ArtifactError(code, message);
    }
    return entry;
  } catch (error) {
    if (error instanceof ArtifactError) throw error;
    throw new ArtifactError(code, message);
  }
}

function assertIdentity(
  actual: { dev: number | bigint; ino: number | bigint },
  expected: DirectoryIdentity,
  code: string,
): void {
  if (actual.dev !== expected.dev || actual.ino !== expected.ino) {
    throw new ArtifactError(
      code,
      "Artifact destination directory changed during transfer.",
    );
  }
}

function isPathInsideWindowsRoot(path: string, root: string): boolean {
  const relationship = relative(root, path);
  return relationship === ""
    || (!isAbsolute(relationship) && relationship !== ".." && !relationship.startsWith(`..${win32.sep}`));
}

function sameWindowsPath(left: string, right: string): boolean {
  if (!right) return false;
  return win32.normalize(resolve(left)).toLowerCase() === win32.normalize(resolve(right)).toLowerCase();
}

function invalidDestination(): ArtifactError {
  return new ArtifactError(
    "artifact_destination_invalid",
    "Artifact destination must be a safe relative Windows file path inside the workspace.",
  );
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
