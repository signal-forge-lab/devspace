import assert from "node:assert/strict";
import path from "node:path";
import {
  monitorExecutable,
  monitorHostBuildInvocation,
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

console.log("portable Tauri launcher tests passed");
