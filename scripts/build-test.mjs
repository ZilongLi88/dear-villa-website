import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Do not inherit provider credentials, NODE_OPTIONS, or NEXT_PUBLIC_* values.
const env = Object.fromEntries(
  ["PATH", "HOME", "TMPDIR", "SystemRoot"].flatMap((key) =>
    process.env[key] === undefined ? [] : [[key, process.env[key]]]),
);
const envDir = mkdtempSync(join(tmpdir(), "dear-villa-test-env-"));
env.DEAR_VILLA_TEST_ENV_DIR = envDir;
try {
  const result = spawnSync(process.execPath, [
    fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url)),
    "build", "--app", "--config", "vite.test.config.ts", "--mode", "test",
  ], { stdio: "inherit", env });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(envDir, { recursive: true, force: true });
}
