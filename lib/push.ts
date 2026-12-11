import "server-only";

import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

import { VAPID_PUBLIC_KEY } from "@/lib/push-config";

/**
 * Phone notifications. The in-app bell stays exactly as it is: this only adds a
 * second channel for the people who turned it on, and it is always best effort.
 * No VAPID private key on the server means no push is attempted, so a deploy
 * without the key behaves like today.
 */

export type PushPayload = { title: string; body: string; url?: string };
export type PushResult = { sent: number; removed: number; skipped: boolean };

const READ_BATCH = 200;
const SEND_BATCH = 20;
const TTL_SECONDS = 3600;

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

type Row = { endpoint: string; p256dh: string; auth: string };

/**
 * Writes what the push service said about one device, so the next "did it
 * arrive" question has an answer that outlives the request. Best effort: a
 * failed write must never turn a send into an error.
 */
async function recordResult(
  supabase: ReturnType<typeof adminClient>,
  endpoint: string,
  status: number | null,
  error: string | null,
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase
      .from("push_subscriptions")
      .update({ last_status: status, last_error: error, last_sent_at: new Date().toISOString() })
      .eq("endpoint", endpoint);
  } catch {
    /* the record is a convenience, never a requirement */
  }
}

export async function sendPushToEmails(emails: string[], payload: PushPayload): Promise<PushResult> {
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? "").trim();
  const unique = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))];
  if (!privateKey || !unique.length) return { sent: 0, removed: 0, skipped: true };

  const supabase = adminClient();
  if (!supabase) return { sent: 0, removed: 0, skipped: true };

  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "https://haddir.net", VAPID_PUBLIC_KEY, privateKey);
  } catch {
    return { sent: 0, removed: 0, skipped: true };
  }

  const rows: Row[] = [];
  for (let i = 0; i < unique.length; i += READ_BATCH) {
    const { data, error } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .in("user_email", unique.slice(i, i + READ_BATCH));
    if (error) return { sent: 0, removed: 0, skipped: false };
    rows.push(...((data ?? []) as Row[]));
  }
  if (!rows.length) return { sent: 0, removed: 0, skipped: false };

  const body = JSON.stringify(payload);
  let sent = 0;
  let removed = 0;

  for (let i = 0; i < rows.length; i += SEND_BATCH) {
    const chunk = rows.slice(i, i + SEND_BATCH);
    await Promise.all(chunk.map(async (row) => {
      try {
        const response = await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          body,
          { TTL: TTL_SECONDS },
        );
        sent += 1;
        await recordResult(supabase, row.endpoint, response?.statusCode ?? 201, null);
      } catch (error) {
        // 404 and 410 mean the browser threw the subscription away: drop the row
        // so the next send does not spend time on a device that is gone.
        const status = (error as { statusCode?: number }).statusCode ?? null;
        if (status === 404 || status === 410) {
          await supabase.from("push_subscriptions").delete().eq("endpoint", row.endpoint);
          removed += 1;
        } else {
          // Everything else used to disappear. Keep what came back instead.
          const message = error instanceof Error ? error.message : String(error);
          await recordResult(supabase, row.endpoint, status, message.slice(0, 300));
        }
      }
    }));
  }

  return { sent, removed, skipped: false };
}
