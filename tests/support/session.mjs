/**
 * Writes a Playwright storage state holding a signed-in session for a test
 * user, so the browser tests can reach the screens behind sign-in without
 * Google. The token is minted with the same secret the test server runs with,
 * a throwaway value set by run-e2e.mjs, never the real one.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { encode } from "next-auth/jwt";

const secret = process.env.AUTH_SECRET;
const email = process.env.E2E_USER_EMAIL || "e2e@example.invalid";
const out = process.env.E2E_STORAGE_STATE || "tests/.auth/state.json";
const cookieName = "authjs.session-token";

if (!secret) {
  console.error("AUTH_SECRET is required");
  process.exit(1);
}

const value = await encode({ token: { name: "E2E", email, sub: "e2e-user", role: "customer" }, secret, salt: cookieName });
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({
  cookies: [{ name: cookieName, value, domain: "127.0.0.1", path: "/", expires: -1, httpOnly: true, secure: false, sameSite: "Lax" }],
  origins: [],
}, null, 2));
console.log(`wrote ${out}`);
