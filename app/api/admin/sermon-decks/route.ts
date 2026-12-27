import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/roles";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const [sermons, preachers, decks] = await Promise.all([
    supabaseAdmin
      .from("sermons")
      .select("id,title,preacher,preached_on,status")
      .order("id", { ascending: false }),
    supabaseAdmin
      .from("admin_users")
      .select("id,email")
      .eq("role", "preacher")
      .order("email"),
    supabaseAdmin
      .from("sermon_deck_workspaces")
      .select("sermon_id,title,assigned_to,review_status,revision,approved_at"),
  ]);

  if (sermons.error || preachers.error || decks.error) {
    return NextResponse.json(
      { error: "Unable to load sermon assignments." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    sermons: sermons.data,
    preachers: preachers.data,
    decks: decks.data,
  });
}

export async function POST(request: NextRequest) {
  const access = await requireRole(["admin"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  let body: { sermon_id?: unknown; assigned_to?: unknown };
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { sermon_id, assigned_to } = body;
  if (
    typeof sermon_id !== "number" ||
    !Number.isSafeInteger(sermon_id) ||
    sermon_id <= 0 ||
    typeof assigned_to !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assigned_to)
  ) {
    return NextResponse.json({ error: "Select a valid sermon and preacher." }, { status: 400 });
  }

  const [sermon, preacher] = await Promise.all([
    supabaseAdmin.from("sermons").select("id").eq("id", sermon_id).maybeSingle(),
    supabaseAdmin.from("admin_users").select("id")
      .eq("id", assigned_to).eq("role", "preacher").maybeSingle(),
  ]);

  if (sermon.error || preacher.error) {
    return NextResponse.json({ error: "Unable to verify assignment." }, { status: 500 });
  }
  if (!sermon.data || !preacher.data) {
    return NextResponse.json({ error: "Sermon or preacher not found." }, { status: 404 });
  }

  // Create a new workspace without overwriting an existing deck.
  const { data, error } = await supabaseAdmin
    .from("sermon_deck_workspaces")
    .insert({
      sermon_id,
      assigned_to,
      assigned_by: access.user.id,
    })
    .select("sermon_id,title,assigned_to,review_status,revision,approved_at")
    .single();

  if (error?.code === "23505") {
    return NextResponse.json(
      { error: "This sermon already has an assigned workspace." },
      { status: 409 }
    );
  }
  if (error) {
    return NextResponse.json({ error: "Unable to assign sermon." }, { status: 500 });
  }

  return NextResponse.json({ deck: data }, { status: 201 });
}
