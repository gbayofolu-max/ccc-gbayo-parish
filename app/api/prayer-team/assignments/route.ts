import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requirePrayerTeamMember } from "@/lib/auth/prayer-team";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await requirePrayerTeamMember();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data: assignments, error: assignmentError } = await supabaseAdmin
    .from("prayer_request_assignments")
    .select("id,prayer_request_id,assigned_at,due_at,notes")
    .eq("assigned_to", access.member.user_id)
    .eq("assignment_status", "active")
    .is("ended_at", null)
    .order("assigned_at", { ascending: false });

  if (assignmentError) {
    console.error("Prayer assignments lookup failed:", assignmentError.message);
    return NextResponse.json({ error: "Unable to load assigned requests." }, { status: 500 });
  }

  const rows = assignments ?? [];
  if (rows.length === 0) return NextResponse.json({ assignments: [] });

  const ids = rows.map((row) => row.prayer_request_id);
  const { data: requests, error: requestError } = await supabaseAdmin
    .from("prayer_requests")
    .select("id,name,email,phone,category,request,status,follow_up_consent,created_at")
    .in("id", ids)
    .is("deleted_at", null);

  if (requestError) {
    console.error("Assigned prayer requests lookup failed:", requestError.message);
    return NextResponse.json({ error: "Unable to load assigned requests." }, { status: 500 });
  }

  const requestMap = new Map((requests ?? []).map((request) => [request.id, request]));
  const result = rows.flatMap((assignment) => {
    const request = requestMap.get(assignment.prayer_request_id);
    if (!request) return [];

    return [{
      assignment_id: assignment.id,
      assigned_at: assignment.assigned_at,
      due_at: assignment.due_at,
      assignment_notes: assignment.notes,
      request: {
        ...request,
        email: request.follow_up_consent ? request.email : null,
        phone: request.follow_up_consent ? request.phone : null,
      },
    }];
  });

  return NextResponse.json({ assignments: result });
}
