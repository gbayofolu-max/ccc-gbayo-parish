import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export async function GET() {
  const access = await requireRole(["admin", "operator"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data: workspaces, error } = await supabaseAdmin
    .from("sermon_deck_workspaces")
    .select("sermon_id,title,slides,revision,updated_at")
    .eq("review_status", "approved")
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Unable to load approved decks." }, { status: 500 });
  }

  const ids = (workspaces ?? [])
    .filter(w => !w.title && w.sermon_id > 0)
    .map(w => w.sermon_id);

  const { data: sermons, error: sermonError } = ids.length
    ? await supabaseAdmin.from("sermons").select("id,title").in("id", ids)
    : { data: [], error: null };

  if (sermonError) {
    return NextResponse.json({ error: "Unable to load sermon titles." }, { status: 500 });
  }

  const titles = new Map((sermons ?? []).map(s => [s.id, s.title]));
  const decks = (workspaces ?? []).map(w => ({
    sermon_id: w.sermon_id,
    title: w.title || titles.get(w.sermon_id) || "Untitled sermon",
    slides: w.slides,
    revision: w.revision,
    updated_at: w.updated_at,
  }));

  return NextResponse.json({ decks }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
