import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";
import { sendPrayerNotification, recordPrayerAudit } from "@/lib/prayer-ministry/notifications";


export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data, error } = await supabaseAdmin
    .from("prayer_request_assignments")
    .select("id,prayer_request_id,assigned_to,assigned_at,due_at,assignment_status,ended_at")
    .order("assigned_at", { ascending: false });

  if (error) {
    console.error("Prayer assignments listing failed:", error.message);
    return NextResponse.json({ error: "Unable to load assignments." }, { status: 500 });
  }

  return NextResponse.json({ assignments: data ?? [] });
}

export async function POST(request: Request) {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = await request.json();
    const requestId = typeof body.prayer_request_id === "string" ? body.prayer_request_id : "";
    const memberId = typeof body.assigned_to === "string" ? body.assigned_to : "";
    const dueAt = typeof body.due_at === "string" && body.due_at ? body.due_at : null;
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 2000) : null;

    if (!requestId || !memberId) {
      return NextResponse.json({ error: "Choose a prayer request and an active team member." }, { status: 400 });
    }

    const [{ data: member, error: memberError }, { data: prayerRequest, error: requestError }] =
      await Promise.all([
        supabaseAdmin.from("prayer_team_members")
          .select("user_id").eq("user_id", memberId).eq("is_active", true).is("removed_at", null).maybeSingle(),
        supabaseAdmin.from("prayer_requests")
          .select("id,status").eq("id", requestId).is("deleted_at", null).maybeSingle(),
      ]);

    if (memberError || requestError) {
      return NextResponse.json({ error: "Unable to verify the selected records." }, { status: 500 });
    }
    if (!member) return NextResponse.json({ error: "That team member is not active." }, { status: 404 });
    if (!prayerRequest) return NextResponse.json({ error: "Prayer request not found." }, { status: 404 });
    if (prayerRequest.status === "archived") {
      return NextResponse.json({ error: "Archived prayer requests cannot be assigned." }, { status: 409 });
    }

    if (dueAt && !Number.isFinite(Date.parse(dueAt))) {
      return NextResponse.json({ error: "Please provide a valid assignment due date." }, { status: 400 });
    }

    const { data: current, error: currentError } = await supabaseAdmin
      .from("prayer_request_assignments")
      .select("id,assigned_to")
      .eq("prayer_request_id", requestId)
      .eq("assignment_status", "active")
      .is("ended_at", null)
      .maybeSingle();

    if (currentError) {
      return NextResponse.json({ error: "Unable to check the current assignment." }, { status: 500 });
    }

    if (current?.assigned_to === memberId) {
      return NextResponse.json({ error: "This request is already assigned to that member." }, { status: 409 });
    }

    if (current) {
      const { error: endError } = await supabaseAdmin
        .from("prayer_request_assignments")
        .update({ assignment_status: "reassigned", ended_at: new Date().toISOString() })
        .eq("id", current.id)
        .eq("assignment_status", "active");

      if (endError) {
        console.error("Previous prayer assignment could not be ended:", endError.message);
        return NextResponse.json({ error: "Unable to end the previous assignment." }, { status: 500 });
      }
    }

    const { data: newAssignment, error: insertError } = await supabaseAdmin
      .from("prayer_request_assignments")
      .insert({
        prayer_request_id: requestId,
        assigned_to: memberId,
        assigned_by: access.user.id,
        due_at: dueAt,
        notes,
        assignment_status: "active",
      })
      .select("id")
      .single();

    if (insertError || !newAssignment) {
      console.error("Prayer request assignment failed:", insertError?.message ?? "No assignment row returned.");
      return NextResponse.json({ error: "The previous assignment was ended, but the new assignment could not be saved. Please review this request." }, { status: 500 });
    }

    await recordPrayerAudit({
      prayer_request_id: requestId,
      actor_id: access.user.id,
      event_type: current ? "assignment_reassigned" : "assignment_created",
      details: {
        assignment_id: newAssignment.id,
        assigned_to: memberId,
        previous_assignee: current?.assigned_to ?? null,
      },
    });

    if (current) {
      await sendPrayerNotification({
        recipient_user_id: current.assigned_to,
        prayer_request_id: requestId,
        notification_type: "assignment_reassigned",
        title: "Prayer request assignment updated",
        message: "A prayer request previously assigned to you has been reassigned.",
      });
    }

    await sendPrayerNotification({
      recipient_user_id: memberId,
      prayer_request_id: requestId,
      notification_type: "assignment_received",
      title: "A prayer request has been assigned to you",
      message: "A new prayer request is available in your prayer-team workspace.",
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Invalid assignment request." }, { status: 400 });
  }
}
