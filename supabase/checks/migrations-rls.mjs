#!/usr/bin/env node
/**
 * Row-level security is not optional on a table the browser can reach: the anon
 * key ships in the bundle, so a public table without RLS is readable by anyone.
 * And a table with RLS on but no policy is readable by nobody, which looks like
 * a bug rather than a decision. Both are easy to get wrong in a migration that
 * is 300 lines long.
 *
 * This check reads the migration files, so it fails before a deploy instead of
 * after one:
 *   1. every table in public must have "enable row level security" somewhere in
 *      the migrations;
 *   2. from CUTOVER on, the create table and its policies must live in the same
 *      file, or the file must say in as many words that the table is server-only.
 *
 * The database itself is checked by supabase/checks/rls_coverage.sql, which
 * answers the same question about what is actually live.
 *
 * Run: npm run check:rls
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = new URL("../migrations/", import.meta.url).pathname;

/**
 * The first migration that has to satisfy the same-file rule. Everything before
 * it was written before the rule existed; those tables are still required to
 * have RLS enabled somewhere, and rls_coverage.sql is what proves they do.
 */
const CUTOVER = "20261211001700";

const files = readdirSync(DIR).filter((name) => /^\d+.*\.sql$/.test(name)).sort();

const created = [];          // { file, table }
const rlsEnabled = new Set(); // tables with "enable row level security" anywhere
const policyFiles = new Map(); // table -> files that create a policy on it
const serverOnly = new Set(); // tables whose migration says so

for (const file of files) {
  const sql = readFileSync(join(DIR, file), "utf8");
  for (const m of sql.matchAll(/create table (?:if not exists )?public\.([a-z0-9_]+)/gi)) {
    created.push({ file, table: m[1] });
  }
  for (const m of sql.matchAll(/alter table public\.([a-z0-9_]+)\s+enable row level security/gi)) {
    rlsEnabled.add(m[1]);
  }
  for (const m of sql.matchAll(/create policy [^;]*?\bon public\.([a-z0-9_]+)\b/gi)) {
    const list = policyFiles.get(m[1]) ?? [];
    list.push(file);
    policyFiles.set(m[1], list);
  }
  for (const m of sql.matchAll(/--\s*server-only:\s*([a-z0-9_, ]+)$/gim)) {
    for (const table of m[1].split(",")) serverOnly.add(table.trim());
  }
}

const failures = [];
for (const { file, table } of created) {
  if (!rlsEnabled.has(table)) {
    failures.push(`${file}: public.${table} never gets "enable row level security"`);
    continue;
  }
  if (file.split("_")[0] < CUTOVER) continue;

  const sql = readFileSync(join(DIR, file), "utf8");
  if (!new RegExp(`alter table public\\.${table}\\s+enable row level security`, "i").test(sql)) {
    failures.push(`${file}: public.${table} is created here but RLS is enabled in another file`);
  }
  const hasPolicyHere = (policyFiles.get(table) ?? []).includes(file);
  if (!hasPolicyHere && !serverOnly.has(table)) {
    failures.push(`${file}: public.${table} has no policy here and is not marked "-- server-only: ${table}"`);
  }
}

if (failures.length) {
  console.error("RLS check failed:\n");
  for (const failure of failures) console.error("  " + failure);
  console.error("\nRun supabase/checks/rls_coverage.sql to see what the database actually has.");
  process.exit(1);
}

const serverOnlyCount = [...new Set(created.map((c) => c.table))].filter((t) => !policyFiles.has(t)).length;
console.log(
  `RLS check passed: ${created.length} tables across ${files.length} migrations, all with RLS enabled; ` +
  `${serverOnlyCount} of them server-only (RLS on, no client policy).`,
);
