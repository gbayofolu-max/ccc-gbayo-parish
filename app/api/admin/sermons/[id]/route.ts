import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";
import { isSermonCategory } from "@/ai/sermons/categories";

const allowedStatuses = ["draft", "review", "published", "archived"] as const;

function validHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function optionalText(value: unknown, max: number): value is string | null {
  return value === null || (typeof value === "string" && value.length <= max);
}

async function getSermonId(context: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await context.params;
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const access = await requireRole(["admin", "operator"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const id = await getSermonId(context);
  if (!id) {
    return NextResponse.json({ error: "Invalid sermon ID." }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("sermons")
    .select(`
      id,title,description,preacher,preached_on,bible_references,
      category,category_source,category_confidence,category_provisional,
      category_classified_at,cover_image_url,slides_url,status,publication_status,
      published_at,archived_at,created_at
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Admin sermon detail lookup failed:", error.message);
    return NextResponse.json({ error: "Unable to load sermon." }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Sermon not found." }, { status: 404 });
  }

  return NextResponse.json({ sermon: data });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const access = await requireRole(["admin", "operator"]);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const id = await getSermonId(context);
  if (!id) {
    return NextResponse.json({ error: "Invalid sermon ID." }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const update: Record<string, unknown> = {};
  const allowedKeys = [
    "title", "description", "preacher", "preached_on",
    "bible_references", "category", "cover_image_url", "slides_url",
    "publication_status",
  ];
  if (Object.keys(body).some((key) => !allowedKeys.includes(key))) {
    return NextResponse.json({ error: "Unsupported field in request." }, { status: 400 });
  }

  if ("title" in body) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.length > 250) {
      return NextResponse.json({ error: "Enter a valid sermon title (maximum 250 characters)." }, { status: 400 });
    }
    update.title = body.title.trim();
  }

  if ("description" in body) {
    if (!optionalText(body.description, 10000)) {
      return NextResponse.json({ error: "Description is too long." }, { status: 400 });
    }
    update.description = body.description;
  }

  if ("preacher" in body) {
    if (!optionalText(body.preacher, 160)) {
      return NextResponse.json({ error: "Preacher name is too long." }, { status: 400 });
    }
    update.preacher = body.preacher;
  }

  if ("category" in body) {
    if (!isSermonCategory(body.category)) {
      return NextResponse.json(
        { error: "Select one of the approved sermon categories." },
        { status: 400 }
      );
    }

    const { data: existing, error: categoryLookupError } = await supabaseAdmin
      .from("sermons")
      .select("id,category")
      .eq("id", id)
      .maybeSingle();

    if (categoryLookupError) {
      console.error("Sermon category lookup failed:", categoryLookupError.message);
      return NextResponse.json({ error: "Unable to verify the current category." }, { status: 500 });
    }

    if (!existing) {
      return NextResponse.json({ error: "Sermon not found." }, { status: 404 });
    }

    update.category = body.category;

    // Only record an admin override when the selected category actually changes.
    if (existing.category !== body.category) {
      update.category_source = "admin";
      update.category_confidence = null;
      update.category_provisional = false;
      update.category_classified_at = new Date().toISOString();
    }
  }

  if ("preached_on" in body) {
    if (typeof body.preached_on !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.preached_on) ||
        Number.isNaN(Date.parse(`${body.preached_on}T00:00:00Z`))) {
      return NextResponse.json({ error: "Enter a valid sermon date." }, { status: 400 });
    }
    update.preached_on = body.preached_on;
  }

  if ("bible_references" in body) {
    if (!Array.isArray(body.bible_references) ||
        body.bible_references.length > 50 ||
        !body.bible_references.every((item) => typeof item === "string" && item.trim().length <= 120)) {
      return NextResponse.json({ error: "Bible references must be a list of up to 50 short text entries." }, { status: 400 });
    }
    update.bible_references = body.bible_references.map((item: string) => item.trim()).filter(Boolean);
  }

  for (const field of ["cover_image_url", "slides_url"] as const) {
    if (field in body) {
      const value = body[field];
      if (value !== null && !validHttpsUrl(value)) {
        return NextResponse.json({ error: `${field} must be a valid HTTPS URL or blank.` }, { status: 400 });
      }
      update[field] = value;
    }
  }

  if ("publication_status" in body) {
    const nextStatus = body.publication_status;
    if (typeof nextStatus !== "string" ||
        !allowedStatuses.includes(nextStatus as typeof allowedStatuses[number])) {
      return NextResponse.json({ error: "Invalid publication status." }, { status: 400 });
    }

    const { data: current, error: lookupError } = await supabaseAdmin
      .from("sermons")
      .select("id,status")
      .eq("id", id)
      .maybeSingle();

    if (lookupError) {
      console.error("Sermon status lookup failed:", lookupError.message);
      return NextResponse.json({ error: "Unable to verify sermon." }, { status: 500 });
    }
    if (!current) {
      return NextResponse.json({ error: "Sermon not found." }, { status: 404 });
    }
    if (nextStatus === "published" && current.status !== "ready") {
      return NextResponse.json(
        { error: "Only a fully processed sermon can be published." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    update.publication_status = nextStatus;
    update.published_at = nextStatus === "published" ? now : null;
    update.archived_at = nextStatus === "archived" ? now : null;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No editable fields supplied." }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("sermons")
    .update(update)
    .eq("id", id)
    .select(`
      id,title,description,preacher,preached_on,bible_references,
      category,category_source,category_confidence,category_provisional,
      category_classified_at,cover_image_url,slides_url,status,publication_status,
      published_at,archived_at
    `)
    .single();

  if (error) {
    console.error("Sermon update failed:", error.message);
    return NextResponse.json({ error: "Unable to update sermon." }, { status: 500 });
  }

  return NextResponse.json({ sermon: data });
}
