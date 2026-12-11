import "server-only";

import { createClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { VAPID_PUBLIC_KEY } from "@/lib/push-config";

/**
 * TEMPORARY diagnostic, for answering one question: what does the push service
 * actually answer for this person's own device?
 *
 * It sends one harmless notification to the caller's own subscription rows and
 * returns exactly what came back — status code and response body — instead of
 * swallowing it the way the real sender does. It can never reach another
 * person's device: the rows are selected by the signed-in email and nothing
 * else. Remove this route once the question is answered.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TEST_PAYLOAD = {
  title: "اختبار إشعارات حاضر",
  body: "لو وصلتك هذه، الإشعارات شغالة على الجهاز ده.",
  url: "/notifications",
};

const MAX_SENDS = 3;

/**
 * What the module looks like at runtime, in the built server. web-push 4 ships
 * ESM with named exports only, so a default import is undefined here and every
 * send fails before it starts. This probe makes that visible without a session.
 */
const moduleProbe = {
  setVapidDetails: typeof setVapidDetails,
  sendNotification: typeof sendNotification,
};

function host(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "invalid-endpoint";
  }
}

type Row = { endpoint: string; p256dh: string; auth: string };

async function diagnose() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "سجّل الدخول الأول", module: moduleProbe }, { status: 401 });

  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? "").trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "https://haddir.net";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // The config answer on its own is useful: a missing key means the real sender
  // returns {skipped:true} and never calls the push service at all.
  const config = {
    vapidPrivateKeyPresent: privateKey.length > 0,
    vapidPrivateKeyLength: privateKey.length,
    subject,
    subjectFromEnv: Boolean(process.env.VAPID_SUBJECT?.trim()),
  };
  if (!privateKey || !url || !serviceKey) {
    return NextResponse.json({ ok: false, stage: "config", module: moduleProbe, config }, { headers: { "Cache-Control": "no-store" } });
  }

  const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_email", email)
    .limit(MAX_SENDS);
  if (error) {
    return NextResponse.json({ ok: false, stage: "read", module: moduleProbe, error: error.message, config }, { status: 500 });
  }

  const rows = (data ?? []) as Row[];
  if (!rows.length) {
    return NextResponse.json({ ok: false, stage: "no-subscription", module: moduleProbe, email, config }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    setVapidDetails(subject, VAPID_PUBLIC_KEY, privateKey);
  } catch (error) {
    return NextResponse.json(
      { ok: false, stage: "vapid-details", module: moduleProbe, error: error instanceof Error ? error.message : String(error), config },
      { status: 500 },
    );
  }

  const body = JSON.stringify(TEST_PAYLOAD);
  const results = await Promise.all(rows.map(async (row) => {
    try {
      const response = await sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
        body,
        { TTL: 300 },
      );
      return { endpointHost: host(row.endpoint), ok: true, status: response?.statusCode ?? null, responseBody: String(response?.body ?? "").slice(0, 500) };
    } catch (error) {
      const pushError = error as { statusCode?: number; body?: string; message?: string; headers?: Record<string, string> };
      return {
        endpointHost: host(row.endpoint),
        ok: false,
        status: pushError.statusCode ?? null,
        responseBody: String(pushError.body ?? "").slice(0, 500),
        message: String(pushError.message ?? error).slice(0, 300),
      };
    }
  }));

  return NextResponse.json({ ok: results.every((result) => result.ok), stage: "sent", module: moduleProbe, email, config, results }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  return diagnose();
}

export async function POST() {
  return diagnose();
}
