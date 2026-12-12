import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const config = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");

test("Turnstile Site Key is explicitly injected into the client bundle", () => {
  assert.match(
    config,
    /"process\.env\.NEXT_PUBLIC_TURNSTILE_SITE_KEY": JSON\.stringify\(turnstileSiteKey\)/,
  );
});

test("production rejects missing and localhost Turnstile Site Keys", () => {
  assert.match(config, /mode === "production"/);
  assert.match(config, /!configuredTurnstileSiteKey/);
  assert.match(
    config,
    /configuredTurnstileSiteKey === TURNSTILE_LOCAL_TEST_SITE_KEY/,
  );
  assert.match(
    config,
    /Production build requires NEXT_PUBLIC_TURNSTILE_SITE_KEY/,
  );
});

test("local development uses Cloudflare's localhost Turnstile Site Key", () => {
  assert.match(
    config,
    /const turnstileSiteKey = mode === "production"[\s\S]*?: TURNSTILE_LOCAL_TEST_SITE_KEY;/,
  );
});

// Execute the real production configuration, rather than relying only on regexes.
for (const [label, value] of [["missing", undefined], ["blank", "   "], ["local test", "1x00000000000000000000AA"]]) {
  test(`production configuration rejects ${label} site key`, async () => {
    const { loadConfigFromFile } = await import("vite");
    const previous = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    try {
      if (value === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
      else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = value;
      await assert.rejects(
        loadConfigFromFile({ command: "build", mode: "production" }, "vite.config.ts", undefined, "silent"),
        /Production build requires NEXT_PUBLIC_TURNSTILE_SITE_KEY/,
      );
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
      else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = previous;
    }
  });
}

test("test configuration refuses production mode", async () => {
  const { loadConfigFromFile } = await import("vite");
  await assert.rejects(
    loadConfigFromFile({ command: "build", mode: "production" }, "vite.test.config.ts", undefined, "silent"),
    /Test builds require --mode test/,
  );
});

test("test artifact cannot run outside the Node test runner", async () => {
  const { spawnSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("../.test-build/server/index.js", import.meta.url))], {
    env: {}, encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Local test artifact: run with node --test; deployment is prohibited/);
});

test("test artifacts contain no Cloudflare or Sites deployment configuration", async () => {
  const { readdir } = await import("node:fs/promises");
  const files = await readdir(new URL("../.test-build/", import.meta.url), { recursive: true });
  assert.ok(!files.some((file) => /wrangler\.(jsonc?|toml)$|hosting\.json$/.test(file)));
  const clientFiles = files.filter((file) => file.startsWith("client/") && file.endsWith(".js"));
  const bundles = await Promise.all(clientFiles.map((file) =>
    readFile(new URL(`../.test-build/${file}`, import.meta.url), "utf8")));
  // Temporary: the unmounted enquiry form lets the bundler omit Turnstile.
  // Restore the local-key inclusion assertion when restoring the form.
  assert.ok(bundles.every((bundle) => !bundle.includes("challenges.cloudflare.com/turnstile")), "disabled form does not load Turnstile");
});

test("deployment always rebuilds using the unchanged production path", async () => {
  const { scripts } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(scripts.build, /vinext build$/);
  assert.equal(scripts.deploy, "npm run build && WRANGLER_LOG_PATH=.wrangler/wrangler.log wrangler deploy --config dist/server/wrangler.json");
  assert.match(scripts.test, /^npm run build:test &&/);
});
