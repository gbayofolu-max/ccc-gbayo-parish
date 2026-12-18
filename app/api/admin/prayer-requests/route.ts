import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

const statuses = ["received", "praying", "answered", "archived"];

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data, error } = await supabaseAdmin
    .from("prayer_requests")
    .select("id,name,email,phone,category,request,status,admin_notes,follow_up_consent,created_at,updated_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Prayer request listing failed:", error.message);
    return NextResponse.json({ error: "Unable to load prayer requests." }, { status: 500 });
  }

  const requests = (data ?? []).map((item) => ({
    ...item,
    email: item.follow_up_consent ? item.email : null,
    phone: item.follow_up_consent ? item.phone : null,
  }));

  return NextResponse.json({ requests });
}

export async function PATCH(request: Request) {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = await request.json();
    if (typeof body.id !== "string") {
      return NextResponse.json({ error: "A valid request ID is required." }, { status: 400 });
    }

    const updates: Record<string, string | null> = {
      updated_at: new Date().toISOString(),
    };

    if (body.status !== undefined) {
      if (!statuses.includes(body.status)) {
        return NextResponse.json({ error: "Invalid status." }, { status: 400 });
      }
      if (body.status === "answered") {
        const { data: verifiedOutcome, error: outcomeError } = await supabaseAdmin
          .from("prayer_request_outcomes")
          .select("id")
          .eq("prayer_request_id", body.id)
          .eq("outcome_status", "reported_answered")
          .not("confirmed_by", "is", null)
          .not("confirmed_at", "is", null)
          .limit(1)
          .maybeSingle();

        if (outcomeError) {
          console.error("Prayer outcome verification lookup failed:", outcomeError.message);
          return NextResponse.json(
            { error: "Unable to verify the recorded outcome. Please try again." },
            { status: 500 }
          );
        }

        if (!verifiedOutcome) {
          return NextResponse.json(
            { error: "Record and confirm an answered outcome before marking this request as answered." },
            { status: 409 }
          );
        }
      }
      updates.status = body.status;
    }

    if (body.admin_notes !== undefined) {
      if (typeof body.admin_notes !== "string" || body.admin_notes.length > 5000) {
        return NextResponse.json({ error: "Notes must be 5,000 characters or fewer." }, { status: 400 });
      }
      updates.admin_notes = body.admin_notes.trim() || null;
    }

    if (Object.keys(updates).length === 1) {
      return NextResponse.json({ error: "No changes supplied." }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from("prayer_requests")
      .update(updates)
      .eq("id", body.id)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Prayer request update failed:", error.message);
      return NextResponse.json({ error: "Unable to update this request." }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Prayer request not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }
}
