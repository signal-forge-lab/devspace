import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import path from "node:path";
import {
  monitorExecutable,
  monitorHostBuildInvocation,
  waitForSpawn,
} from "./launch-monitor-tauri.mjs";

const root = path.resolve("C:/workbridge");
assert.equal(
  monitorExecutable(root, "win32"),
  path.join(root, "desktop", "monitor-tauri", "src-tauri", "target", "release", "workbridge-monitor-tauri.exe"),
);
assert.equal(
  monitorExecutable("/Users/test/workbridge", "darwin"),
  path.join("/Users/test/workbridge", "desktop", "monitor-tauri", "src-tauri", "target", "release", "workbridge-monitor-tauri"),
);
assert.deepEqual(monitorHostBuildInvocation("darwin"), {
  command: "npm",
  args: ["run", "build:host", "--prefix", "desktop/monitor-tauri"],
});
assert.throws(() => monitorHostBuildInvocation("linux"), /macOS/);

const spawned = new EventEmitter();
const spawnedPromise = waitForSpawn(spawned);
spawned.emit("spawn");
await spawnedPromise;

const failed = new EventEmitter();
const failedPromise = waitForSpawn(failed);
failed.emit("error", new Error("spawn failed"));
await assert.rejects(failedPromise, /spawn failed/);

console.log("portable Tauri launcher tests passed");
