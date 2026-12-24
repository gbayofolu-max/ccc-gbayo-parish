import { NextRequest, NextResponse } from "next/server";
import { askGroq } from "@/ai/llm/groq";
import { requireBearerRole } from "@/lib/auth/bearer-role";
import { consumeStaffRateLimit } from "@/lib/auth/rate-limit";

// Writes a short, plain-language meaning of a word or phrase for the projector. Only signed-in staff may use it; it is rate limited.



const clean = (v: unknown, max = 400) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export async function POST(request: NextRequest) {
  try {
    const access = await requireBearerRole(request, ["admin", "operator"]);
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

    const rateLimit = await consumeStaffRateLimit(access.userId, "voice_define");
    if (!rateLimit.ok) {
      return NextResponse.json(
        {
          error: rateLimit.status === 429
            ? "Too many requests. Try again in a minute."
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
    const term = clean(body?.term, 60);
    if (!/^[\p{L}\p{M}' -]{1,60}$/u.test(term)) return NextResponse.json({ error: "That does not look like a word." }, { status: 400 });
    const wantYoruba = body?.language === "yoruba" || body?.language === "both";

    const system = `You explain words and short phrases for a church congregation, in plain, simple language that a teenager can follow.
Reply with ONE JSON object and nothing else, with these keys:
{"term":"the word or phrase, tidily written","partOfSpeech":"noun, verb, adjective, adverb or phrase","english":"a clear meaning in 1 or 2 short sentences","example":"one short example sentence suitable for church"${
      wantYoruba ? `,"yoruba":"the same meaning in simple, correct Yoruba with tone marks","yorubaExample":"the example sentence in Yoruba"` : ""
    }}
If the term is a Yoruba word, give its meaning in English as well.${wantYoruba ? " If you are not sure of a Yoruba word, write the English word in brackets instead of guessing." : ""}
Never invent Bible verses. Keep every field under 220 characters.`;

    const answer = await askGroq([
      { role: "system", content: system },
      { role: "user", content: `Term: "${term}"` },
    ]);
    if (!answer) return NextResponse.json({ error: "No answer from the AI." }, { status: 502 });

    const match = answer.match(/\{[\s\S]*\}/);
    let parsed: any = null;
    try {
      parsed = match ? JSON.parse(match[0]) : null;
    } catch {
      parsed = null;
    }
    const english = clean(parsed?.english);
    if (!english) return NextResponse.json({ error: "The AI did not give a meaning." }, { status: 502 });

    return NextResponse.json({
      term: clean(parsed?.term, 60) || term,
      partOfSpeech: clean(parsed?.partOfSpeech, 30),
      english,
      example: clean(parsed?.example),
      yoruba: wantYoruba ? clean(parsed?.yoruba) : "",
      yorubaExample: wantYoruba ? clean(parsed?.yorubaExample) : "",
    });
  } catch (error) {
    console.error("VOICE DEFINE ERROR:", error);
    return NextResponse.json({ error: "Could not look that up." }, { status: 500 });
  }
}
