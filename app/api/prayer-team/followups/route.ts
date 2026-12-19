import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requirePrayerTeamMember } from "@/lib/auth/prayer-team";
import { recordPrayerAudit } from "@/lib/prayer-ministry/notifications";

const activityTypes = ["prayer", "review", "other"];

export async function POST(request: Request) {
  const access = await requirePrayerTeamMember();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = await request.json();

    if (typeof body.assignment_id !== "string" ||
        typeof body.notes !== "string" ||
        body.notes.trim().length < 2 ||
        body.notes.length > 3000 ||
        !activityTypes.includes(body.activity_type)) {
      return NextResponse.json({ error: "Please provide a valid follow-up activity and notes." }, { status: 400 });
    }

    const { data: assignment, error: assignmentError } = await supabaseAdmin
      .from("prayer_request_assignments")
      .select("id,prayer_request_id")
      .eq("id", body.assignment_id)
      .eq("assigned_to", access.member.user_id)
      .eq("assignment_status", "active")
      .is("ended_at", null)
      .maybeSingle();

    if (assignmentError || !assignment) {
      return NextResponse.json({ error: "This request is not currently assigned to you." }, { status: 403 });
    }

    const { data: prayerRequest, error: requestError } = await supabaseAdmin
      .from("prayer_requests")
      .select("id")
      .eq("id", assignment.prayer_request_id)
      .is("deleted_at", null)
      .maybeSingle();

    if (requestError) {
      return NextResponse.json({ error: "Unable to verify the prayer request." }, { status: 500 });
    }
    if (!prayerRequest) {
      return NextResponse.json({ error: "This prayer request is no longer available." }, { status: 404 });
    }

    // Prayer-team members record internal ministry activity only.
    // Requester contact and all direct follow-up remain administrator-only.

    let nextFollowUpAt: string | null = null;
    if (body.next_follow_up_at !== undefined && body.next_follow_up_at !== null && body.next_follow_up_at !== "") {
      if (typeof body.next_follow_up_at !== "string" ||
          !Number.isFinite(Date.parse(body.next_follow_up_at))) {
        return NextResponse.json({ error: "Please provide a valid next follow-up date." }, { status: 400 });
      }
      nextFollowUpAt = new Date(body.next_follow_up_at).toISOString();
    }

    const { error } = await supabaseAdmin.from("prayer_request_followups").insert({
      prayer_request_id: assignment.prayer_request_id,
      assignment_id: assignment.id,
      recorded_by: access.member.user_id,
      activity_type: body.activity_type,
      notes: body.notes.trim(),
      contact_outcome: null,
      occurred_at: new Date().toISOString(),
      next_follow_up_at: nextFollowUpAt,
    });

    if (error) {
      console.error("Prayer follow-up recording failed:", error.message);
      return NextResponse.json({ error: "Unable to record this follow-up." }, { status: 500 });
    }

    await recordPrayerAudit({
      prayer_request_id: assignment.prayer_request_id,
      actor_id: access.member.user_id,
      event_type: "activity_recorded",
      details: {
        assignment_id: assignment.id,
        activity_type: body.activity_type,
        next_follow_up_at: nextFollowUpAt,
      },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Invalid follow-up submission." }, { status: 400 });
  }
}
