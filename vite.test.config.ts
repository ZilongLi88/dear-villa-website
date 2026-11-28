import { defineConfig } from "vite";
import vinext from "vinext";

// Local Node-based test artifacts only: no Cloudflare or Sites packaging plugin,
// no deployment manifest, remote bindings, domain routes, or runtime secrets.
export default defineConfig(({ mode }) => {
  if (mode !== "test") throw new Error("Test builds require --mode test");

  if (!process.env.DEAR_VILLA_TEST_ENV_DIR) {
    throw new Error("Use npm run build:test to isolate the test environment");
  }

  return {
    // vinext also calls loadEnv itself; an empty directory isolates both loaders.
    envDir: process.env.DEAR_VILLA_TEST_ENV_DIR,
    envFile: false,
    define: {
      "process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY": JSON.stringify("1x00000000000000000000AA"),
    },
    plugins: [
      vinext({ rscOutDir: ".test-build/server", ssrOutDir: ".test-build/server/ssr" }),
      {
        name: "local-test-artifacts",
        enforce: "post",
        config() {
          return {
            environments: {
              client: { build: { outDir: ".test-build/client" } },
              rsc: {
                resolve: { external: ["cloudflare:workers"] },
                build: {
                  rolldownOptions: {
                    input: { index: "./worker/index.ts" },
                    external: ["cloudflare:workers"],
                    output: {
                      banner: 'if (!process.env.NODE_TEST_CONTEXT) throw new Error("Local test artifact: run with node --test; deployment is prohibited");',
                    },
                  },
                },
              },
            },
          };
        },
      },
    ],
  };
});
