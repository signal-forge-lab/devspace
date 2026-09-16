import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import powerShellRunner from "../desktop/monitor/powershell.cjs";

export function monitorExecutable(projectRoot, platform = process.platform) {
  return path.join(
    projectRoot,
    "desktop",
    "monitor-tauri",
    "src-tauri",
    "target",
    "release",
    platform === "win32" ? "workbridge-monitor-tauri.exe" : "workbridge-monitor-tauri",
  );
}

export function monitorHostBuildInvocation(platform = process.platform) {
  if (platform !== "darwin") {
    throw new Error("The portable Tauri host build path is currently defined for macOS only.");
  }
  return {
    command: "npm",
    args: ["run", "build:host", "--prefix", "desktop/monitor-tauri"],
  };
}

function runChecked(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${path.basename(command)} exited with ${result.status ?? "unknown"}.`);
  }
}

export function waitForSpawn(child) {
  return new Promise((resolve, reject) => {
    const onSpawn = () => {
      child.off("error", onError);
      resolve();
    };
    const onError = (error) => {
      child.off("spawn", onSpawn);
      reject(error);
    };
    child.once("spawn", onSpawn);
    child.once("error", onError);
  });
}

export async function launchMonitor({
  projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  platform = process.platform,
} = {}) {
  if (platform === "win32") {
    const script = path.join(projectRoot, "scripts", "launch-monitor-tauri-windows.ps1");
    runChecked(powerShellRunner.resolvePowerShellExecutable(), [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      script,
    ], projectRoot);
    return;
  }
  if (platform !== "darwin") {
    throw new Error(`Workbridge Tauri Monitor launcher is not prepared for ${platform}.`);
  }

  const executable = monitorExecutable(projectRoot, platform);
  if (!existsSync(executable)) {
    process.stdout.write("Workbridge Tauri Monitor executable was not found. Building it first...\n");
    runChecked("npm", ["ci", "--prefix", "desktop/monitor-tauri"], projectRoot);
    const build = monitorHostBuildInvocation(platform);
    runChecked(build.command, build.args, projectRoot);
  }
  if (!existsSync(executable)) {
    throw new Error(`Workbridge Tauri Monitor executable was not produced at ${executable}.`);
  }

  const child = spawn(executable, [], {
    cwd: path.dirname(executable),
    detached: true,
    stdio: "ignore",
  });
  await waitForSpawn(child);
  child.unref();
  process.stdout.write(`Workbridge Tauri Monitor started independently. PID: ${child.pid}\n`);
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  launchMonitor().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
