import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

function validDate(value: string) {
  if (!DATE.test(value)) return false;

  const date = new Date(`${value}T12:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function readFields(body: any, partial: boolean) {
  const fields: Record<string, unknown> = {};

  if (!partial || body?.title !== undefined) {
    const title = typeof body?.title === "string"
      ? body.title.replace(/\s+/g, " ").trim()
      : "";

    if (!title || title.length > 150) {
      return { error: "The event title must be between 1 and 150 characters." };
    }

    fields.title = title;
  }

  if (!partial || body?.event_date !== undefined) {
    const date = typeof body?.event_date === "string" ? body.event_date : "";

    if (!validDate(date)) {
      return { error: "Enter a valid event date in YYYY-MM-DD format." };
    }

    fields.event_date = date;
  }

  if (!partial || body?.description !== undefined) {
    const description = typeof body?.description === "string"
      ? body.description.trim()
      : "";

    if (description.length > 2000) {
      return { error: "The event description cannot exceed 2,000 characters." };
    }

    fields.description = description;
  }

  if (!partial || body?.icon !== undefined) {
    const icon = typeof body?.icon === "string" ? body.icon.trim() : "📅";

    if (!icon || icon.length > 20) {
      return { error: "The event icon is invalid or too long." };
    }

    fields.icon = icon;
  }

  if (!partial || body?.is_published !== undefined) {
    if (typeof body?.is_published !== "boolean") {
      return { error: "Publication status must be true or false." };
    }

    fields.is_published = body.is_published;
  }

  return { fields };
}

export async function GET() {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const { data: events, error } = await supabaseAdmin
      .from("parish_events")
      .select("id, title, event_date, icon, description, is_published, created_at, updated_at")
      .order("event_date", { ascending: true });

    if (error) return json({ error: error.message }, 500);

    return json({ events: events ?? [] });
  } catch (error) {
    console.error("ADMIN EVENTS GET ERROR:", error);
    return json({ error: "Could not load parish events." }, 500);
  }
}

export async function POST(req: NextRequest) {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const body = await req.json().catch(() => null);
    if (!body) return json({ error: "Invalid request body." }, 400);

    const result = readFields(body, false);
    if (!result.fields) return json({ error: result.error }, 400);

    const { data: event, error } = await supabaseAdmin
      .from("parish_events")
      .insert(result.fields)
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return json({ error: "An event with this title and date already exists." }, 409);
      }

      return json({ error: error.message }, 500);
    }

    return json({ success: true, event }, 201);
  } catch (error) {
    console.error("ADMIN EVENTS POST ERROR:", error);
    return json({ error: "Could not create the event." }, 500);
  }
}

export async function PUT(req: NextRequest) {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const id = new URL(req.url).searchParams.get("id") ?? "";

    if (!UUID.test(id)) return json({ error: "Invalid event ID." }, 400);

    const body = await req.json().catch(() => null);
    if (!body) return json({ error: "Invalid request body." }, 400);

    const result = readFields(body, true);
    if (!result.fields) return json({ error: result.error }, 400);

    if (Object.keys(result.fields).length === 0) {
      return json({ error: "No event changes were supplied." }, 400);
    }

    const { data: event, error } = await supabaseAdmin
      .from("parish_events")
      .update({ ...result.fields, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return json({ error: "An event with this title and date already exists." }, 409);
      }

      return json({ error: error.message }, 500);
    }

    if (!event) return json({ error: "Event not found." }, 404);

    return json({ success: true, event });
  } catch (error) {
    console.error("ADMIN EVENTS PUT ERROR:", error);
    return json({ error: "Could not update the event." }, 500);
  }
}

export async function DELETE(req: NextRequest) {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const id = new URL(req.url).searchParams.get("id") ?? "";

    if (!UUID.test(id)) return json({ error: "Invalid event ID." }, 400);

    const { data: event, error } = await supabaseAdmin
      .from("parish_events")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return json({ error: error.message }, 500);
    if (!event) return json({ error: "Event not found." }, 404);

    return json({ success: true });
  } catch (error) {
    console.error("ADMIN EVENTS DELETE ERROR:", error);
    return json({ error: "Could not delete the event." }, 500);
  }
}
