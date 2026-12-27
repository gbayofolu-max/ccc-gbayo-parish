import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/roles";
import { supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await requireRole(["preacher"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data: decks, error } = await supabaseAdmin
    .from("sermon_deck_workspaces")
    .select("sermon_id,slides,private_notes,review_status,revision,approved_at")
    .eq("assigned_to", access.user.id);

  if (error) {
    return NextResponse.json({ error: "Unable to load assignments." }, { status: 500 });
  }

  const ids = (decks ?? []).map(d => d.sermon_id);
  const { data: sermons, error: sermonError } = ids.length
    ? await supabaseAdmin.from("sermons").select("id,title").in("id", ids)
    : { data: [], error: null };

  if (sermonError) {
    return NextResponse.json({ error: "Unable to load sermons." }, { status: 500 });
  }

  return NextResponse.json({
    decks: (decks ?? []).map(d => ({
      ...d,
      title: sermons?.find(s => s.id === d.sermon_id)?.title ?? "Untitled sermon",
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(req: NextRequest) {
  const access = await requireRole(["preacher"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const body = await req.json().catch(() => null);
  if (!body || !Number.isSafeInteger(body.sermon_id) ||
      body.sermon_id < 1 || !Number.isSafeInteger(body.revision) ||
      body.revision < 1 || !["draft", "approved"].includes(body.status) ||
      !Array.isArray(body.slides) || body.slides.length > 200 ||
      !body.private_notes || typeof body.private_notes !== "object" ||
      Array.isArray(body.private_notes)) {
    return NextResponse.json({ error: "Invalid deck." }, { status: 400 });
  }

  const slides: string[] = [];
  const notes: Record<string, string> = {};
  for (let i = 0; i < body.slides.length; i++) {
    const slide = body.slides[i];
    const note = body.private_notes[String(i)] ?? "";
    if (typeof slide !== "string" || slide.length > 3000 ||
        typeof note !== "string" || note.length > 10000) {
      return NextResponse.json({ error: "Invalid slide or note." }, { status: 400 });
    }
    slides.push(slide);
    notes[String(i)] = note;
  }

  if (body.status === "approved" &&
      (!slides.length || slides.some(s => !s.trim()))) {
    return NextResponse.json({ error: "Every slide must have text before approval." }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("sermon_deck_workspaces")
    .update({
      slides,
      private_notes: notes,
      review_status: body.status,
      approved_at: body.status === "approved" ? new Date().toISOString() : null,
      revision: body.revision + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("sermon_id", body.sermon_id)
    .eq("assigned_to", access.user.id)
    .eq("revision", body.revision)
    .select("sermon_id,slides,private_notes,review_status,revision,approved_at")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Unable to save deck." }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Assignment changed. Reload before saving." }, { status: 409 });
  }
  return NextResponse.json({ deck: data });
}
