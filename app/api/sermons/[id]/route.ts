import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  if (!/^\d+$/.test(id)) {
    return NextResponse.json(
      { error: "Invalid sermon ID." },
      { status: 400 }
    );
  }

  const { data: sermon, error: sermonError } = await supabaseAdmin
    .from("sermons")
    .select("*, sermon_media(*)")
    .eq("id", id)
    .maybeSingle();

  if (sermonError) {
    console.error("Sermon detail query failed:", sermonError.message);
    return NextResponse.json(
      { error: "Unable to load sermon." },
      { status: 500 }
    );
  }

  if (!sermon) {
    return NextResponse.json(
      { error: "Sermon not found." },
      { status: 404 }
    );
  }

  const isPublic =
    sermon.status === "ready" &&
    sermon.publication_status === "published";

  let isAdmin = false;

  if (!isPublic) {
    const access = await requireRole(["admin", "operator"]);

    if (!access.ok) {
      return NextResponse.json(
        { error: "Sermon not found." },
        { status: 404 }
      );
    }

    isAdmin = true;
  }

  let postsQuery = supabaseAdmin
    .from("sermon_posts")
    .select("*")
    .eq("sermon_id", id);

  if (!isAdmin) {
    postsQuery = postsQuery.eq("status", "published");
  }

  const { data: posts, error: postsError } = await postsQuery
    .order("day_index", { ascending: true });

  if (postsError) {
    return NextResponse.json(
      { error: "Unable to load sermon posts." },
      { status: 500 }
    );
  }

  if (isPublic) {
    const publicSermon = { ...sermon };
    delete publicSermon.full_text;
    delete publicSermon.error_message;
    delete publicSermon.created_by;

    return NextResponse.json({
      sermon: {
        ...publicSermon,
        sermon_media: (sermon.sermon_media || []).filter(
          (media: { is_public?: boolean }) => media.is_public === true
        ),
      },
      posts: posts || [],
    });
  }

  return NextResponse.json({
    sermon,
    posts: posts || [],
  });
}
