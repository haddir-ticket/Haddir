/**
 * Runs the browser tests against a local build, a local stub of the database
 * and a throwaway session. Nothing here touches Supabase or the live site.
 *
 *   npm run e2e
 */
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const APP_PORT = 3100;
const STUB_PORT = 54329;
const AUTH_SECRET = "e2e-only-secret-not-the-real-one";
const env = {
  ...process.env,
  STUB_PORT: String(STUB_PORT),
  AUTH_SECRET,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${STUB_PORT}`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "stub-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "stub-service-key",
  AUTH_GOOGLE_ID: "stub",
  AUTH_GOOGLE_SECRET: "stub",
  RESEND_API_KEY: "",
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${APP_PORT}`,
};

const children = [];
const start = (command, args) => {
  const child = spawn(command, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  child.stdout.on("data", (chunk) => process.stdout.write(chunk));
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));
  return child;
};

async function waitFor(url) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await sleep(1000);
  }
  throw new Error(`nothing answered on ${url}`);
}

const stop = () => {
  for (const child of children) child.kill("SIGTERM");
};

async function run(command, args) {
  const child = spawn(command, args, { env, stdio: "inherit" });
  return new Promise((resolve) => child.on("exit", resolve));
}

try {
  // The build bakes NEXT_PUBLIC_* in, so it has to be built against the stub
  // address rather than whatever the machine was last built with.
  if (!process.env.E2E_SKIP_BUILD) {
    const built = await run("npx", ["next", "build"]);
    if (built !== 0) throw new Error(`next build exited ${built}`);
  }
  start("node", ["tests/support/supabase-stub.mjs"]);
  await waitFor(`http://127.0.0.1:${STUB_PORT}/rest/v1/events`);
  start("npx", ["next", "start", "-p", String(APP_PORT)]);
  await waitFor(`http://127.0.0.1:${APP_PORT}/api/version`);
  start("node", ["tests/support/session.mjs"]);

  const test = spawn("npx", ["playwright", "test"], {
    env: {
      ...env,
      E2E_BASE_URL: `http://127.0.0.1:${APP_PORT}`,
      E2E_FREE_EVENT_ID: "11111111-1111-4111-8111-111111111111",
      E2E_FREE_TIER_ID: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      E2E_PAID_EVENT_ID: "22222222-2222-4222-8222-222222222222",
      E2E_PAID_TIER_ID: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      E2E_STORAGE_STATE: "tests/.auth/state.json",
    },
    stdio: "inherit",
  });
  const code = await new Promise((resolve) => test.on("exit", resolve));
  stop();
  process.exit(code ?? 1);
} catch (error) {
  console.error(error.message);
  stop();
  process.exit(1);
}
