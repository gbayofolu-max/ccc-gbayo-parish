import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/roles";
import { supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const fields = "sermon_id,title,theme,first_lesson,second_lesson,outline,slides,private_notes,review_status,revision,approved_at";

function validText(value: unknown, limit: number) {
  return typeof value === "string" && value.length <= limit;
}

export async function GET() {
  const access = await requireRole(["preacher"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data: decks, error } = await supabaseAdmin
    .from("sermon_deck_workspaces")
    .select(fields)
    .eq("assigned_to", access.user.id);

  if (error) {
    return NextResponse.json({ error: "Unable to load assignments." }, { status: 500 });
  }

  const ids = (decks ?? []).map(d => d.sermon_id).filter(id => id > 0);
  const { data: sermons, error: sermonError } = ids.length
    ? await supabaseAdmin.from("sermons").select("id,title").in("id", ids)
    : { data: [], error: null };

  if (sermonError) {
    return NextResponse.json({ error: "Unable to load sermons." }, { status: 500 });
  }

  return NextResponse.json({
    decks: (decks ?? []).map(d => ({
      ...d,
      title: d.title || sermons?.find(s => s.id === d.sermon_id)?.title || "Untitled sermon",
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}


export async function POST(req: NextRequest) {
  const access = await requireRole(["preacher"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body.title !== "string" ||
      !body.title.trim() || body.title.length > 250) {
    return NextResponse.json({ error: "Enter a sermon title (maximum 250 characters)." }, { status: 400 });
  }
  const optional = ["theme", "first_lesson", "second_lesson", "outline"] as const;
  for (const key of optional) {
    if (body[key] != null && !validText(body[key], 10000)) {
      return NextResponse.json({ error: "Invalid preparation details." }, { status: 400 });
    }
  }
  const { data, error } = await supabaseAdmin.from("sermon_deck_workspaces")
    .insert({
      assigned_to: access.user.id,
      assigned_by: access.user.id,
      title: body.title.trim(),
      theme: body.theme?.trim() || null,
      first_lesson: body.first_lesson?.trim() || null,
      second_lesson: body.second_lesson?.trim() || null,
      outline: body.outline?.trim() || null,
    }).select(fields).single();
  if (error) {
    return NextResponse.json({ error: "Unable to create sermon workspace." }, { status: 500 });
  }
  return NextResponse.json({ deck: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const access = await requireRole(["preacher"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const body = await req.json().catch(() => null);
  if (!body || !Number.isSafeInteger(body.sermon_id) ||
      body.sermon_id === 0 || !Number.isSafeInteger(body.revision) ||
      body.revision < 1 || !["draft", "approved"].includes(body.status) ||
      !Array.isArray(body.slides) || body.slides.length > 200 ||
      !body.private_notes || typeof body.private_notes !== "object" ||
      Array.isArray(body.private_notes)) {
    return NextResponse.json({ error: "Invalid deck." }, { status: 400 });
  }

  const details: Record<string, string | null> = {};
  if (body.sermon_id < 0) {
    if (typeof body.title !== "string" ||
        !body.title.trim() || body.title.length > 250) {
      return NextResponse.json({ error: "Enter a sermon title (maximum 250 characters)." }, { status: 400 });
    }
    details.title = body.title.trim();
    for (const key of ["theme", "first_lesson", "second_lesson", "outline"]) {
      const value = body[key];
      if (value != null && !validText(value, 10000)) {
        return NextResponse.json({ error: "Invalid preparation details." }, { status: 400 });
      }
      details[key] = value?.trim() || null;
    }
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
      ...details,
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
    .select(fields)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Unable to save deck." }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Assignment changed. Reload before saving." }, { status: 409 });
  }
  return NextResponse.json({ deck: data });
}
