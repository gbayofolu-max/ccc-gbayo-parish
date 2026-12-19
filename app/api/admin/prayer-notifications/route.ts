import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data, error } = await supabaseAdmin
    .from("prayer_ministry_notifications")
    .select("id,notification_type,title,message,read_at,created_at")
    .eq("recipient_user_id", access.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Admin prayer notifications lookup failed:", error.message);
    return NextResponse.json({ error: "Unable to load notifications." }, { status: 500 });
  }

  return NextResponse.json({ notifications: data ?? [] });
}

export async function PATCH(request: Request) {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = await request.json();
    if (typeof body.id !== "string" || !body.id.trim()) {
      return NextResponse.json({ error: "A notification ID is required." }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from("prayer_ministry_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", body.id)
      .eq("recipient_user_id", access.user.id)
      .is("read_at", null)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Admin notification update failed:", error.message);
      return NextResponse.json({ error: "Unable to update notification." }, { status: 500 });
    }

    return NextResponse.json({ success: true, updated: Boolean(data) });
  } catch {
    return NextResponse.json({ error: "Invalid notification request." }, { status: 400 });
  }
}
