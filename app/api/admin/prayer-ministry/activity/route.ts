import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data: events, error } = await supabaseAdmin
    .from("prayer_ministry_audit_log")
    .select("id,prayer_request_id,actor_id,event_type,details,created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Prayer ministry activity lookup failed:", error.message);
    return NextResponse.json({ error: "Unable to load ministry activity." }, { status: 500 });
  }

  const requestIds = [...new Set((events ?? [])
    .map((event) => event.prayer_request_id)
    .filter((id): id is string => Boolean(id)))];

  const actorIds = [...new Set((events ?? [])
    .map((event) => event.actor_id)
    .filter((id): id is string => Boolean(id)))];

  const [requestsResult, membersResult, adminsResult] = await Promise.all([
    requestIds.length
      ? supabaseAdmin.from("prayer_requests").select("id,category,status").in("id", requestIds)
      : Promise.resolve({ data: [], error: null }),
    actorIds.length
      ? supabaseAdmin.from("prayer_team_members").select("user_id,full_name").in("user_id", actorIds)
      : Promise.resolve({ data: [], error: null }),
    actorIds.length
      ? supabaseAdmin.from("admin_users").select("id").in("id", actorIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (requestsResult.error || membersResult.error || adminsResult.error) {
    console.error(
      "Prayer activity detail lookup failed:",
      requestsResult.error?.message,
      membersResult.error?.message,
      adminsResult.error?.message
    );
    return NextResponse.json({ error: "Unable to load activity details." }, { status: 500 });
  }

  const requests = new Map((requestsResult.data ?? []).map((item) => [item.id, item]));
  const members = new Map((membersResult.data ?? []).map((item) => [item.user_id, item.full_name]));
  const admins = new Set((adminsResult.data ?? []).map((item) => item.id));

  return NextResponse.json({
    events: (events ?? []).map((event) => ({
      id: event.id,
      event_type: event.event_type,
      details: event.details,
      created_at: event.created_at,
      actor_name: event.actor_id
        ? members.get(event.actor_id) ?? (admins.has(event.actor_id) ? "Administrator" : "Former/unavailable account")
        : "System",
      prayer_request: event.prayer_request_id
        ? requests.get(event.prayer_request_id) ?? null
        : null,
    })),
  });
}
