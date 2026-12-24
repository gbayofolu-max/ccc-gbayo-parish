import { NextRequest, NextResponse } from "next/server";
import { createEmbedding } from "@/ai/embeddings/jina";
import { searchDocuments } from "@/ai/search/search";
import { scoreVerses } from "@/lib/search/verseSearch";
import { requireBearerRole } from "@/lib/auth/bearer-role";
import { consumeStaffRateLimit } from "@/lib/auth/rate-limit";

// Finds Bible verses from words typed in the quick search box (the start of a verse, or what a verse is about).
// One embedding and one verse search per request, nothing stored. Only a signed-in user can use it, and it is rate limited.



export async function POST(request: NextRequest) {
  try {
    const access = await requireBearerRole(request, ["admin", "operator"]);
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

    const rateLimit = await consumeStaffRateLimit(access.userId, "search_verses");
    if (!rateLimit.ok) {
      return NextResponse.json(
        {
          error: rateLimit.status === 429
            ? "Too many searches. Try again in a minute."
            : "Rate limiting is temporarily unavailable.",
        },
        {
          status: rateLimit.status,
          headers: {
            "Retry-After": String(rateLimit.retryAfter),
            "Cache-Control": "no-store",
          },
        }
      );
    }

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
