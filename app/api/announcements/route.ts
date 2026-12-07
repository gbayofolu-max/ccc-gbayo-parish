import { NextRequest, NextResponse } from "next/server";

// Church announcements: the list shown on the website's Announcements page, edited from the Presentation Control page.
// Only a signed-in user can read the full list or change it. The public page reads the published ones itself (see src/lib/announcements.ts).
// Supabase limits: one tiny table; each request is one small read or write.

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const env = () => ({ url: (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, ""), key: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "" });
const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

async function isSignedIn(request: NextRequest): Promise<boolean> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const { url, key } = env();
  if (!token || !url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: key }, cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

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

// Returns the fields to save, or a message saying what is wrong.
function readFields(body: any, partial: boolean): { fields?: Record<string, unknown>; error?: string } {
  const fields: Record<string, unknown> = {};
  if (!partial || body?.title !== undefined) {
    const title = String(body?.title ?? "").replace(/\s+/g, " ").trim();
    if (title.length < 1 || title.length > 120) return { error: "The title must be 1 to 120 characters." };
    fields.title = title;
  }
  if (body?.body !== undefined) {
    const text = String(body.body).replace(/\r\n/g, "\n").trim();
    if (text.length > 4000) return { error: "The message is too long (4000 characters at most)." };
    fields.body = text;
  }
  if (body?.date !== undefined) {
    if (!DATE.test(String(body.date))) return { error: "The date must look like 2026-12-04." };
    fields.date = String(body.date);
  }
  if (body?.published !== undefined) fields.published = !!body.published;
  for (const [from, to] of [["pdf_url", "pdf_url"], ["href", "href"]] as const) {
    if (body?.[from] !== undefined) {
      const link = cleanLink(body[from]);
      if (link === undefined) return { error: "A link must start with http://, https:// or /." };
      fields[to] = link;
    }
  }
  return { fields };
}

export async function GET(request: NextRequest) {
  try {
    if (!(await isSignedIn(request))) return json({ error: "Sign in first." }, 401);
    const res = await rest("?select=*&order=date.desc,created_at.desc&limit=200");
    if (!res.ok) return failure(res);
    return json({ announcements: await res.json() });
  } catch (error) {
    console.error("ANNOUNCEMENTS LIST ERROR:", error);
    return json({ error: "Could not read the announcements." }, 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await isSignedIn(request))) return json({ error: "Sign in first." }, 401);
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
  try {
    if (!(await isSignedIn(request))) return json({ error: "Sign in first." }, 401);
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
  try {
    if (!(await isSignedIn(request))) return json({ error: "Sign in first." }, 401);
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
