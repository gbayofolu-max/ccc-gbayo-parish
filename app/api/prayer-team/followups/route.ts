import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requirePrayerTeamMember } from "@/lib/auth/prayer-team";

const activityTypes = ["prayer", "phone_call", "message", "in_person", "review", "other"];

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
      .select("id,follow_up_consent")
      .eq("id", assignment.prayer_request_id)
      .is("deleted_at", null)
      .maybeSingle();

    if (requestError) {
      return NextResponse.json({ error: "Unable to verify the prayer request." }, { status: 500 });
    }
    if (!prayerRequest) {
      return NextResponse.json({ error: "This prayer request is no longer available." }, { status: 404 });
    }

    const directContact = ["phone_call", "message", "in_person"].includes(body.activity_type);
    const contactOutcome = typeof body.contact_outcome === "string"
      ? body.contact_outcome.trim()
      : "";

    if ((directContact || contactOutcome) && !prayerRequest.follow_up_consent) {
      return NextResponse.json({ error: "The requester has not given permission for direct follow-up." }, { status: 403 });
    }

    if (contactOutcome.length > 500) {
      return NextResponse.json({ error: "Contact outcome must be 500 characters or fewer." }, { status: 400 });
    }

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
      contact_outcome: contactOutcome || null,
      occurred_at: new Date().toISOString(),
      next_follow_up_at: nextFollowUpAt,
    });

    if (error) {
      console.error("Prayer follow-up recording failed:", error.message);
      return NextResponse.json({ error: "Unable to record this follow-up." }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Invalid follow-up submission." }, { status: 400 });
  }
}
