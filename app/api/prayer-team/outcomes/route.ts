import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requirePrayerTeamMember } from "@/lib/auth/prayer-team";
import { notifyPrayerAdmins } from "@/lib/prayer-ministry/notifications";

const outcomeStatuses = [
  "reported_answered",
  "ongoing",
  "not_yet_answered",
];

const confirmationSources = [
  "requester",
  "assigned_member",
  "administrator",
  "other",
];

export async function POST(request: Request) {
  const access = await requirePrayerTeamMember();

  if (!access.ok) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status }
    );
  }

  try {
    const body = await request.json();

    const assignmentId =
      typeof body.assignment_id === "string" ? body.assignment_id : "";
    const outcomeStatus =
      typeof body.outcome_status === "string" ? body.outcome_status : "";
    const description =
      typeof body.outcome_description === "string"
        ? body.outcome_description.trim()
        : "";
    const confirmationSource =
      typeof body.confirmation_source === "string"
        ? body.confirmation_source
        : "";

    if (
      !assignmentId ||
      !outcomeStatuses.includes(outcomeStatus) ||
      description.length < 5 ||
      description.length > 3000 ||
      !confirmationSources.includes(confirmationSource)
    ) {
      return NextResponse.json(
        { error: "Please provide a valid outcome, description and confirmation source." },
        { status: 400 }
      );
    }

    const { data: assignment, error: assignmentError } = await supabaseAdmin
      .from("prayer_request_assignments")
      .select("id,prayer_request_id")
      .eq("id", assignmentId)
      .eq("assigned_to", access.member.user_id)
      .eq("assignment_status", "active")
      .is("ended_at", null)
      .maybeSingle();

    if (assignmentError) {
      console.error("Prayer outcome assignment lookup failed:", assignmentError.message);
      return NextResponse.json(
        { error: "Unable to verify this assignment." },
        { status: 500 }
      );
    }

    if (!assignment) {
      return NextResponse.json(
        { error: "This request is not currently assigned to you." },
        { status: 403 }
      );
    }

    const { data: prayerRequest, error: requestError } = await supabaseAdmin
      .from("prayer_requests")
      .select("id,status")
      .eq("id", assignment.prayer_request_id)
      .is("deleted_at", null)
      .maybeSingle();

    if (requestError) {
      return NextResponse.json(
        { error: "Unable to verify the prayer request." },
        { status: 500 }
      );
    }

    if (!prayerRequest) {
      return NextResponse.json(
        { error: "This prayer request is no longer available." },
        { status: 404 }
      );
    }

    if (prayerRequest.status === "archived") {
      return NextResponse.json(
        { error: "An archived prayer request cannot receive a new outcome report." },
        { status: 409 }
      );
    }

    const { data: outcome, error: outcomeError } = await supabaseAdmin
      .from("prayer_request_outcomes")
      .insert({
        prayer_request_id: assignment.prayer_request_id,
        reported_by: access.member.user_id,
        outcome_status: outcomeStatus,
        outcome_description: description,
        confirmation_source: confirmationSource,
        confirmed_by: null,
        confirmed_at: null,
      })
      .select("id")
      .single();

    if (outcomeError || !outcome) {
      console.error(
        "Prayer outcome report could not be saved:",
        outcomeError?.message
      );
      return NextResponse.json(
        { error: "Unable to save this outcome report." },
        { status: 500 }
      );
    }

    const { error: auditError } = await supabaseAdmin
      .from("prayer_ministry_audit_log")
      .insert({
        prayer_request_id: assignment.prayer_request_id,
        original_request_id: assignment.prayer_request_id,
        actor_id: access.member.user_id,
        event_type: "outcome_reported",
        details: {
          outcome_id: outcome.id,
          outcome_status: outcomeStatus,
          confirmation_source: confirmationSource,
        },
      });

    if (auditError) {
      console.error("Prayer outcome audit logging failed:", auditError.message);
    }

    await notifyPrayerAdmins({
      prayer_request_id: assignment.prayer_request_id,
      notification_type: "outcome_reported",
      title: "Prayer outcome report needs review",
      message: "A prayer-team member has submitted an outcome report for administrator review.",
    });

    return NextResponse.json({
      success: true,
      message: "Outcome report submitted for administrator review.",
      outcome_id: outcome.id,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid outcome report submission." },
      { status: 400 }
    );
  }
}
