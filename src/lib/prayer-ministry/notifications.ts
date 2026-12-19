import { supabaseAdmin } from "@/lib/supabase/server";

type NotificationInput = {
  recipient_user_id: string;
  prayer_request_id?: string | null;
  notification_type: string;
  title: string;
  message: string;
};

export async function sendPrayerNotification(input: NotificationInput) {
  const { error } = await supabaseAdmin
    .from("prayer_ministry_notifications")
    .insert({
      ...input,
      prayer_request_id: input.prayer_request_id ?? null,
      sent_at: new Date().toISOString(),
    });

  if (error) {
    console.error("Prayer ministry notification failed:", error.message);
  }
}

export async function notifyPrayerAdmins(input: Omit<NotificationInput, "recipient_user_id">) {
  const { data: admins, error } = await supabaseAdmin
    .from("admin_users")
    .select("id")
    .eq("role", "admin");

  if (error) {
    console.error("Prayer ministry admin notification lookup failed:", error.message);
    return;
  }

  for (const admin of admins ?? []) {
    await sendPrayerNotification({
      ...input,
      recipient_user_id: admin.id,
    });
  }
}

export async function recordPrayerAudit(input: {
  prayer_request_id?: string | null;
  actor_id?: string | null;
  event_type: string;
  details?: Record<string, unknown>;
}) {
  const { error } = await supabaseAdmin
    .from("prayer_ministry_audit_log")
    .insert({
      prayer_request_id: input.prayer_request_id ?? null,
      original_request_id: input.prayer_request_id ?? null,
      actor_id: input.actor_id ?? null,
      event_type: input.event_type,
      details: input.details ?? {},
    });

  if (error) {
    console.error("Prayer ministry audit logging failed:", error.message);
  }
}
