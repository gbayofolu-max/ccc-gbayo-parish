import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/roles";

// Church announcements: admins manage announcements; admins and operators can retrieve them for projector display.
// The public page independently retrieves only published database announcements (see src/lib/announcements.ts).
// Supabase limits: one tiny table; each request is one small read or write.

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const env = () => ({ url: (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, ""), key: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "" });
const json = (body: unknown, status = 200) => NextResponse.json(body, { status });


const rest = (query: string, init: RequestInit = {}) => {
  const { url, key } = env();
  return fetch(`${url}/rest/v1/announcements${query}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
};

// A table that does not exist yet gives a clear message instead of an error page.
async function failure(res: Response) {
  const text = await res.text().catch(() => "");
  if (res.status === 404 || /does not exist|PGRST205|schema cache/i.test(text)) {
    return json({ error: "The announcements table has not been created yet. Run the SQL step in Supabase first." }, 503);
  }
  return json({ error: "Could not reach the announcements." }, 502);
}

function cleanLink(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  const v = String(value ?? "").trim();
  if (v === "") return null;
  if (v.length > 500 || !/^(https?:\/\/|\/)/i.test(v)) return undefined;
  return v;
}

// Returns validated fields to save, or a message explaining what is wrong.
function readFields(body: unknown, partial: boolean): { fields?: Record<string, unknown>; error?: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid announcement data." };
  }

  const input = body as Record<string, unknown>;
  const fields: Record<string, unknown> = {};

  if (!partial || input.title !== undefined) {
    if (typeof input.title !== "string") {
      return { error: "A valid title is required." };
    }
    const title = input.title.replace(/\s+/g, " ").trim();
    if (title.length < 1 || title.length > 120) {
      return { error: "The title must be 1 to 120 characters." };
    }
    fields.title = title;
  }

  if (input.body !== undefined) {
    if (typeof input.body !== "string") {
      return { error: "The announcement message must be text." };
    }
    const text = input.body.replace(/\r\n/g, "\n").trim();
    if (text.length > 4000) {
      return { error: "The message is too long (4000 characters at most)." };
    }
    fields.body = text;
  }

  if (input.date !== undefined) {
    if (typeof input.date !== "string" || !DATE.test(input.date)) {
      return { error: "The date must be a valid date in YYYY-MM-DD format." };
    }
    const parsed = new Date(`${input.date}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== input.date) {
      return { error: "Please enter a real calendar date." };
    }
    fields.date = input.date;
  }

  if (input.published !== undefined) {
    if (typeof input.published !== "boolean") {
      return { error: "The publication setting must be true or false." };
    }
    fields.published = input.published;
  }

  for (const [from, to] of [["pdf_url", "pdf_url"], ["href", "href"]] as const) {
    if (input[from] !== undefined) {
      const link = cleanLink(input[from]);
      if (link === undefined) {
        return { error: "A link must be a valid HTTP(S) URL or a local path beginning with /." };
      }
      fields[to] = link;
    }
  }

  if (partial && Object.keys(fields).length === 0) {
    return { error: "No valid changes were supplied." };
  }

  return { fields };
}

export async function GET() {
  const access = await requireRole(["admin", "operator"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const res = await rest("?select=*&order=date.desc,created_at.desc&limit=200");
    if (!res.ok) return failure(res);
    return json({
      announcements: await res.json(),
      canManage: access.role === "admin",
    });
  } catch (error) {
    console.error("ANNOUNCEMENTS LIST ERROR:", error);
    return json({ error: "Could not read the announcements." }, 500);
  }
}

export async function POST(request: NextRequest) {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const { fields, error } = readFields(await request.json(), false);
    if (!fields) return json({ error }, 400);
    const res = await rest("", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(fields) });
    if (!res.ok) return failure(res);
    const rows = await res.json();
    return json({ announcement: Array.isArray(rows) ? rows[0] : rows }, 201);
  } catch (error) {
    console.error("ANNOUNCEMENTS CREATE ERROR:", error);
    return json({ error: "Could not save the announcement." }, 500);
  }
}

export async function PUT(request: NextRequest) {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!ID.test(id)) return json({ error: "Unknown announcement." }, 400);
    const { fields, error } = readFields(await request.json(), true);
    if (!fields) return json({ error }, 400);
    const res = await rest(`?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...fields, updated_at: new Date().toISOString() }) });
    if (!res.ok) return failure(res);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return json({ error: "That announcement was not found." }, 404);
    return json({ announcement: rows[0] });
  } catch (error) {
    console.error("ANNOUNCEMENTS UPDATE ERROR:", error);
    return json({ error: "Could not update the announcement." }, 500);
  }
}

export async function DELETE(request: NextRequest) {
  const access = await requireRole(["admin"]);
  if (!access.ok) return json({ error: access.error }, access.status);

  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!ID.test(id)) return json({ error: "Unknown announcement." }, 400);
    const res = await rest(`?id=eq.${id}`, { method: "DELETE" });
    if (!res.ok) return failure(res);
    return json({ ok: true });
  } catch (error) {
    console.error("ANNOUNCEMENTS DELETE ERROR:", error);
    return json({ error: "Could not delete the announcement." }, 500);
  }
}
