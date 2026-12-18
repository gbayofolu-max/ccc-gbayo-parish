import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

const mediaTypes = ["pdf", "audio", "video", "slides"] as const;

async function authorisedId(context: { params: Promise<{ id: string }> }) {
  const access = await requireRole(["admin", "operator"]);
  if (!access.ok) {
    return {
      id: null,
      response: NextResponse.json(
        { error: access.error },
        { status: access.status }
      ),
    };
  }

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return {
      id: null,
      response: NextResponse.json({ error: "Invalid sermon ID." }, { status: 400 }),
    };
  }
  return { id, response: null };
}

function isHttps(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorisedId(context);
  if (auth.response) return auth.response;

  const { data, error } = await supabaseAdmin
    .from("sermon_media")
    .select("id,sermon_id,media_type,title,external_url,original_filename,mime_type,file_size_bytes,sort_order,is_public,created_at")
    .eq("sermon_id", auth.id)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("Sermon media lookup failed:", error.message);
    return NextResponse.json({ error: "Unable to load sermon media." }, { status: 500 });
  }
  return NextResponse.json({ media: data ?? [] });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorisedId(context);
  if (auth.response) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!mediaTypes.includes(body.media_type as typeof mediaTypes[number])) {
    return NextResponse.json({ error: "Choose PDF, audio, video or slides." }, { status: 400 });
  }
  if (!isHttps(body.external_url)) {
    return NextResponse.json({ error: "A valid HTTPS media link is required." }, { status: 400 });
  }
  if (body.title !== undefined &&
      body.title !== null &&
      (typeof body.title !== "string" || body.title.length > 180)) {
    return NextResponse.json({ error: "Media title must be 180 characters or fewer." }, { status: 400 });
  }
  if (body.is_public !== undefined && typeof body.is_public !== "boolean") {
    return NextResponse.json({ error: "is_public must be true or false." }, { status: 400 });
  }
  if (body.sort_order !== undefined &&
      (!Number.isInteger(body.sort_order) || Number(body.sort_order) < 0 || Number(body.sort_order) > 10000)) {
    return NextResponse.json({ error: "Invalid media order." }, { status: 400 });
  }

  const { data: sermon, error: sermonError } = await supabaseAdmin
    .from("sermons")
    .select("id")
    .eq("id", auth.id)
    .maybeSingle();

  if (sermonError) {
    console.error("Sermon lookup before media insert failed:", sermonError.message);
    return NextResponse.json({ error: "Unable to verify sermon." }, { status: 500 });
  }
  if (!sermon) {
    return NextResponse.json({ error: "Sermon not found." }, { status: 404 });
  }

  const { data, error } = await supabaseAdmin
    .from("sermon_media")
    .insert({
      sermon_id: auth.id,
      media_type: body.media_type,
      title: typeof body.title === "string" ? body.title.trim() || null : null,
      external_url: body.external_url,
      is_public: body.is_public === true,
      sort_order: body.sort_order === undefined ? 0 : body.sort_order,
    })
    .select("id,sermon_id,media_type,title,external_url,sort_order,is_public,created_at")
    .single();

  if (error) {
    console.error("Sermon media insert failed:", error.message);
    return NextResponse.json({ error: "Unable to add media item." }, { status: 500 });
  }
  return NextResponse.json({ media: data }, { status: 201 });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorisedId(context);
  if (auth.response) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const mediaId = Number(body.media_id);
  if (!Number.isSafeInteger(mediaId) || mediaId <= 0) {
    return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
  }

  const allowed = ["media_id", "media_type", "title", "external_url", "is_public", "sort_order"];
  if (Object.keys(body).some((key) => !allowed.includes(key))) {
    return NextResponse.json({ error: "Unsupported media field." }, { status: 400 });
  }

  const update: Record<string, unknown> = {};
  if ("media_type" in body) {
    if (!mediaTypes.includes(body.media_type as typeof mediaTypes[number])) {
      return NextResponse.json({ error: "Invalid media type." }, { status: 400 });
    }
    update.media_type = body.media_type;
  }
  if ("title" in body) {
    if (body.title !== null && (typeof body.title !== "string" || body.title.length > 180)) {
      return NextResponse.json({ error: "Media title must be 180 characters or fewer." }, { status: 400 });
    }
    update.title = typeof body.title === "string" ? body.title.trim() || null : null;
  }
  if ("external_url" in body) {
    if (!isHttps(body.external_url)) {
      return NextResponse.json({ error: "A valid HTTPS media link is required." }, { status: 400 });
    }
    update.external_url = body.external_url;
  }
  if ("is_public" in body) {
    if (typeof body.is_public !== "boolean") {
      return NextResponse.json({ error: "is_public must be true or false." }, { status: 400 });
    }
    update.is_public = body.is_public;
  }
  if ("sort_order" in body) {
    if (!Number.isInteger(body.sort_order) || Number(body.sort_order) < 0 || Number(body.sort_order) > 10000) {
      return NextResponse.json({ error: "Invalid media order." }, { status: 400 });
    }
    update.sort_order = body.sort_order;
  }
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No editable media fields supplied." }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("sermon_media")
    .update(update)
    .eq("id", mediaId)
    .eq("sermon_id", auth.id)
    .select("id,sermon_id,media_type,title,external_url,sort_order,is_public")
    .maybeSingle();

  if (error) {
    console.error("Sermon media update failed:", error.message);
    return NextResponse.json({ error: "Unable to update media item." }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Media item not found." }, { status: 404 });
  }
  return NextResponse.json({ media: data });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorisedId(context);
  if (auth.response) return auth.response;

  const mediaId = Number(request.nextUrl.searchParams.get("media_id"));
  if (!Number.isSafeInteger(mediaId) || mediaId <= 0) {
    return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("sermon_media")
    .delete()
    .eq("id", mediaId)
    .eq("sermon_id", auth.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Sermon media deletion failed:", error.message);
    return NextResponse.json({ error: "Unable to remove media item." }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Media item not found." }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
