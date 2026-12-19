import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";
import { sendPrayerNotification } from "@/lib/prayer-ministry/notifications";

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data: outcomes, error } = await supabaseAdmin
    .from("prayer_request_outcomes")
    .select("id,prayer_request_id,reported_by,outcome_status,outcome_description,confirmation_source,confirmed_by,confirmed_at,created_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Prayer outcome listing failed:", error.message);
    return NextResponse.json({ error: "Unable to load outcome reports." }, { status: 500 });
  }

  const requestIds = [...new Set((outcomes ?? []).map((item) => item.prayer_request_id))];
  const userIds = [...new Set((outcomes ?? []).flatMap((item) =>
    [item.reported_by, item.confirmed_by].filter((id): id is string => Boolean(id))
  ))];

  const [requestsResult, membersResult, adminsResult] = await Promise.all([
    requestIds.length
      ? supabaseAdmin.from("prayer_requests").select("id,name,category,request,status,deleted_at").in("id", requestIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length
      ? supabaseAdmin.from("prayer_team_members").select("user_id,full_name").in("user_id", userIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length
      ? supabaseAdmin.from("admin_users").select("id").in("id", userIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (requestsResult.error || membersResult.error || adminsResult.error) {
    console.error("Prayer outcome details lookup failed:", requestsResult.error?.message, membersResult.error?.message, adminsResult.error?.message);
    return NextResponse.json({ error: "Unable to load outcome report details." }, { status: 500 });
  }

  const requests = new Map((requestsResult.data ?? []).map((item) => [item.id, item]));
  const members = new Map((membersResult.data ?? []).map((item) => [item.user_id, item.full_name]));
  const admins = new Set((adminsResult.data ?? []).map((item) => item.id));

  return NextResponse.json({
    outcomes: (outcomes ?? []).map((item) => ({
      ...item,
      reporter_name: members.get(item.reported_by) ?? (admins.has(item.reported_by) ? "Administrator" : "Prayer-team account"),
      confirmer_name: item.confirmed_by
        ? members.get(item.confirmed_by) ?? (admins.has(item.confirmed_by) ? "Administrator" : "Administrator account")
        : null,
      prayer_request: requests.get(item.prayer_request_id) ?? null,
    })),
  });
}

export async function PATCH(request: Request) {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = await request.json();
    if (typeof body.id !== "string" || !body.id.trim()) {
      return NextResponse.json({ error: "A valid outcome report ID is required." }, { status: 400 });
    }

    const { data: outcome, error: lookupError } = await supabaseAdmin
      .from("prayer_request_outcomes")
      .select("id,prayer_request_id,reported_by,outcome_status,confirmed_by,confirmed_at")
      .eq("id", body.id)
      .maybeSingle();

    if (lookupError) {
      console.error("Prayer outcome lookup failed:", lookupError.message);
      return NextResponse.json({ error: "Unable to retrieve this outcome report." }, { status: 500 });
    }
    if (!outcome) {
      return NextResponse.json({ error: "Outcome report not found." }, { status: 404 });
    }
    if (outcome.outcome_status !== "reported_answered") {
      return NextResponse.json({ error: "Only reports marked as answered can be confirmed." }, { status: 409 });
    }
    if (outcome.confirmed_by || outcome.confirmed_at) {
      return NextResponse.json({ error: "This outcome report has already been confirmed." }, { status: 409 });
    }

    const { data: prayerRequest, error: requestError } = await supabaseAdmin
      .from("prayer_requests")
      .select("id")
      .eq("id", outcome.prayer_request_id)
      .is("deleted_at", null)
      .maybeSingle();

    if (requestError) {
      console.error("Prayer request verification failed:", requestError.message);
      return NextResponse.json({ error: "Unable to verify the associated prayer request." }, { status: 500 });
    }
    if (!prayerRequest) {
      return NextResponse.json({ error: "The associated prayer request is unavailable or archived." }, { status: 409 });
    }

    const confirmedAt = new Date().toISOString();
    const { data: confirmed, error: confirmError } = await supabaseAdmin
      .from("prayer_request_outcomes")
      .update({ confirmed_by: access.user.id, confirmed_at: confirmedAt })
      .eq("id", body.id)
      .is("confirmed_by", null)
      .is("confirmed_at", null)
      .select("id")
      .maybeSingle();

    if (confirmError) {
      console.error("Prayer outcome confirmation failed:", confirmError.message);
      return NextResponse.json({ error: "Unable to confirm this outcome report." }, { status: 500 });
    }
    if (!confirmed) {
      return NextResponse.json({ error: "This report has already been confirmed by another action." }, { status: 409 });
    }

    const { error: auditError } = await supabaseAdmin
      .from("prayer_ministry_audit_log")
      .insert({
        prayer_request_id: outcome.prayer_request_id,
        original_request_id: outcome.prayer_request_id,
        actor_id: access.user.id,
        event_type: "outcome_confirmed",
        details: { outcome_id: outcome.id, confirmed_at: confirmedAt },
      });

    if (auditError) {
      console.error("Prayer outcome confirmation audit log failed:", auditError.message);
    }

    await sendPrayerNotification({
      recipient_user_id: outcome.reported_by,
      prayer_request_id: outcome.prayer_request_id,
      notification_type: "outcome_confirmed",
      title: "Your outcome report has been reviewed",
      message: "An administrator has reviewed and confirmed your reported answered outcome.",
    });

    return NextResponse.json({ success: true, confirmed_at: confirmedAt });
  } catch {
    return NextResponse.json({ error: "Invalid confirmation request." }, { status: 400 });
  }
}
