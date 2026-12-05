import { NextRequest, NextResponse } from "next/server";
import { createEmbedding } from "@/ai/embeddings/jina";
import { searchDocuments } from "@/ai/search/search";
import { scoreVerses } from "@/lib/search/verseSearch";

// Finds Bible verses from words typed in the quick search box (the start of a verse, or what a verse is about).
// One embedding and one verse search per request, nothing stored. Only a signed-in user can use it, and it is rate limited.

const calls: number[] = [];

async function isSignedIn(request: NextRequest): Promise<boolean> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!token || !url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: key }, cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await isSignedIn(request))) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const now = Date.now();
    while (calls.length && now - calls[0] > 60000) calls.shift();
    if (calls.length >= 20) return NextResponse.json({ error: "Too many searches. Try again in a minute." }, { status: 429 });
    calls.push(now);

    const body = await request.json();
    const query = typeof body?.query === "string" ? body.query.replace(/\s+/g, " ").trim().slice(0, 200) : "";
    if (query.length < 3) return NextResponse.json({ hits: [] });

    const embedding = await createEmbedding(query);
    const rows = await searchDocuments(embedding, { matchThreshold: 0.4, matchCount: 14, filterCategory: "scripture" });
    return NextResponse.json({ hits: scoreVerses(query, rows, 6) });
  } catch (error) {
    console.error("VERSE SEARCH ERROR:", error);
    return NextResponse.json({ error: "The verse search is unavailable right now." }, { status: 502 });
  }
}
