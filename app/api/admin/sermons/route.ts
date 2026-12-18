import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export async function GET() {
  const access = await requireRole(["admin", "operator"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data, error } = await supabaseAdmin
    .from("sermons")
    .select(`
      id,title,description,preacher,preached_on,status,
      category,publication_status,published_at,created_at,
      sermon_media(id,media_type,title,is_public)
    `)
    .order("preached_on", { ascending: false });

  if (error) {
    console.error("Admin sermon listing failed:", error.message);
    return NextResponse.json(
      { error: "Unable to load sermons." },
      { status: 500 }
    );
  }

  return NextResponse.json({ sermons: data ?? [] });
}
