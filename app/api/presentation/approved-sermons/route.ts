import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export async function GET() {
  const access = await requireRole(["admin", "operator"]);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status }
    );
  }

  const { data: workspaces, error: workspaceError } = await supabaseAdmin
    .from("sermon_deck_workspaces")
    .select("sermon_id, slides, revision, updated_at")
    .eq("review_status", "approved")
    .order("updated_at", { ascending: false });

  if (workspaceError) {
    return NextResponse.json(
      { error: workspaceError.message },
      { status: 500 }
    );
  }

  if (!workspaces?.length) {
    return NextResponse.json(
      { decks: [] },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const sermonIds = workspaces.map((workspace) => workspace.sermon_id);

  const { data: sermons, error: sermonError } = await supabaseAdmin
    .from("sermons")
    .select("id, title")
    .in("id", sermonIds);

  if (sermonError) {
    return NextResponse.json(
      { error: sermonError.message },
      { status: 500 }
    );
  }

  const titles = new Map(
    (sermons ?? []).map((sermon) => [sermon.id, sermon.title])
  );

  const decks = workspaces.map((workspace) => ({
    sermon_id: workspace.sermon_id,
    title: titles.get(workspace.sermon_id) ?? "Untitled sermon",
    slides: workspace.slides,
    revision: workspace.revision,
    updated_at: workspace.updated_at,
  }));

  return NextResponse.json(
    { decks },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
